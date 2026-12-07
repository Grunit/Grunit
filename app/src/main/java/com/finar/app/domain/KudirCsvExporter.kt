package com.finar.app.domain

/**
 * Exports a working KUDiR register for review in spreadsheet software.
 * This is not an official FNS declaration or a legally certified KUDiR form.
 */
object KudirCsvExporter {
    fun export(entries: List<KudirEntry>): String {
        val rows = buildList {
            add(listOf("Дата", "Вид операции", "Сумма, руб.", "Содержание", "Статус расхода", "ID исходной операции", "Подтверждающий документ"))
            entries.sortedBy { it.eventDate }.forEach { entry ->
                entry.validate()
                add(listOf(
                    entry.eventDate.toString(),
                    if (entry.type == KudirRecordType.INCOME) "Доход" else "Расход",
                    MoneyAmount.fromKopecks(entry.amount.kopecks).toRublesString(),
                    entry.description,
                    when (entry.expenseStatus) {
                        KudirExpenseStatus.NEEDS_REVIEW -> "Требует проверки"
                        KudirExpenseStatus.ELIGIBLE -> "Признан расходом"
                        KudirExpenseStatus.INELIGIBLE -> "Не принимается к учёту"
                    },
                    entry.sourceOperationId.orEmpty(),
                    entry.supportingDocument.orEmpty()
                ))
            }
        }
        val body = rows.joinToString("\r\n") { row ->
            row.joinToString(";") { value -> "\\"" + value.replace("\\"", "\\"\"") + "\\"" }
        }
        return "\uFEFF" + body + "\r\n"
    }

    private fun MoneyAmount.toRublesString(): String {
        val whole = kopecks / 100
        val cents = (kopecks % 100).toString().padStart(2, '0')
        return "$whole,$cents"
    }
}
