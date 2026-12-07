package com.finar.app.domain

import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class WorkActTest {
    private fun draft() = WorkAct(
        id = "act-1", number = "А-001", actDate = LocalDate.of(2026, 12, 7),
        customerName = "ООО Ромашка", description = "Разработка сайта",
        amount = MoneyAmount.fromKopecks(250000)
    )

    @Test fun validDraftCanBeSigned() {
        assertEquals(WorkActStatus.SIGNED, draft().sign().status)
    }

    @Test fun onlyDraftCanBeSigned() {
        assertThrows(IllegalArgumentException::class.java) { draft().sign().sign() }
    }

    @Test fun validatesCustomerAndAmount() {
        assertThrows(IllegalArgumentException::class.java) { draft().copy(customerName = " ").validate() }
        assertThrows(IllegalArgumentException::class.java) { draft().copy(amount = MoneyAmount.ZERO).validate() }
    }

    @Test fun validatesOptionalInn() {
        assertThrows(IllegalArgumentException::class.java) { draft().copy(customerInn = "123").validate() }
        draft().copy(customerInn = "123456789012").validate()
    }

    @Test fun itemizedLinesMustMatchActTotal() {\n        val line = InvoiceLine("Разработка", java.math.BigDecimal("2"), "час.", MoneyAmount.fromKopecks(125000))\n        draft().copy(lines = listOf(line)).validate()\n        assertThrows(IllegalArgumentException::class.java) { draft().copy(lines = listOf(line.copy(quantity = java.math.BigDecimal("1")))).validate() }\n    }\n\n    @Test fun legacyActWithoutLinesRemainsValid() { draft().copy(lines = emptyList()).validate() }\n\n    @Test fun canCancelDraftOrSignedAct() {
        assertEquals(WorkActStatus.CANCELLED, draft().cancel().status)
        assertEquals(WorkActStatus.CANCELLED, draft().sign().cancel().status)
    }
}
