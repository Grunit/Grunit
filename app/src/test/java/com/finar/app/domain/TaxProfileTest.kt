package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class TaxProfileTest {
    @Test fun defaultsToTyumenAndIncomeObject() {
        val profile = TaxProfile()
        assertEquals("Тюменская область", profile.region)
        assertEquals(UsnObject.INCOME, profile.usnObject)
        assertEquals(2026, profile.taxYear)
    }

    @Test fun acceptsIncomeMinusExpensesProfile() {
        val profile = TaxProfile(
            usnObject = UsnObject.INCOME_MINUS_EXPENSES,
            municipality = "Тюмень",
            primaryOkved = "62.01",
            employeesCount = 3
        )
        assertEquals(UsnObject.INCOME_MINUS_EXPENSES, profile.usnObject)
        assertEquals("62.01", profile.primaryOkved)
    }

    @Test fun rejectsNegativeEmployees() {
        assertThrows(IllegalArgumentException::class.java) {
            TaxProfile(employeesCount = -1).validate()
        }
    }

    @Test fun rejectsMalformedOkved() {
        assertThrows(IllegalArgumentException::class.java) {
            TaxProfile(primaryOkved = "62..1").validate()
        }
    }

    @Test fun rejectsInvalidTaxYear() {
        assertThrows(IllegalArgumentException::class.java) {
            TaxProfile(taxYear = 1800).validate()
        }
    }
    @Test fun regionPickerContainsAllFederalSubjectsWithoutDuplicates() {
        assertEquals(89, RussianTaxRegions.all.size)
        assertEquals(89, RussianTaxRegions.all.toSet().size)
        assertEquals(true, RussianTaxRegions.all.contains("Тюменская область"))
    }

    @Test fun unverifiedRegionalBenefitsFallBackToFederalBaseRate() {
        val profile = TaxProfile(region = "Новосибирская область", taxYear = 2026)
        val rule = UsnTaxRuleCatalog.find(profile)
        assertEquals("6.00", rule?.ratePercent?.toPlainString())
        assertEquals("ФНС России: базовые ставки УСН на 2026 год; региональные льготы не применены без подтверждения права", rule?.sourceTitle)
    }

    @Test fun allSelectableRegionsHaveSafe2026BaseRule() {
        RussianTaxRegions.all.forEach { region ->
            assertEquals(region, UsnTaxRuleCatalog.find(TaxProfile(region = region))?.region)
        }
    }

    @Test fun tyumenRatesRemainBoundToTaxObjectAndYear() {
        val incomeRule = UsnTaxRuleCatalog.find(TaxProfile(region = "Тюменская область", usnObject = UsnObject.INCOME))
        val expenseRule = UsnTaxRuleCatalog.find(TaxProfile(region = "Тюменская область", usnObject = UsnObject.INCOME_MINUS_EXPENSES))
        assertEquals("4.00", incomeRule?.ratePercent?.toPlainString())
        assertEquals("5.00", expenseRule?.ratePercent?.toPlainString())
    }

    @Test fun regionalReferenceCoversEverySelectableSubjectFor2026() {
        assertEquals(RussianTaxRegions.all.toSet(), RegionalUsnRateReference.year2026.map { it.region }.toSet())
        assertEquals(89, RegionalUsnRateReference.year2026.size)
    }

    @Test fun regionalReferenceListsCandidateRatesButDoesNotGrantEligibility() {
        val reference = RegionalUsnRateReference.find("Новосибирская область", 2026)
        assertEquals(listOf("1"), reference?.incomeRates)
        assertEquals(listOf("5"), reference?.incomeMinusExpensesRates)
        assertEquals(true, reference?.requiresEligibilityCheck)
        assertEquals("6.00", UsnTaxRuleCatalog.find(TaxProfile(region = "Новосибирская область"))?.ratePercent?.toPlainString())
    }

    @Test fun regionsWithoutPublishedReducedRateAreStillExplicitlyRepresented() {
        val reference = RegionalUsnRateReference.find("Астраханская область", 2026)
        assertEquals(emptyList<String>(), reference?.incomeRates)
        assertEquals(emptyList<String>(), reference?.incomeMinusExpensesRates)
    }

    @Test fun dadataRegionAndTypeAreNormalizedToTaxRegionNames() {
        assertEquals("Тюменская область", RussianTaxRegions.fromDaData("Тюменская", "область"))
        assertEquals("Москва", RussianTaxRegions.fromDaData("Москва", "город"))
        assertEquals("Республика Татарстан", RussianTaxRegions.fromDaData("Татарстан", "республика"))
    }

    @Test fun unknownDadataRegionIsNotGuessed() {
        assertEquals(null, RussianTaxRegions.fromDaData("Неизвестный регион", "область"))
    }

}
