package com.finar.app.domain

import java.math.BigDecimal

/**
 * Small, explicit catalogue of rules verified against an official FNS publication.
 * No fallback rate is returned for unknown regions or years.
 */
object UsnTaxRuleCatalog {
    private const val TYUMEN_FNS_SOURCE =
        "https://www.nalog.gov.ru/rn72/news/activities_fts/16601141/"

    fun find(profile: TaxProfile): UsnTaxRule? {
        if (!profile.region.equals("Тюменская область", ignoreCase = true)) return null
        if (profile.taxYear != 2026) return null

        val rate = when (profile.usnObject) {
            UsnObject.INCOME -> BigDecimal("4.00")
            UsnObject.INCOME_MINUS_EXPENSES -> BigDecimal("5.00")
        }
        return UsnTaxRule(
            region = "Тюменская область",
            usnObject = profile.usnObject,
            taxYear = 2026,
            ratePercent = rate,
            minimumTaxPercent = BigDecimal("1.00"),
            sourceTitle = "ФНС России, УФНС по Тюменской области: изменения налогового законодательства на 2026 год",
            sourceUrl = TYUMEN_FNS_SOURCE,
            effectiveFrom = "2026-01-01",
            effectiveTo = "2026-12-31"
        )
    }
}
