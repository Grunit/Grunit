package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.LocalDate

class SalesInvoiceTest {
    private fun draft() = SalesInvoice(
        id = "inv-1",
        number = "Ф-001",
        issueDate = LocalDate.parse("2026-03-01"),
        dueDate = LocalDate.parse("2026-03-10"),
        recipientName = "ООО Ромашка",
        recipientInn = "7701234567",
        description = "Разработка сайта",
        amount = MoneyAmount.parseRubles("25000")
    )

    @Test fun validatesDraftAndIssuesIt() {
        val issued = draft().also { it.validate() }.issue()
        assertEquals(InvoiceStatus.ISSUED, issued.status)
    }

    @Test fun onlyIssuedInvoiceCanBeMarkedPaid() {
        assertThrows(IllegalArgumentException::class.java) {
            draft().markPaid(LocalDate.parse("2026-03-05"))
        }
        val paid = draft().issue().markPaid(LocalDate.parse("2026-03-05"), "operation-1")
        assertEquals(InvoiceStatus.PAID, paid.status)
        assertEquals("operation-1", paid.linkedOperationId)
    }

    @Test fun paidInvoiceRequiresPaymentDate() {
        val invalid = draft().copy(status = InvoiceStatus.PAID)
        assertThrows(IllegalArgumentException::class.java) { invalid.validate() }
    }

    @Test fun rejectsDueDateBeforeIssueDate() {
        val invalid = draft().copy(dueDate = LocalDate.parse("2026-02-28"))
        assertThrows(IllegalArgumentException::class.java) { invalid.validate() }
    }

    @Test fun rejectsInvalidInnAndZeroAmount() {
        assertThrows(IllegalArgumentException::class.java) { draft().copy(recipientInn = "123").validate() }
        assertThrows(IllegalArgumentException::class.java) { draft().copy(amount = MoneyAmount.ZERO).validate() }
    }

    @Test fun paidInvoiceCannotBeCancelled() {
        val paid = draft().issue().markPaid(LocalDate.parse("2026-03-05"))
        assertThrows(IllegalArgumentException::class.java) { paid.cancel() }
    }
}
