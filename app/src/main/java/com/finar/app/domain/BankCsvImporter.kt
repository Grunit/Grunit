package com.finar.app.domain

import java.math.BigDecimal
import java.math.RoundingMode
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.time.format.ResolverStyle
import java.util.Locale

data class BankCsvTransaction(
    val date: LocalDate,
    val direction: LedgerDirection,
    val amount: MoneyAmount,
    val description: String,
    val counterpartyName: String?,
    val externalId: String?,
    val fingerprint: String
)

data class BankCsvImportError(val rowNumber: Int, val message: String)

data class BankCsvImportResult(
    val transactions: List<BankCsvTransaction>,
    val duplicates: List<BankCsvTransaction>,
    val errors: List<BankCsvImportError>
)

/**
 * Conservative CSV importer for common Russian bank statement exports.
 * It never guesses an ambiguous transaction direction or rounds money values.
 */
object BankCsvImporter {
    fun parse(csv: String, knownFingerprints: Set<String> = emptySet()): BankCsvImportResult {
        val text = csv.removePrefix("\uFEFF")
        require(text.isNotBlank()) { "Файл выписки пуст" }
        val delimiter = detectDelimiter(text)
        val rows = parseRows(text, delimiter).filter { row -> row.any { it.isNotBlank() } }
        require(rows.size >= 2) { "В выписке не найдены строки операций" }

        val headers = rows.first().map(::normalize)
        val dateIndex = headers.indexOfFirst { it in setOf("дата", "датаоперации", "датаплатежа", "date", "operationdate") }
        val amountIndex = headers.indexOfFirst { it in setOf("сумма", "суммаоперации", "amount", "transactionamount") }
        val debitIndex = headers.indexOfFirst { it in setOf("дебет", "списание", "debit", "withdrawal") }
        val creditIndex = headers.indexOfFirst { it in setOf("кредит", "поступление", "зачисление", "credit", "deposit") }
        val directionIndex = headers.indexOfFirst { it in setOf("тип", "типоперации", "операция", "видоперации", "direction", "type") }
        val descriptionIndex = headers.indexOfFirst { it in setOf("назначение", "назначениеплатежа", "описание", "детали", "description", "purpose", "details") }
        val counterpartyIndex = headers.indexOfFirst { it in setOf("контрагент", "получатель", "плательщик", "наименование", "counterparty", "name") }
        val idIndex = headers.indexOfFirst { it in setOf("id", "номероперации", "идентификатор", "transactionid", "reference") }

        require(dateIndex >= 0) { "Не найдена колонка даты" }
        require(descriptionIndex >= 0) { "Не найдена колонка назначения или описания" }
        require(amountIndex >= 0 || (debitIndex >= 0 && creditIndex >= 0)) {
            "Не найдена колонка суммы или пара колонок дебет/кредит"
        }

        val imported = mutableListOf<BankCsvTransaction>()
        val duplicates = mutableListOf<BankCsvTransaction>()
        val errors = mutableListOf<BankCsvImportError>()
        val seen = knownFingerprints.toMutableSet()

        rows.drop(1).forEachIndexed { index, cells ->
            val rowNumber = index + 2
            try {
                fun cell(column: Int): String = if (column >= 0) cells.getOrNull(column).orEmpty().trim() else ""
                val date = parseDate(cell(dateIndex))
                val description = cell(descriptionIndex)
                require(description.isNotBlank()) { "Пустое назначение операции" }

                val debitText = cell(debitIndex)
                val creditText = cell(creditIndex)
                val amountText = cell(amountIndex)
                val directionText = cell(directionIndex)

                val amountAndDirection = if (debitIndex >= 0 && creditIndex >= 0 &&
                    (debitText.isNotBlank() || creditText.isNotBlank())) {
                    val debit = debitText.takeIf { it.isNotBlank() }?.let(::parseMoney) ?: 0L
                    val credit = creditText.takeIf { it.isNotBlank() }?.let(::parseMoney) ?: 0L
                    require(debit >= 0 && credit >= 0) { "Дебет и кредит должны быть неотрицательными" }
                    require(!(debit > 0 && credit > 0)) { "Одновременно заполнены дебет и кредит" }
                    when {
                        credit > 0 -> LedgerDirection.INCOME to credit
                        debit > 0 -> LedgerDirection.EXPENSE to debit
                        else -> throw IllegalArgumentException("Не указана сумма операции")
                    }
                } else {
                    val parsed = parseSignedMoney(amountText)
                    val explicitDirection = parseDirection(directionText)
                    val direction = explicitDirection ?: when {
                        parsed < 0 -> LedgerDirection.EXPENSE
                        parsed > 0 -> null
                        else -> null
                    }
                    require(direction != null) { "Не удалось определить доход или расход" }
                    direction to kotlin.math.abs(parsed)
                }

                require(amountAndDirection.second > 0) { "Сумма должна быть больше нуля" }
                val counterparty = cell(counterpartyIndex).ifBlank { null }
                val externalId = cell(idIndex).ifBlank { null }
                val fingerprint = fingerprint(date, amountAndDirection.first, amountAndDirection.second, description, counterparty, externalId)
                val transaction = BankCsvTransaction(
                    date, amountAndDirection.first, MoneyAmount.fromKopecks(amountAndDirection.second),
                    description, counterparty, externalId, fingerprint
                )
                if (!seen.add(fingerprint)) duplicates += transaction else imported += transaction
            } catch (error: Exception) {
                errors += BankCsvImportError(rowNumber, error.message ?: "Некорректная строка")
            }
        }
        return BankCsvImportResult(imported, duplicates, errors)
    }

