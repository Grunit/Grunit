package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class KudirBookTest {
    private fun operation(
        id: String,
        direction: LedgerDirection,
        status: LedgerStatus = LedgerStatus.CONFIRMED
    ) = LedgerEntry(
        id = id,
        eventDate = LocalDate.parse("2026-04-10"),
        direction = direction,
        amount = MoneyAmount.parseRubles("1500.50"),
        description = "Операция $id",
        status = status
    )

    @Test fun createsIncomeAndExpenseRowsLinkedToSource() {
        val rows = KudirBook.synchronize(
            listOf(operation("in-1", LedgerDirection.INCOME), operation("out-1", LedgerDirection.EXPENSE)),
            emptyList()
        )
        assertEquals(2, rows.size)
        assertEquals(KudirRecordType.INCOME, rows[0].type)
        assertEquals("in-1", rows[0].sourceOperationId)
        assertEquals(KudirRecordType.EXPENSE, rows[1].type)
        assertEquals(KudirExpenseStatus.NEEDS_REVIEW, rows[1].expenseStatus)
        assertTrue(rows.all { it.amount.kopecks == 150050L })
    }

    @Test fun synchronizationDoesNotDuplicateExistingSourceRows() {
        val source = operation("once", LedgerDirection.INCOME)
        val first = KudirBook.synchronize(listOf(source), emptyList())
        val second = KudirBook.synchronize(listOf(source), first)
        assertEquals(1, second.size)
        assertEquals(first.single().id, second.single().id)
    }

    @Test fun ignoresDraftOperationsUntilConfirmed() {
        val draft = operation("draft", LedgerDirection.INCOME, LedgerStatus.DRAFT)
        assertTrue(KudirBook.synchronize(listOf(draft), emptyList()).isEmpty())
    }

    @Test fun reversalRemovesBothOriginalAndReversalFromTaxBook() {
        val original = operation("original", LedgerDirection.INCOME)
        val existing = KudirBook.synchronize(listOf(original), emptyList())
        val reversal = LedgerEntry(
            id = "reversal",
            eventDate = LocalDate.parse("2026-04-11"),
            direction = LedgerDirection.EXPENSE,
            amount = original.amount,
            description = "Сторно: ${original.description}",
            status = LedgerStatus.CONFIRMED,
            reversesEntryId = original.id
        )
        val rows = KudirBook.synchronize(listOf(original, reversal), existing)
        assertTrue(rows.isEmpty())
    }

    @Test fun editedOperationUpdatesKudirAndResetsExpenseReview() {
        val source = operation("edited", LedgerDirection.EXPENSE)
        val original = KudirBook.synchronize(listOf(source), emptyList()).single().copy(
            expenseStatus = KudirExpenseStatus.ELIGIBLE,
            supportingDocument = "content://invoice"
        )
        val changed = source.copy(
            eventDate = LocalDate.parse("2026-05-12"),
            amount = MoneyAmount.parseRubles("2000"),
            description = "Обновлённая покупка"
        )
        val updated = KudirBook.synchronize(listOf(changed), listOf(original)).single()
        assertEquals(changed.eventDate, updated.eventDate)
        assertEquals(changed.amount, updated.amount)
        assertEquals(changed.description, updated.description)
        assertEquals(KudirExpenseStatus.NEEDS_REVIEW, updated.expenseStatus)
    }

    @Test fun preservesExistingManualRowsAndAddsNewSources() {
        val manual = KudirEntry(
            id = "manual-1",
            eventDate = LocalDate.parse("2026-01-01"),
            type = KudirRecordType.INCOME,
            amount = MoneyAmount.parseRubles("100"),
            description = "Ручная запись"
        )
        val result = KudirBook.synchronize(listOf(operation("new-1", LedgerDirection.INCOME)), listOf(manual))
        assertEquals(2, result.size)
        assertEquals("manual-1", result.first().id)
    }
}
