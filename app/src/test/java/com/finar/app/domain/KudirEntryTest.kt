package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.LocalDate

class KudirEntryTest {
    @Test fun acceptsIncomeWithoutExpenseDocument() {
        KudirEntry(
            id = "income-1",
            eventDate = LocalDate.parse("2026-01-15"),
            type = KudirRecordType.INCOME,
            amount = MoneyAmount.parseRubles("12500"),
            description = "Оплата услуг"
        ).validate()
    }

    @Test fun expenseNeedsReviewByDefault() {
        val entry = KudirEntry(
            id = "expense-1",
            eventDate = LocalDate.parse("2026-02-01"),
            type = KudirRecordType.EXPENSE,
            amount = MoneyAmount.parseRubles("3000"),
            description = "Покупка материалов"
        )
        assertEquals(KudirExpenseStatus.NEEDS_REVIEW, entry.expenseStatus)
        entry.validate()
    }

    @Test fun eligibleExpenseRequiresSupportingDocument() {
        val entry = KudirEntry(
            id = "expense-2",
            eventDate = LocalDate.parse("2026-02-01"),
            type = KudirRecordType.EXPENSE,
            amount = MoneyAmount.parseRubles("3000"),
            description = "Покупка материалов",
            expenseStatus = KudirExpenseStatus.ELIGIBLE
        )
        assertThrows(IllegalArgumentException::class.java) { entry.validate() }
    }

    @Test fun rejectsZeroAmountAndBlankDescription() {
        val zero = KudirEntry("zero", LocalDate.now(), KudirRecordType.INCOME, MoneyAmount.ZERO, "Оплата")
        assertThrows(IllegalArgumentException::class.java) { zero.validate() }
        val blank = zero.copy(amount = MoneyAmount.parseRubles("1"), description = " ")
        assertThrows(IllegalArgumentException::class.java) { blank.validate() }
    }

    @Test fun parsesIsoDateStrictly() {
        assertEquals(LocalDate.parse("2026-03-05"), KudirEntry.parseDate("2026-03-05"))
        assertThrows(IllegalArgumentException::class.java) { KudirEntry.parseDate("05.03.2026") }
    }
}
