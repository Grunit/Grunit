package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertThrows
import org.junit.Test
import java.math.BigDecimal

class UsnTaxCalculatorTest {
    private fun rule(
        objectType: UsnObject = UsnObject.INCOME,
        rate: String = "4",
        minimum: String = "1"
    ) = UsnTaxRule(
        region = "Тюменская область",
        usnObject = objectType,
        taxYear = 2026,
        ratePercent = BigDecimal(rate),
        minimumTaxPercent = BigDecimal(minimum),
        sourceTitle = "Test rule",
        sourceUrl = "https://example.org/law",
        effectiveFrom = "2026-01-01"
    )

    @Test fun incomeUsnCalculatesCumulativeTaxAndContributionDeductionWithoutEmployees() {
        val result = UsnTaxCalculator.calculate(
            TaxProfile(),
            rule(),
            UsnPeriodInput(
                cumulativeIncome = MoneyAmount.parseRubles("100000"),
                cumulativeEligibleContributions = MoneyAmount.parseRubles("3000")
            )
        )
        assertEquals(400000L, result.taxBeforeContributions.kopecks)
        assertEquals(300000L, result.allowedContributionDeduction.kopecks)
        assertEquals(100000L, result.amountDueNow.kopecks)
    }

    @Test fun incomeUsnCapsContributionDeductionAtHalfWithEmployees() {
        val result = UsnTaxCalculator.calculate(
            TaxProfile(employeesCount = 2),
            rule(),
            UsnPeriodInput(
                cumulativeIncome = MoneyAmount.parseRubles("100000"),
                cumulativeEligibleContributions = MoneyAmount.parseRubles("3000"),
                hasEmployees = true
            )
        )
        assertEquals(200000L, result.allowedContributionDeduction.kopecks)
        assertEquals(200000L, result.amountDueNow.kopecks)
    }

    @Test fun profileEmployeeCountAutomaticallyActivatesFiftyPercentCap() {
        val result = UsnTaxCalculator.calculate(
            TaxProfile(employeesCount = 1),
            rule(),
            UsnPeriodInput(
                cumulativeIncome = MoneyAmount.parseRubles("100000"),
                cumulativeEligibleContributions = MoneyAmount.parseRubles("3500")
            )
        )
        assertEquals(200000L, result.allowedContributionDeduction.kopecks)
        assertEquals(200000L, result.amountDueNow.kopecks)
    }

    @Test fun incomeMinusExpensesUsesDifferenceAndMinimumTaxAtYearEnd() {
        val profile = TaxProfile(usnObject = UsnObject.INCOME_MINUS_EXPENSES)
        val result = UsnTaxCalculator.calculate(
            profile,
            rule(UsnObject.INCOME_MINUS_EXPENSES, rate = "5"),
            UsnPeriodInput(
                cumulativeIncome = MoneyAmount.parseRubles("100000"),
                cumulativeEligibleExpenses = MoneyAmount.parseRubles("95000"),
                isTaxYearEnd = true
            )
        )
        assertEquals(25000L, result.taxAfterContributions.kopecks)
        assertEquals(100000L, result.minimumTax.kopecks)
        assertEquals(100000L, result.amountDueNow.kopecks)
        assertTrue(result.isMinimumTaxApplicable)
    }

    @Test fun previousAdvancesAreSubtractedFromCumulativeTax() {
        val result = UsnTaxCalculator.calculate(
            TaxProfile(),
            rule(),
            UsnPeriodInput(
                cumulativeIncome = MoneyAmount.parseRubles("100000"),
                previouslyPaidAdvances = MoneyAmount.parseRubles("2500")
            )
        )
        assertEquals(150000L, result.amountDueNow.kopecks)
    }

    @Test fun neverReturnsNegativeDueAfterOverpayment() {
        val result = UsnTaxCalculator.calculate(
            TaxProfile(),
            rule(),
            UsnPeriodInput(
                cumulativeIncome = MoneyAmount.parseRubles("100000"),
                previouslyPaidAdvances = MoneyAmount.parseRubles("5000")
            )
        )
        assertEquals(0L, result.amountDueNow.kopecks)
    }

    @Test fun rejectsRuleForWrongYearOrTaxObject() {
        assertThrows(IllegalArgumentException::class.java) {
            UsnTaxCalculator.calculate(TaxProfile(), rule(UsnObject.INCOME_MINUS_EXPENSES), UsnPeriodInput(MoneyAmount.ZERO))
        }
    }
}
