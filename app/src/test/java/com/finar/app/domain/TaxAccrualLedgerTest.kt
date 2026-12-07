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
    @Test fun onlyConfirmedQuarterAdvancesFeedCumulativeTaxCalculator() {
        val q2 = accrual.copy(id = "2026-usn-q2", periodCode = "Q2")
        val annual = accrual.copy(
            id = "2026-usn-annual",
            periodCode = "YEAR",
            kind = TaxAccrualKind.USN_ANNUAL
        )
        val payments = listOf(
            TaxAccrualPayment("q1-paid", accrual.id, MoneyAmount.parseRubles("3000"),
                LocalDate.parse("2026-04-20"), TaxPaymentConfirmation.USER_CONFIRMED),
            TaxAccrualPayment("q2-paid", q2.id, MoneyAmount.parseRubles("2000"),
                LocalDate.parse("2026-07-20"), TaxPaymentConfirmation.BANK_CONFIRMED),
            TaxAccrualPayment("annual-paid", annual.id, MoneyAmount.parseRubles("1000"),
                LocalDate.parse("2027-04-20"), TaxPaymentConfirmation.BANK_CONFIRMED)
        )
        val advances = TaxAccrualLedger.toRecordedUsnAdvances(
            2026, listOf(accrual, q2, annual), payments
        )
        assertEquals(2, advances.size)
        assertEquals(5_000_00L, advances.sumOf { it.amount.kopecks })
        assertEquals(
            listOf(LocalDate.parse("2026-04-20"), LocalDate.parse("2026-07-20")),
            advances.map { it.date }
        )
    }

    @Test fun paymentsFromAnotherTaxYearAreNotCounted() {
        val oldYear = accrual.copy(id = "2025-usn-q1", taxYear = 2025)
        val payment = TaxAccrualPayment(
            "old-year-payment", oldYear.id, MoneyAmount.parseRubles("4000"),
            LocalDate.parse("2025-04-20"), TaxPaymentConfirmation.USER_CONFIRMED
        )
        val advances = TaxAccrualLedger.toRecordedUsnAdvances(2026, listOf(oldYear), listOf(payment))
        assertEquals(0, advances.size)
    }

}
