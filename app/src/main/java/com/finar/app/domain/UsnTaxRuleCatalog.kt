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
        if (profile.taxYear != 2026) return null
        if (RussianTaxRegions.all.none { it.equals(profile.region, ignoreCase = true) }) return null

        if (profile.region.equals("Тюменская область", ignoreCase = true)) {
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
                sourceTitle = "ФНС России, УФНС по Тюменской области: ставки УСН на 2026 год",
                sourceUrl = TYUMEN_FNS_SOURCE,
                effectiveFrom = "2026-01-01",
                effectiveTo = "2026-12-31"
            )
        }

        // Safe federal default. Regional reduced rates are stored separately as
        // candidate benefits and are never selected until taxpayer eligibility
        // has been verified against the regional act.
        val baseRate = when (profile.usnObject) {
            UsnObject.INCOME -> BigDecimal("6.00")
            UsnObject.INCOME_MINUS_EXPENSES -> BigDecimal("15.00")
        }
        return UsnTaxRule(
            region = profile.region,
            usnObject = profile.usnObject,
            taxYear = 2026,
            ratePercent = baseRate,
            minimumTaxPercent = BigDecimal("1.00"),
            sourceTitle = "ФНС России: базовые ставки УСН на 2026 год; региональные льготы не применены без подтверждения права",
            sourceUrl = "https://data.nalog.ru/files/media/usn_01012026.pdf",
            effectiveFrom = "2026-01-01",
            effectiveTo = "2026-12-31"
        )
    }
}
