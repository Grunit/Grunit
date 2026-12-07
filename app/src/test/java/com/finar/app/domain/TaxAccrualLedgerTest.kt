package com.finar.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.LocalDate

class TaxAccrualLedgerTest {
    private val accrual = TaxAccrual(
        id = "2026-usn-q1",
        taxYear = 2026,
        periodCode = "Q1",
        title = "Аванс УСН за I квартал",
        kind = TaxAccrualKind.USN_ADVANCE,
        amount = MoneyAmount.parseRubles("12000"),
        dueDate = LocalDate.parse("2026-04-28")
    )

    @Test fun statusChangesOnlyAfterConfirmedPaymentIsRegistered() {
        val empty = TaxAccrualLedger.balance(accrual, emptyList())
        assertEquals(TaxAccrualStatus.UNPAID, empty.status)
        assertEquals(1_200_000L, empty.remaining.kopecks)

        val partial = TaxAccrualPayment(
            "payment-1", accrual.id, MoneyAmount.parseRubles("5000"),
            LocalDate.parse("2026-04-20"), TaxPaymentConfirmation.USER_CONFIRMED
        )
        val payments = TaxAccrualLedger.registerPayment(accrual, emptyList(), partial)
        val balance = TaxAccrualLedger.balance(accrual, payments)
        assertEquals(TaxAccrualStatus.PARTIALLY_PAID, balance.status)
        assertEquals(500_000L, balance.confirmedPaid.kopecks)
        assertEquals(700_000L, balance.remaining.kopecks)
    }

    @Test fun fullPaymentMarksOnlyItsOwnAccrualPaid() {
        val payment = TaxAccrualPayment(
            "payment-1", accrual.id, accrual.amount,
            LocalDate.parse("2026-04-20"), TaxPaymentConfirmation.BANK_CONFIRMED
        )
        val balance = TaxAccrualLedger.balance(accrual, listOf(payment))
        assertEquals(TaxAccrualStatus.PAID, balance.status)
        assertEquals(0L, balance.remaining.kopecks)
    }

    @Test fun duplicateAndOverpaymentAreRejected() {
        val payment = TaxAccrualPayment(
            "payment-1", accrual.id, MoneyAmount.parseRubles("7000"),
            LocalDate.parse("2026-04-20"), TaxPaymentConfirmation.USER_CONFIRMED
        )
        val once = listOf(payment)
        assertThrows(IllegalArgumentException::class.java) {
            TaxAccrualLedger.registerPayment(accrual, once, payment)
        }
        val excessive = payment.copy(
            id = "payment-2",
            amount = MoneyAmount.parseRubles("6000")
        )
        assertThrows(IllegalArgumentException::class.java) {
            TaxAccrualLedger.registerPayment(accrual, once, excessive)
        }
    }

    @Test fun paymentsCannotBeAttachedToAnotherQuarter() {
        val otherQuarter = accrual.copy(id = "2026-usn-q2", periodCode = "Q2")
        val payment = TaxAccrualPayment(
            "payment-1", accrual.id, MoneyAmount.parseRubles("100"),
            LocalDate.parse("2026-04-20"), TaxPaymentConfirmation.USER_CONFIRMED
        )
        assertThrows(IllegalArgumentException::class.java) {
            TaxAccrualLedger.registerPayment(otherQuarter, emptyList(), payment)
        }
    }
}
