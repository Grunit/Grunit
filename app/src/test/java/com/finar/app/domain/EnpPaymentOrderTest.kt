package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.LocalDate

class EnpPaymentOrderTest {
    @Test fun usesFns2026RecipientDetails() {
        val recipient = EnpRecipientRequisites()
        assertEquals("770701001", recipient.kpp)
        assertEquals("017003983", recipient.bik)
        assertEquals("40102810445370000059", recipient.bankAccount)
        assertEquals("03100643000000018500", recipient.treasuryAccount)
        assertEquals("18201061201010000510", recipient.kbk)
        assertEquals("0", recipient.payerKpp)
    }

    @Test fun rejectsInvalidPayerAndZeroAmount() {
        assertThrows(IllegalArgumentException::class.java) {
            EnpPaymentOrder("ИП Иванов", "123", MoneyAmount.parseRubles("100"), LocalDate.now(), "I квартал")
        }
        assertThrows(IllegalArgumentException::class.java) {
            EnpPaymentOrder("Иванов Иван Иванович", "123456789012", MoneyAmount.ZERO, LocalDate.now(), "I квартал")
        }
    }
}
