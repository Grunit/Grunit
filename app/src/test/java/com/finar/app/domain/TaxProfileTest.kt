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
}
