package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.LocalDate

class UsnAdvanceNoticeTest {
    private fun period(label: String, cumulativeTax: String) = AutomaticTaxPeriod(
        periodLabel = label,
        periodEnd = LocalDate.parse("2026-03-31"),
        cumulativeIncome = MoneyAmount.ZERO,
        cumulativeEligibleExpenses = MoneyAmount.ZERO,
        additionalOnePercent = MoneyAmount.ZERO,
        fixedContributionsPlanned = MoneyAmount.ZERO,
        fixedContributionsRecordedPaid = MoneyAmount.ZERO,
        cumulativeTaxBeforeContributions = MoneyAmount.ZERO,
        taxAfterContributions = MoneyAmount.parseRubles(cumulativeTax),
        advancesAlreadyPaid = MoneyAmount.ZERO,
        taxStillDue = MoneyAmount.ZERO,
        minimumTaxApplies = false
    )

    @Test fun createsThreeIncrementalNoticeLinesWithCorrectPeriodCodesAndKbk() {
        val draft = UsnAdvanceNoticeBuilder.build(
            TaxProfile(usnObject = UsnObject.INCOME),
            listOf(period("I квартал", "6000"), period("Полугодие", "15000"), period("9 месяцев", "21000")),
            "720123456789", "7203", "71701000"
        )
        assertEquals(listOf("34/01", "34/02", "34/03"), draft.lines.map { it.periodCode })
        assertEquals(listOf(600_000L, 900_000L, 600_000L), draft.lines.map { it.amount.kopecks })
        assertEquals("18210501011010000110", draft.lines.first().kbk)
    }

    @Test fun reducesPreviouslyAssessedAmountWithNegativeLineAndOmitsZero() {
        val draft = UsnAdvanceNoticeBuilder.build(
            TaxProfile(),
            listOf(period("I квартал", "6000"), period("Полугодие", "4000"), period("9 месяцев", "4000")),
            "720123456789", "7203", "71701000"
        )
        assertEquals(2, draft.lines.size)
        assertEquals(-200_000L, draft.lines.last().amount.kopecks)
        assertEquals("34/02", draft.lines.last().periodCode)
    }

    @Test fun requiresTaxpayerAndTerritorialRequisites() {
        assertThrows(IllegalArgumentException::class.java) {
            UsnAdvanceNoticeBuilder.build(
                TaxProfile(),
                listOf(period("I квартал", "100"), period("Полугодие", "200"), period("9 месяцев", "300")),
                "123", "7203", "71701000"
            )
        }
    }

    @Test fun formAmountIsRoundedToWholeRubles() {
        val draft = UsnAdvanceNoticeBuilder.build(
            TaxProfile(),
            listOf(period("I квартал", "100.49"), period("Полугодие", "100.50"), period("9 месяцев", "100.50")),
            "720123456789", "7203", "71701000"
        )
        assertEquals(100L, draft.lines[0].amountWholeRubles)
        assertEquals(0L, draft.lines[1].amountWholeRubles)
    }

    @Test fun expenseObjectUsesSeparateKbk() {
        val draft = UsnAdvanceNoticeBuilder.build(
            TaxProfile(usnObject = UsnObject.INCOME_MINUS_EXPENSES),
            listOf(period("I квартал", "100"), period("Полугодие", "200"), period("9 месяцев", "300")),
            "720123456789", "7203", "71701000"
        )
        assertEquals("18210501021010000110", draft.lines.first().kbk)
    }
}
