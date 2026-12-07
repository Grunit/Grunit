package com.finar.app.domain

import java.time.LocalDate

enum class TaxPaymentKind { USN_ADVANCE, INSURANCE_CONTRIBUTION }

data class RecordedTaxPayment(
    val date: LocalDate,
    val amount: MoneyAmount,
    val kind: TaxPaymentKind
)

data class AutomaticTaxPeriod(
    val periodLabel: String,
    val periodEnd: LocalDate,
    val cumulativeIncome: MoneyAmount,
    val cumulativeEligibleExpenses: MoneyAmount,
    val additionalOnePercent: MoneyAmount,
    val fixedContributionsPlanned: MoneyAmount,
    val fixedContributionsRecordedPaid: MoneyAmount,
    val cumulativeTaxBeforeContributions: MoneyAmount,
    val taxAfterContributions: MoneyAmount,
    val advancesAlreadyPaid: MoneyAmount,
    val taxStillDue: MoneyAmount,
    val minimumTaxApplies: Boolean
)

/**
 * Rebuilds USN estimates from KUDiR and recorded payment operations.
 * Expense eligibility is inherited from the reviewed KUDiR register; ordinary
 * ledger outflows never become deductible merely because they are expenses.
 */
object AutomaticUsnTaxCalculator {
    fun calculate(
        profile: TaxProfile,
        records: List<KudirEntry>,
        payments: List<RecordedTaxPayment>
    ): List<AutomaticTaxPeriod> {
        require(profile.taxYear == 2026) { "Автоматический расчёт пока проверен для 2026 года" }
        val rule = UsnTaxRuleCatalog.find(profile)
            ?: throw IllegalArgumentException("Для выбранного региона и режима нет проверенного налогового правила")
        val fixedAnnual = TaxCalendarPlanner.fixedContribution(profile.taxYear)
            ?: throw IllegalArgumentException("Нет суммы фиксированных взносов для выбранного года")
        val fixedInstallments = TaxCalendarPlanner.quarterlyFixedInstallments(profile.taxYear)
            ?: throw IllegalArgumentException("Нет графика страховых взносов для выбранного года")
        val periodEnds = listOf(
            LocalDate.of(profile.taxYear, 3, 31),
            LocalDate.of(profile.taxYear, 6, 30),
            LocalDate.of(profile.taxYear, 9, 30),
            LocalDate.of(profile.taxYear, 12, 31)
        )
        val labels = listOf("I квартал", "Полугодие", "9 месяцев", "Год")
        return periodEnds.mapIndexed { index, end ->
            val from = LocalDate.of(profile.taxYear, 1, 1)
            val rows = records.filter { !it.eventDate.isBefore(from) && !it.eventDate.isAfter(end) }
            val income = rows.filter { it.type == KudirRecordType.INCOME }
                .sumOf { it.amount.kopecks }
            val eligibleExpenses = rows.filter {
                it.type == KudirRecordType.EXPENSE && it.expenseStatus == KudirExpenseStatus.ELIGIBLE
            }.sumOf { it.amount.kopecks }
            val incomeAmount = MoneyAmount.fromKopecks(income)
            val expenseAmount = MoneyAmount.fromKopecks(eligibleExpenses)
            val onePercent = TaxCalendarPlanner.additionalOnePercent(profile, incomeAmount, expenseAmount)
            val accruedFixed = fixedAnnual
            val contributionsForUsn = MoneyAmount.fromKopecks(
                Math.addExact(accruedFixed.kopecks, onePercent.kopecks)
            )
            val taxExpenses = if (profile.usnObject == UsnObject.INCOME_MINUS_EXPENSES) {
                MoneyAmount.fromKopecks(Math.addExact(eligibleExpenses, contributionsForUsn.kopecks))
            } else expenseAmount
            val paidAdvances = payments.asSequence()
                .filter { it.kind == TaxPaymentKind.USN_ADVANCE && !it.date.isAfter(end) && it.date.year == profile.taxYear }
                .sumOf { it.amount.kopecks }
            val fixedPaid = payments.asSequence()
                .filter { it.kind == TaxPaymentKind.INSURANCE_CONTRIBUTION && !it.date.isAfter(end) && it.date.year == profile.taxYear }
                .sumOf { it.amount.kopecks }
            val result = UsnTaxCalculator.calculate(
                profile,
                rule,
                UsnPeriodInput(
                    cumulativeIncome = incomeAmount,
                    cumulativeEligibleExpenses = taxExpenses,
                    cumulativeEligibleContributions = if (profile.usnObject == UsnObject.INCOME) contributionsForUsn else MoneyAmount.ZERO,
                    previouslyPaidAdvances = MoneyAmount.fromKopecks(paidAdvances),
                    hasEmployees = profile.employeesCount > 0,
                    isTaxYearEnd = index == 3
                )
            )
            AutomaticTaxPeriod(
                periodLabel = labels[index],
                periodEnd = end,
                cumulativeIncome = incomeAmount,
                cumulativeEligibleExpenses = expenseAmount,
                additionalOnePercent = onePercent,
                fixedContributionsPlanned = MoneyAmount.fromKopecks(fixedInstallments.take(index + 1).sumOf { it.kopecks }),
                fixedContributionsRecordedPaid = MoneyAmount.fromKopecks(fixedPaid),
                cumulativeTaxBeforeContributions = result.taxBeforeContributions,
                taxAfterContributions = result.taxAfterContributions,
                advancesAlreadyPaid = MoneyAmount.fromKopecks(paidAdvances),
                taxStillDue = result.amountDueNow,
                minimumTaxApplies = result.isMinimumTaxApplicable
            )
        }
    }
}
