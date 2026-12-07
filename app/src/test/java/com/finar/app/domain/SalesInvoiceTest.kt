package com.finar.app.domain

import java.time.LocalDate
import java.math.BigDecimal
import org.junit.Assert.*
import org.junit.Test

class SalesInvoiceTest {
    private val date = LocalDate.of(2026, 12, 7)
    private fun draft() = SalesInvoice(
        id = "1", number = "СЧ-001", issueDate = date,
        recipientName = "ООО Ромашка", description = "Услуги",
        amount = MoneyAmount.fromKopecks(125050)
    )

    @Test fun draftCanBeIssued() {
        assertEquals(InvoiceStatus.ISSUED, draft().issue().status)
    }

    @Test fun onlyIssuedInvoiceCanBePaid() {
        assertThrows(IllegalArgumentException::class.java) { draft().markPaid(date) }
        assertEquals(InvoiceStatus.PAID, draft().issue().markPaid(date).status)
    }

    @Test fun paidInvoiceRequiresPaymentDate() {
        assertThrows(IllegalArgumentException::class.java) {
            draft().copy(status = InvoiceStatus.PAID).validate()
        }
    }

    @Test fun dueDateCannotPrecedeIssueDate() {
        assertThrows(IllegalArgumentException::class.java) {
            draft().copy(dueDate = date.minusDays(1)).validate()
        }
    }

    @Test fun innAndAmountAreValidated() {
        assertThrows(IllegalArgumentException::class.java) {
            draft().copy(recipientInn = "12345").validate()
        }
        assertThrows(IllegalArgumentException::class.java) {
            draft().copy(amount = MoneyAmount.ZERO).validate()
        }
    }

    @Test fun itemizedInvoiceTotalsMustMatch() {
        val line = InvoiceLine("Консультация", BigDecimal("2.5"), "час", MoneyAmount.parseRubles("1000"))
        assertEquals(250000L, line.total().kopecks)
        val invoice = draft().copy(
            amount = MoneyAmount.parseRubles("2500"),
            lines = listOf(line)
        )
        invoice.validate()
        assertThrows(IllegalArgumentException::class.java) {
            invoice.copy(amount = MoneyAmount.parseRubles("2400")).validate()
        }
    }

    @Test fun invoiceLineRejectsInvalidQuantityAndUnitPrice() {
        assertThrows(IllegalArgumentException::class.java) {
            InvoiceLine("Товар", BigDecimal.ZERO, "шт.", MoneyAmount.parseRubles("10")).validate()
        }
        assertThrows(IllegalArgumentException::class.java) {
            InvoiceLine("Товар", BigDecimal.ONE, "шт.", MoneyAmount.ZERO).validate()
        }
    }

    @Test fun paidInvoiceCannotBeCancelled() {
        val paid = draft().issue().markPaid(date)
        assertThrows(IllegalArgumentException::class.java) { paid.cancel() }
    }
}
