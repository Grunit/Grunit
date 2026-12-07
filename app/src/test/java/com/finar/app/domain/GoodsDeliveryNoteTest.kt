package com.finar.app.domain

import java.math.BigDecimal
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class GoodsDeliveryNoteTest {
    private fun note(lines: List<InvoiceLine>, amount: Long = 15000L) = GoodsDeliveryNote(
        id = "note-1",
        number = "15",
        documentDate = LocalDate.of(2026, 12, 8),
        customerName = "Покупатель",
        description = "Товары по счёту",
        amount = MoneyAmount.fromKopecks(amount),
        linkedInvoiceId = "invoice-1",
        lines = lines
    )

    @Test fun acceptsItemizedLinesWhenTheirTotalMatches() {
        val lines = listOf(
            InvoiceLine("Кабель", BigDecimal("2"), "шт.", MoneyAmount.fromKopecks(5000)),
            InvoiceLine("Монтажный комплект", BigDecimal("1"), "усл. ед.", MoneyAmount.fromKopecks(5000))
        )
        note(lines, 15000).validate()
        assertEquals(15000L, lines.sumOf { it.total().kopecks })
    }

    @Test fun rejectsItemizedLinesWhenTheirTotalDiffers() {
        val lines = listOf(
            InvoiceLine("Кабель", BigDecimal("2"), "шт.", MoneyAmount.fromKopecks(5000))
        )
        assertThrows(IllegalArgumentException::class.java) { note(lines, 15000).validate() }
    }

    @Test fun supportsLegacyNotesWithoutLines() {
        note(emptyList(), 15000).validate()
    }
    @Test fun confirmsActualShipmentAndRecalculatesPartialTotal() {
        val original = note(listOf(
            InvoiceLine("Кабель", BigDecimal("3"), "шт.", MoneyAmount.fromKopecks(5000))
        ), 15000)
        val actual = original.confirmActualShipment(listOf(
            InvoiceLine("Кабель", BigDecimal("2"), "шт.", MoneyAmount.fromKopecks(5000))
        ))
        assertEquals(DeliveryNoteStatus.DELIVERED, actual.status)
        assertEquals(10000L, actual.amount.kopecks)
        assertEquals(BigDecimal("2"), actual.lines.single().quantity)
    }

    @Test fun cannotConfirmEmptyShipmentOrModifyAlreadyDeliveredNote() {
        val draft = note(emptyList(), 15000)
        assertThrows(IllegalArgumentException::class.java) { draft.confirmActualShipment(emptyList()) }
        val delivered = note(listOf(
            InvoiceLine("Кабель", BigDecimal("1"), "шт.", MoneyAmount.fromKopecks(5000))
        ), 5000).copy(status = DeliveryNoteStatus.DELIVERED)
        assertThrows(IllegalArgumentException::class.java) {
            delivered.confirmActualShipment(delivered.lines)
        }
    }

    @Test fun rejectsShipmentQuantityAboveInvoiceQuantity() {
        val original = note(listOf(
            InvoiceLine("Кабель", BigDecimal("2"), "шт.", MoneyAmount.fromKopecks(5000))
        ), 10000)
        assertThrows(IllegalArgumentException::class.java) {
            original.confirmActualShipment(listOf(
                InvoiceLine("Кабель", BigDecimal("3"), "шт.", MoneyAmount.fromKopecks(5000))
            ))
        }
    }

    @Test fun keepsInvoicePriceAndProductIdentityOnShipment() {
        val original = note(listOf(
            InvoiceLine("Кабель", BigDecimal("2"), "шт.", MoneyAmount.fromKopecks(5000))
        ), 10000)
        assertThrows(IllegalArgumentException::class.java) {
            original.confirmActualShipment(listOf(
                InvoiceLine("Другой товар", BigDecimal("1"), "шт.", MoneyAmount.fromKopecks(5000))
            ))
        }
        assertThrows(IllegalArgumentException::class.java) {
            original.confirmActualShipment(listOf(
                InvoiceLine("Кабель", BigDecimal("1"), "шт.", MoneyAmount.fromKopecks(6000))
            ))
        }
    }

}
