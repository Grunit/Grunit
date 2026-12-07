package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class AutomaticUsnTaxCalculatorTest {
    private fun row(id: String, date: String, type: KudirRecordType, rubles: String, status: KudirExpenseStatus = KudirExpenseStatus.NEEDS_REVIEW) =
        KudirEntry(id, LocalDate.parse(date), type, MoneyAmount.parseRubles(rubles), id, expenseStatus = status)

    @Test fun calculatesFromKudirAndCarriesCumulativeTaxPeriods() {
        val records = listOf(
            row("income-q1", "2026-02-10", KudirRecordType.INCOME, "1000000"),
            row("income-q2", "2026-05-10", KudirRecordType.INCOME, "500000"),
            row("expense-ok", "2026-05-12", KudirRecordType.EXPENSE, "200000", KudirExpenseStatus.ELIGIBLE),
            row("expense-review", "2026-05-15", KudirRecordType.EXPENSE, "300000")
        )
        val result = AutomaticUsnTaxCalculator.calculate(
            TaxProfile(usnObject = UsnObject.INCOME_MINUS_EXPENSES),
            records,
            listOf(RecordedTaxPayment(LocalDate.parse("2026-05-20"), MoneyAmount.parseRubles("1000"), TaxPaymentKind.USN_ADVANCE))
        )
        assertEquals(4, result.size)
        assertEquals(1_000_000_00L, result[0].cumulativeIncome.kopecks)
        assertEquals(1_500_000_00L, result[1].cumulativeIncome.kopecks)
        assertEquals(200_000_00L, result[1].cumulativeEligibleExpenses.kopecks)
        assertEquals(100_000L, result[1].advancesAlreadyPaid.kopecks)
        assertTrue(result[1].taxStillDue.kopecks >= 0)
    }

    @Test fun fixedContributionPlanAccumulatesByQuarter() {
        val result = AutomaticUsnTaxCalculator.calculate(TaxProfile(), emptyList(), emptyList())
        assertEquals(1_434_750L, result[0].fixedContributionsPlanned.kopecks)
        assertEquals(2_869_500L, result[1].fixedContributionsPlanned.kopecks)
        assertEquals(5_739_000L, result[3].fixedContributionsPlanned.kopecks)
    }
}
