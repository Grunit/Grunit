package com.finar.app.domain

import java.math.BigDecimal
import java.math.RoundingMode

/**
 * Monetary value stored as integer minor units. Floating-point values are deliberately unsupported.
 */
@JvmInline
value class MoneyAmount private constructor(val kopecks: Long) : Comparable<MoneyAmount> {
    override fun compareTo(other: MoneyAmount): Int = kopecks.compareTo(other.kopecks)

    operator fun plus(other: MoneyAmount): MoneyAmount =
        fromKopecks(Math.addExact(kopecks, other.kopecks))

    operator fun minus(other: MoneyAmount): MoneyAmount =
        fromKopecks(Math.subtractExact(kopecks, other.kopecks))

    fun toDecimalRubles(): BigDecimal =
        BigDecimal.valueOf(kopecks, 2).setScale(2, RoundingMode.UNNECESSARY)

    companion object {
        val ZERO: MoneyAmount = MoneyAmount(0)

        fun fromKopecks(value: Long): MoneyAmount = MoneyAmount(value)

        /**
         * Parses user-entered rubles without rounding. More than two decimal places are rejected.
         * Both comma and dot are accepted as decimal separators.
         */
        fun parseRubles(input: String): MoneyAmount {
            val normalized = input.trim().replace(',', '.')
            require(normalized.matches(Regex("""\d+(\.\d{1,2})?"""))) {
                "Введите сумму в рублях, например 1250 или 1250,50"
            }
            val kopecks = BigDecimal(normalized)
                .movePointRight(2)
                .setScale(0, RoundingMode.UNNECESSARY)
                .longValueExact()
            return MoneyAmount(kopecks)
        }
    }
}
