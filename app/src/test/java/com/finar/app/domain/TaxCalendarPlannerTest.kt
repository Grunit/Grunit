package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class TaxCalendarPlannerTest {
    @Test fun splits2026FixedContributionIntoFourEqualInstallments() {
        val installments = TaxCalendarPlanner.quarterlyFixedInstallments(2026)!!
        assertEquals(4, installments.size)
        assertEquals(5_739_000L, installments.sumOf { it.kopecks })
        assertEquals(1_434_750L, installments.first().kopecks)
    }

    @Test fun calculatesOnePercentForIncomeAboveThreshold() {
        val amount = TaxCalendarPlanner.additionalOnePercent(
            TaxProfile(),
            MoneyAmount.parseRubles("1300000"),
            MoneyAmount.ZERO
        )
        assertEquals(1_000_000L, amount.kopecks)
    }

    @Test fun incomeMinusExpensesUsesNetBaseAndExcludesOwnContributionsFromBase() {
        val profile = TaxProfile(usnObject = UsnObject.INCOME_MINUS_EXPENSES)
        val amount = TaxCalendarPlanner.additionalOnePercent(
            profile,
            MoneyAmount.parseRubles("1300000"),
            MoneyAmount.parseRubles("500000")
        )
        assertEquals(500_000L, amount.kopecks)
    }

    @Test fun onePercentIsZeroBelowThresholdAndCappedAtAnnualMaximum() {
        val profile = TaxProfile()
        assertEquals(0L, TaxCalendarPlanner.additionalOnePercent(
            profile, MoneyAmount.parseRubles("300000"), MoneyAmount.ZERO
        ).kopecks)
        assertEquals(
            TaxCalendarPlanner.ADDITIONAL_CONTRIBUTION_CAP_KOPECKS,
            TaxCalendarPlanner.additionalOnePercent(
                profile, MoneyAmount.parseRubles("50000000"), MoneyAmount.ZERO
            ).kopecks
        )
    }

    @Test fun calendarShowsQuarterlyContributionsBeforeAdvancesAndAnnualOnePercent() {
        val events = TaxCalendarPlanner.events(2026)!!
        val marchContribution = events.indexOfFirst { it.title.contains("1 квартал") }
        val aprilAdvance = events.indexOfFirst { it.title.contains("I квартал") }
        assertNotNull(events.firstOrNull { it.title.contains("1% за 2026") })
        assert(marchContribution >= 0 && aprilAdvance > marchContribution)
    }

    @Test fun onlyReturnsVerifiedCalendarFor2026() {
        assertNull(TaxCalendarPlanner.events(2027))
        assertNull(TaxCalendarPlanner.fixedContribution(2027))
    }
}
