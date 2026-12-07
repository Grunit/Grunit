package com.finar.app.domain

import org.junit.Assert.assertThrows
import org.junit.Test

class IpRequisitesTest {
    private fun valid() = IpRequisites(
        fullName = "Иванов Иван Иванович",
        inn = "123456789012"
    )

    @Test fun acceptsRequiredIdentityFields() {
        valid().validate()
    }

    @Test fun requiresTwelveDigitInn() {
        assertThrows(IllegalArgumentException::class.java) {
            valid().copy(inn = "1234567890").validate()
        }
    }

    @Test fun validatesOgrnipAndBankNumbers() {
        assertThrows(IllegalArgumentException::class.java) {
            valid().copy(ogrnip = "123").validate()
        }
        assertThrows(IllegalArgumentException::class.java) {
            valid().copy(bik = "12345678").validate()
        }
        assertThrows(IllegalArgumentException::class.java) {
            valid().copy(settlementAccount = "123").validate()
        }
    }

    @Test fun bankDetailsMustBeComplete() {
        assertThrows(IllegalArgumentException::class.java) {
            valid().copy(bankName = "Банк").validate()
        }
    }

    @Test fun acceptsCompleteBankDetails() {
        valid().copy(
            ogrnip = "123456789012345",
            legalAddress = "г. Тюмень",
            bankName = "Банк",
            bik = "044525225",
            settlementAccount = "40702810900000000001",
            correspondentAccount = "30101810400000000225",
            email = "ip@example.ru"
        ).validate()
    }
}
