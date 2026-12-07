package com.finar.app.domain

import java.time.LocalDate

/** A separately tracked tax liability. Amounts are snapshots for one tax period. */
enum class TaxAccrualKind {
    USN_ADVANCE,
    USN_ANNUAL,
    FIXED_INSURANCE,
    ADDITIONAL_INSURANCE
}

enum class TaxAccrualStatus { UNPAID, PARTIALLY_PAID, PAID }

enum class TaxPaymentConfirmation {
    USER_CONFIRMED,
    BANK_CONFIRMED
}

data class TaxAccrual(
    val id: String,
    val taxYear: Int,
    val periodCode: String,
    val title: String,
    val kind: TaxAccrualKind,
    val amount: MoneyAmount,
    val dueDate: LocalDate
) {
    init {
        require(id.isNotBlank())
        require(taxYear >= 2000)
        require(periodCode.isNotBlank())
        require(title.isNotBlank())
        require(amount.kopecks >= 0)
    }
}

/**
 * A payment is attached to one accrual only after explicit confirmation.
 * Opening an external FNS or bank page must never create this record.
 */
data class TaxAccrualPayment(
    val id: String,
    val accrualId: String,
    val amount: MoneyAmount,
    val paidAt: LocalDate,
    val confirmation: TaxPaymentConfirmation,
    val externalDocumentId: String? = null
) {
    init {
        require(id.isNotBlank())
        require(accrualId.isNotBlank())
        require(amount.kopecks > 0)
    }
}

data class TaxAccrualBalance(
    val accrual: TaxAccrual,
    val confirmedPaid: MoneyAmount,
    val remaining: MoneyAmount,
    val status: TaxAccrualStatus,
    val payments: List<TaxAccrualPayment>
)

object TaxAccrualLedger {
    /** Confirmed quarterly USN advances feed the cumulative tax calculator. Annual tax payments do not. */
    fun toRecordedUsnAdvances(
        taxYear: Int,
        accruals: List<TaxAccrual>,
        payments: List<TaxAccrualPayment>
    ): List<RecordedTaxPayment> {
        val byId = accruals.associateBy { it.id }
        return payments.mapNotNull { payment ->
            val accrual = byId[payment.accrualId] ?: return@mapNotNull null
            if (accrual.taxYear != taxYear || accrual.kind != TaxAccrualKind.USN_ADVANCE) return@mapNotNull null
            if (payment.confirmation !in setOf(TaxPaymentConfirmation.USER_CONFIRMED, TaxPaymentConfirmation.BANK_CONFIRMED)) return@mapNotNull null
            RecordedTaxPayment(payment.paidAt, payment.amount, TaxPaymentKind.USN_ADVANCE)
        }
    }

    fun balance(
        accrual: TaxAccrual,
        payments: List<TaxAccrualPayment>
    ): TaxAccrualBalance {
        val related = payments.filter { it.accrualId == accrual.id }
        require(related.map { it.id }.distinct().size == related.size) {
            "Повторный идентификатор платежа"
        }
        val confirmed = related
            .filter { it.confirmation == TaxPaymentConfirmation.USER_CONFIRMED ||
                it.confirmation == TaxPaymentConfirmation.BANK_CONFIRMED }
            .fold(0L) { total, payment -> Math.addExact(total, payment.amount.kopecks) }
        require(confirmed <= accrual.amount.kopecks) {
            "Подтверждённые оплаты превышают сумму начисления"
        }
        val remaining = accrual.amount.kopecks - confirmed
        val status = when {
            confirmed == 0L -> TaxAccrualStatus.UNPAID
            remaining == 0L -> TaxAccrualStatus.PAID
            else -> TaxAccrualStatus.PARTIALLY_PAID
        }
        return TaxAccrualBalance(
            accrual = accrual,
            confirmedPaid = MoneyAmount.fromKopecks(confirmed),
            remaining = MoneyAmount.fromKopecks(remaining),
            status = status,
            payments = related.sortedBy { it.paidAt }
        )
    }

    fun registerPayment(
        accrual: TaxAccrual,
        existingPayments: List<TaxAccrualPayment>,
        payment: TaxAccrualPayment
    ): List<TaxAccrualPayment> {
        require(payment.accrualId == accrual.id) { "Платёж относится к другому начислению" }
        require(existingPayments.none { it.id == payment.id }) { "Этот платёж уже зарегистрирован" }
        val current = balance(accrual, existingPayments)
        require(payment.amount.kopecks <= current.remaining.kopecks) {
            "Сумма платежа превышает остаток начисления"
        }
        return existingPayments + payment
    }
}
