package com.finar.app.domain

import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class KudirCsvExporterTest {
    @Test fun exportsExcelFriendlySemicolonCsvWithBomAndSortedRows() {
        val expense = KudirEntry(
            id = "e1",
            eventDate = LocalDate.parse("2026-02-02"),
            type = KudirRecordType.EXPENSE,
            amount = MoneyAmount.parseRubles("1250.75"),
            description = "Материалы; партия 1",
            sourceOperationId = "op-2"
        )
        val income = KudirEntry(
            id = "i1",
            eventDate = LocalDate.parse("2026-01-01"),
            type = KudirRecordType.INCOME,
            amount = MoneyAmount.parseRubles("5000"),
            description = "Оплата \"заказа\"",
            sourceOperationId = "op-1"
        )
        val csv = KudirCsvExporter.export(listOf(expense, income))
        assertTrue(csv.startsWith("\uFEFF\"Дата\";\"Вид операции\""))
        assertTrue(csv.indexOf("2026-01-01") < csv.indexOf("2026-02-02"))
        assertTrue(csv.contains("\"5 000,00\"").not()) // exported numeric value is locale-neutral
        assertTrue(csv.contains("\"5000,00\""))
        assertTrue(csv.contains("\"Материалы; партия 1\""))
        assertTrue(csv.contains("\"Оплата \"\"заказа\"\"\""))
        assertTrue(csv.contains("\"Требует проверки\""))
    }
}
