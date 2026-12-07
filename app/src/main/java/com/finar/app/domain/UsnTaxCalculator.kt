package com.finar.app.domain

import java.math.BigDecimal
import java.math.RoundingMode

/**
 * Tax rule supplied by an effective-dated legal reference, never guessed by the calculator.
 * ratePercent and minimumTaxPercent are percentages (e.g. 4.00 means 4%).
 */
data class UsnTaxRule(
    val region: String,
    val usnObject: UsnObject,
    val taxYear: Int,
    val ratePercent: BigDecimal,
    val minimumTaxPercent: BigDecimal = BigDecimal("1.00"),
    val sourceTitle: String,
    val sourceUrl: String,
    val effectiveFrom: String,
    val effectiveTo: String? = null
) {
    init {
        require(region.isNotBlank())
        require(ratePercent > BigDecimal.ZERO && ratePercent <= BigDecimal("100"))
        require(minimumTaxPercent >= BigDecimal.ZERO && minimumTaxPercent <= BigDecimal("100"))
        require(sourceTitle.isNotBlank() && sourceUrl.startsWith("https://"))
        require(effectiveFrom.isNotBlank())
    }
}

data class UsnPeriodInput(
    val cumulativeIncome: MoneyAmount,
    val cumulativeEligibleExpenses: MoneyAmount = MoneyAmount.ZERO,
    val cumulativeEligibleContributions: MoneyAmount = MoneyAmount.ZERO,
    val previouslyPaidAdvances: MoneyAmount = MoneyAmount.ZERO,
    val hasEmployees: Boolean = false,
    val isTaxYearEnd: Boolean = false
)

data class UsnTaxResult(
    val taxBeforeContributions: MoneyAmount,
    val allowedContributionDeduction: MoneyAmount,
    val taxAfterContributions: MoneyAmount,
    val minimumTax: MoneyAmount,
    val amountDueNow: MoneyAmount,
    val isMinimumTaxApplicable: Boolean,
    val ruleSourceTitle: String,
    val ruleSourceUrl: String
)

/**
 * Computes a cumulative USN amount for an input reporting period.
 * The caller must provide cumulative totals from the start of the tax year.
 * It does not replace reconciliation against the taxpayer's ENS or a tax declaration.
 */
object UsnTaxCalculator {
    fun calculate(profile: TaxProfile, rule: UsnTaxRule, input: UsnPeriodInput): UsnTaxResult {
        profile.validate()
        require(profile.region.equals(rule.region, ignoreCase = true)) { "Нет правила для выбранного региона" }
        require(profile.usnObject == rule.usnObject) { "Налоговое правило не соответствует объекту УСН" }
        require(profile.taxYear == rule.taxYear) { "Налоговое правило не соответствует налоговому году" }
        require(input.cumulativeIncome.kopecks >= 0)
        require(input.cumulativeEligibleExpenses.kopecks >= 0)
        require(input.cumulativeEligibleContributions.kopecks >= 0)
        require(input.previouslyPaidAdvances.kopecks >= 0)

        val income = input.cumulativeIncome
        val rate = rule.ratePercent.movePointLeft(2)
        val base = when (profile.usnObject) {
            UsnObject.INCOME -> income
            UsnObject.INCOME_MINUS_EXPENSES -> {
                val difference = income.kopecks - input.cumulativeEligibleExpenses.kopecks
                MoneyAmount.fromKopecks(maxOf(0L, difference))
            }
        }
        val taxBefore = percent(base, rate)

        val deduction = if (profile.usnObject == UsnObject.INCOME) {
            val contributions = input.cumulativeEligibleContributions
            if (input.hasEmployees || profile.employeesCount > 0) {
                val cap = MoneyAmount.fromKopecks(taxBefore.kopecks / 2)
                minOf(contributions, cap)
            } else minOf(contributions, taxBefore)
        } else MoneyAmount.ZERO

        val afterDeduction = MoneyAmount.fromKopecks(maxOf(0L, taxBefore.kopecks - deduction.kopecks))
        val minimumTax = if (profile.usnObject == UsnObject.INCOME_MINUS_EXPENSES && input.isTaxYearEnd) {
            percent(income, rule.minimumTaxPercent.movePointLeft(2))
        } else MoneyAmount.ZERO
        val finalCumulativeTax = if (minimumTax > afterDeduction) minimumTax else afterDeduction
        val due = MoneyAmount.fromKopecks(maxOf(0L, finalCumulativeTax.kopecks - input.previouslyPaidAdvances.kopecks))

        return UsnTaxResult(
            taxBeforeContributions = taxBefore,
            allowedContributionDeduction = deduction,
            taxAfterContributions = afterDeduction,
            minimumTax = minimumTax,
            amountDueNow = due,
            isMinimumTaxApplicable = minimumTax > afterDeduction,
            ruleSourceTitle = rule.sourceTitle,
            ruleSourceUrl = rule.sourceUrl
        )
    }

    private fun percent(amount: MoneyAmount, fraction: BigDecimal): MoneyAmount {
        val kopecks = BigDecimal.valueOf(amount.kopecks)
            .multiply(fraction)
            .setScale(0, RoundingMode.HALF_UP)
            .longValueExact()
        return MoneyAmount.fromKopecks(kopecks)
    }
}
