package com.finar.app.domain

/**
 * Draft line for KND 1110355 (USN advance notice).
 * This is data for a user-reviewed document, not an electronic submission to FNS.
 */
data class UsnAdvanceNoticeLine(
    val taxYear: Int,
    val periodCode: String,
    val kbk: String,
    val oktmo: String,
    val amount: MoneyAmount
) {
    /** KND 1110355 amount field is entered in whole rubles, rounded from kopecks. */
    val amountWholeRubles: Long
        get() = amount.toDecimalRubles().setScale(0, java.math.RoundingMode.HALF_UP).longValueExact()
}

data class UsnAdvanceNoticeDraft(
    val taxpayerInn: String,
    val taxOfficeCode: String,
    val lines: List<UsnAdvanceNoticeLine>
) {
    init {
        require(taxpayerInn.matches(Regex("\\d{12}"))) { "ИНН ИП должен содержать 12 цифр" }
        require(taxOfficeCode.matches(Regex("\\d{4}"))) { "Код налогового органа должен содержать 4 цифры" }
        require(lines.isNotEmpty()) { "Нет ненулевых авансов для уведомления" }
        require(lines.all { it.oktmo.matches(Regex("\\d{8}|\\d{11}")) }) { "ОКТМО должен содержать 8 или 11 цифр" }
        require(lines.all { it.kbk.matches(Regex("\\d{20}")) }) { "Проверьте КБК" }
    }
}

object UsnAdvanceNoticeBuilder {
    private const val KBK_INCOME = "18210501011010000110"
    private const val KBK_INCOME_MINUS_EXPENSES = "18210501021010000110"
    private val PERIOD_CODES = listOf("34/01", "34/02", "34/03")

    /**
     * The notice contains the change in cumulative assessed advance, not the unpaid
     * balance after bank payments. A negative amount is allowed only up to the
     * previously assessed cumulative amount. Zero lines are omitted.
     */
    fun build(
        profile: TaxProfile,
        periods: List<AutomaticTaxPeriod>,
        taxpayerInn: String,
        taxOfficeCode: String,
        oktmo: String
    ): UsnAdvanceNoticeDraft {
        profile.validate()
        require(periods.size >= 3) { "Для уведомления нужны расчёты за I квартал, полугодие и 9 месяцев" }
        val expectedLabels = listOf("I квартал", "Полугодие", "9 месяцев")
        require(periods.take(3).map { it.periodLabel } == expectedLabels) {
            "Периоды расчёта идут в неверном порядке"
        }
        require(periods.take(3).all { it.periodEnd.year == profile.taxYear }) {
            "Расчёты должны относиться к выбранному налоговому году"
        }
        val kbk = when (profile.usnObject) {
            UsnObject.INCOME -> KBK_INCOME
            UsnObject.INCOME_MINUS_EXPENSES -> KBK_INCOME_MINUS_EXPENSES
        }
        var previousCumulative = 0L
        val lines = periods.take(3).mapIndexedNotNull { index, period ->
            val currentCumulative = period.taxAfterContributions.kopecks
            val rawDelta = Math.subtractExact(currentCumulative, previousCumulative)
            val boundedDelta = maxOf(rawDelta, -previousCumulative)
            previousCumulative = currentCumulative
            if (boundedDelta == 0L) null else UsnAdvanceNoticeLine(
                taxYear = profile.taxYear,
                periodCode = PERIOD_CODES[index],
                kbk = kbk,
                oktmo = oktmo,
                amount = MoneyAmount.fromKopecks(boundedDelta)
            )
        }
        return UsnAdvanceNoticeDraft(taxpayerInn, taxOfficeCode, lines)
    }
}
