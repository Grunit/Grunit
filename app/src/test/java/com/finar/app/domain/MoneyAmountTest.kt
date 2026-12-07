package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class MoneyAmountTest {
    @Test fun parsesCommaAndDotExactly() {
        assertEquals(125050L, MoneyAmount.parseRubles("1 250,50".replace(" ", "")).kopecks)
        assertEquals(999L, MoneyAmount.parseRubles("9.99").kopecks)
    }

    @Test fun rejectsMoreThanTwoFractionDigits() {
        assertThrows(IllegalArgumentException::class.java) {
            MoneyAmount.parseRubles("10.001")
        }
    }

    @Test fun additionUsesIntegerKopecks() {
        val total = MoneyAmount.parseRubles("10,10") + MoneyAmount.parseRubles("0,20")
        assertEquals(1030L, total.kopecks)
    }
}