    private fun detectDelimiter(text: String): Char {
        val header = text.lineSequence().firstOrNull().orEmpty()
        val counts = listOf(';', '\t', ',').associateWith { delimiter ->
            var quoted = false
            var count = 0
            var index = 0
            while (index < header.length) {
                when (header[index]) {
                    '"' -> if (quoted && index + 1 < header.length && header[index + 1] == '"') index++ else quoted = !quoted
                    delimiter -> if (!quoted) count++
                }
                index++
            }
            count
        }
        return counts.maxByOrNull { it.value }?.key?.takeIf { counts[it] ?: 0 > 0 } ?: ';'
    }

    private fun parseRows(text: String, delimiter: Char): List<List<String>> {
        val rows = mutableListOf<List<String>>()
        var row = mutableListOf<String>()
        val cell = StringBuilder()
        var quoted = false
        var index = 0
        while (index < text.length) {
            val ch = text[index]
            when {
                ch == '"' && quoted && index + 1 < text.length && text[index + 1] == '"' -> {
                    cell.append('"'); index++
                }
                ch == '"' -> quoted = !quoted
                ch == delimiter && !quoted -> {
                    row += cell.toString(); cell.setLength(0)
                }
                (ch == '\n' || ch == '\r') && !quoted -> {
                    row += cell.toString(); cell.setLength(0)
                    rows += row; row = mutableListOf()
                    if (ch == '\r' && index + 1 < text.length && text[index + 1] == '\n') index++
                }
                else -> cell.append(ch)
            }
            index++
        }
        row += cell.toString()
        rows += row
        require(!quoted) { "Незакрытая кавычка в CSV" }
        return rows
    }

    private fun normalize(value: String): String =
        value.trim().lowercase(Locale.ROOT).filter { it.isLetterOrDigit() }

    private fun parseDate(value: String): LocalDate {
        val datePart = value.trim().take(10)
        val formats = listOf("dd.MM.uuuu", "d.M.uuuu", "dd/MM/uuuu", "uuuu-MM-dd")
        formats.forEach { pattern ->
            try { return LocalDate.parse(datePart, DateTimeFormatter.ofPattern(pattern, Locale.ROOT).withResolverStyle(ResolverStyle.STRICT)) }
            catch (_: DateTimeParseException) { }
        }
        throw IllegalArgumentException("Некорректная дата: $value")
    }

    private fun parseMoney(value: String): Long {
        val normalized = value.trim()
            .replace("₽", "")
            .replace("руб.", "", ignoreCase = true)
            .replace(" ", "")
            .replace("\u00A0", "")
            .replace("\u202F", "")
        require(normalized.isNotBlank()) { "Пустая сумма" }
        val lastComma = normalized.lastIndexOf(',')
        val lastDot = normalized.lastIndexOf('.')
        val decimalSeparator = maxOf(lastComma, lastDot)
        val canonical = when {
            lastComma >= 0 && lastDot >= 0 -> {
                val decimal = normalized[decimalSeparator]
                normalized.filterIndexed { index, ch -> ch.isDigit() || (ch == '-' && index == 0) || (ch == decimal && index == decimalSeparator) }
                    .replace(decimal, '.')
            }
            lastComma >= 0 -> normalized.replace(',', '.')
            else -> normalized
        }
        val amount = BigDecimal(canonical).setScale(2, RoundingMode.UNNECESSARY)
        return amount.movePointRight(2).longValueExact()
    }

    private fun parseSignedMoney(value: String): Long = parseMoney(value)

    private fun parseDirection(value: String): LedgerDirection? {
        val normalized = value.trim().lowercase(Locale.ROOT)
        return when {
            normalized.contains("расход") || normalized.contains("списан") ||
                normalized.contains("оплат") || normalized == "debit" || normalized == "expense" ->
                LedgerDirection.EXPENSE
            normalized.contains("доход") || normalized.contains("приход") ||
                normalized.contains("поступ") || normalized.contains("зачисл") ||
                normalized == "credit" || normalized == "income" ->
                LedgerDirection.INCOME
            else -> null
        }
    }

    private fun fingerprint(
        date: LocalDate,
        direction: LedgerDirection,
        amount: Long,
        description: String,
        counterparty: String?,
        externalId: String?
    ): String {
        val payload = listOf(
            date.toString(), direction.name, amount.toString(),
            description.trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " "),
            counterparty.orEmpty().trim().lowercase(Locale.ROOT),
            externalId.orEmpty().trim()
        ).joinToString("|")
        return MessageDigest.getInstance("SHA-256")
            .digest(payload.toByteArray(StandardCharsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
    }
}
