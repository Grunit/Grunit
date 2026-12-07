package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class BankCsvImporterTest {
    @Test fun importsRussianSemicolonCsvAndQuotedDescription() {
        val csv = """Дата;Тип операции;Сумма;Назначение платежа;Контрагент
07.12.2026;Поступление;1 250,50;"Оплата, заказ №15";ООО Ромашка"""
        val result = BankCsvImporter.parse(csv)
        assertEquals("transactions=${result.transactions}, errors=${result.errors}", 1, result.transactions.size)
        val row = result.transactions.single()
        assertEquals(LocalDate.of(2026, 12, 7), row.date)
        assertEquals(LedgerDirection.INCOME, row.direction)
        assertEquals(125050L, row.amount.kopecks)
        assertEquals("Оплата, заказ №15", row.description)
        assertEquals("ООО Ромашка", row.counterpartyName)
    }

    @Test fun importsSeparateDebitAndCreditColumns() {
        val csv = """Дата;Дебет;Кредит;Описание
08.12.2026;450,00;;Комиссия
08.12.2026;;2 000,00;Выручка"""
        val result = BankCsvImporter.parse(csv)
        assertEquals(2, result.transactions.size)
        assertEquals(LedgerDirection.EXPENSE, result.transactions[0].direction)
        assertEquals(LedgerDirection.INCOME, result.transactions[1].direction)
        assertEquals(45000L, result.transactions[0].amount.kopecks)
        assertEquals(200000L, result.transactions[1].amount.kopecks)
    }

    @Test fun skipsKnownAndRepeatedRowsUsingFingerprint() {
        val csv = """Дата;Тип;Сумма;Описание
07.12.2026;Расход;-100,00;Покупка
07.12.2026;Расход;-100,00;Покупка"""
        val parsed = BankCsvImporter.parse(csv)
        assertEquals(1, parsed.transactions.size)
        assertEquals(1, parsed.duplicates.size)
        val repeatedImport = BankCsvImporter.parse(csv, setOf(parsed.transactions.single().fingerprint))
        assertTrue(repeatedImport.transactions.isEmpty())
        assertEquals(2, repeatedImport.duplicates.size)
    }

    @Test fun reportsInvalidRowsWithoutDroppingValidOnes() {
        val csv = """Дата;Тип;Сумма;Описание
07.12.2026;Доход;10,00;Выручка
31.02.2026;Доход;20,00;Плохая дата"""
        val result = BankCsvImporter.parse(csv)
        assertEquals(1, result.transactions.size)
        assertEquals(1, result.errors.size)
        assertEquals(3, result.errors.single().rowNumber)
    }

    @Test fun rejectsAmbiguousPositiveAmountWithoutDirection() {
        val csv = """Дата;Сумма;Описание
07.12.2026;25,00;Без типа"""
        val result = BankCsvImporter.parse(csv)
        assertTrue(result.transactions.isEmpty())
        assertEquals(1, result.errors.size)
    }
}
