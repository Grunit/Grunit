package com.finar.app.domain

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.DayOfWeek
import java.time.LocalDate

/**
 * Planning rules for the 2026 Russian sole-proprietor USN calendar.
 * Quarterly fixed-contribution dates are cash-flow recommendations, not statutory
 * quarterly deadlines. The statutory fixed contribution deadline is 28 December.
 */
data class TaxCalendarEvent(
    val date: LocalDate,
    val title: String,
    val description: String,
    val isStatutoryDeadline: Boolean,
    val order: Int
)

object TaxCalendarPlanner {
    const val SUPPORTED_YEAR = 2026
    const val FIXED_CONTRIBUTION_KOPECKS = 5_739_000L
    const val INCOME_THRESHOLD_KOPECKS = 30_000_000L
    const val ADDITIONAL_CONTRIBUTION_CAP_KOPECKS = 32_181_800L

    fun fixedContribution(year: Int): MoneyAmount? =
        if (year == SUPPORTED_YEAR) MoneyAmount.fromKopecks(FIXED_CONTRIBUTION_KOPECKS) else null

    fun quarterlyFixedInstallments(year: Int): List<MoneyAmount>? {
        val annual = fixedContribution(year) ?: return null
        val regular = annual.kopecks / 4
        return (1..4).map { quarter ->
            val amount = if (quarter == 4) annual.kopecks - regular * 3 else regular
            MoneyAmount.fromKopecks(amount)
        }
    }

    /**
     * 1% estimate. For Income the base is gross income. For Income minus Expenses,
     * the 2026 base is income less eligible expenses, excluding the entrepreneur's
     * own fixed/additional insurance contributions.
     */
    fun additionalOnePercent(
        profile: TaxProfile,
        cumulativeIncome: MoneyAmount,
        cumulativeEligibleExpenses: MoneyAmount
    ): MoneyAmount {
        require(profile.taxYear == SUPPORTED_YEAR) { "Правило 1% настроено только для 2026 года" }
        require(cumulativeIncome.kopecks >= 0 && cumulativeEligibleExpenses.kopecks >= 0)
        val base = when (profile.usnObject) {
            UsnObject.INCOME -> cumulativeIncome.kopecks
            UsnObject.INCOME_MINUS_EXPENSES ->
                maxOf(0L, cumulativeIncome.kopecks - cumulativeEligibleExpenses.kopecks)
        }
        val excess = maxOf(0L, base - INCOME_THRESHOLD_KOPECKS)
        val calculated = BigDecimal.valueOf(excess)
            .multiply(BigDecimal("0.01"))
            .setScale(0, RoundingMode.HALF_UP)
            .longValueExact()
        return MoneyAmount.fromKopecks(minOf(calculated, ADDITIONAL_CONTRIBUTION_CAP_KOPECKS))
    }

    fun events(year: Int): List<TaxCalendarEvent>? {
        if (year != SUPPORTED_YEAR) return null
        val fixedDates = listOf(
            LocalDate.of(year, 3, 31),
            LocalDate.of(year, 6, 30),
            LocalDate.of(year, 9, 30),
            LocalDate.of(year, 12, 28)
        )
        val advanceDates = listOf(
            LocalDate.of(year, 4, 28),
            LocalDate.of(year, 7, 28),
            LocalDate.of(year, 10, 28)
        )
        val fixedEvents = fixedDates.mapIndexed { index, date ->
            TaxCalendarEvent(
                date = date,
                title = "Страховые взносы за ${index + 1} квартал",
                description = "Рекомендуемый платёж ${index + 1}/4 из фиксированного годового взноса. Это планирование платежей, а не обязательный квартальный срок.",
                isStatutoryDeadline = index == 3,
                order = 0
            )
        }
        val advanceEvents = advanceDates.mapIndexed { index, date ->
            val period = listOf("I квартал", "полугодие", "9 месяцев")[index]
            TaxCalendarEvent(
                date = nextWeekday(date),
                title = "Авансовый платёж УСН · $period",
                description = "Сначала проверьте учёт страховых взносов, затем перечисляйте рассчитанный остаток аванса.",
                isStatutoryDeadline = true,
                order = 1
            )
        }
        val annualEvents = listOf(
            TaxCalendarEvent(
                date = nextWeekday(LocalDate.of(year + 1, 4, 28)),
                title = "Годовой налог УСН за $year",
                description = "Срок уплаты налога ИП за год после зачёта авансов и допустимого уменьшения на взносы.",
                isStatutoryDeadline = true,
                order = 1
            ),
            TaxCalendarEvent(
                date = nextWeekday(LocalDate.of(year + 1, 7, 1)),
                title = "Дополнительный взнос 1% за $year",
                description = "1% с базы свыше 300 000 ₽. Рассчитывается по итогам года; предельная сумма для 2026 года — 321 818 ₽.",
                isStatutoryDeadline = true,
                order = 0
            )
        )
        return (fixedEvents + advanceEvents + annualEvents).sortedWith(compareBy<TaxCalendarEvent> { it.date }.thenBy { it.order })
    }

    private fun nextWeekday(date: LocalDate): LocalDate {
        var result = date
        while (result.dayOfWeek == DayOfWeek.SATURDAY || result.dayOfWeek == DayOfWeek.SUNDAY) {
            result = result.plusDays(1)
        }
        return result
    }
}
