package com.finar.app.domain

import java.time.LocalDate
import java.util.UUID

enum class LedgerDirection { INCOME, EXPENSE }

enum class LedgerSource { MANUAL, BANK_IMPORT, RECEIPT, INTEGRATION }

enum class LedgerStatus { DRAFT, CONFIRMED, REVERSED }

/**
 * A source accounting event. Corrections should be represented by a separate reversal,
 * not by silently rewriting a confirmed financial event.
 */
data class LedgerEntry(
    val id: String = UUID.randomUUID().toString(),
    val eventDate: LocalDate,
    val direction: LedgerDirection,
    val amount: MoneyAmount,
    val description: String,
    val categoryId: String? = null,
    val counterpartyId: String? = null,
    val source: LedgerSource = LedgerSource.MANUAL,
    val status: LedgerStatus = LedgerStatus.DRAFT,
    val reversesEntryId: String? = null
) {
    init {
        require(description.isNotBlank()) { "Укажите назначение операции" }
        require(amount.kopecks > 0) { "Сумма операции должна быть больше нуля" }
        require(reversesEntryId == null || status == LedgerStatus.CONFIRMED) {
            "Сторнирующая операция должна быть подтверждена"
        }
    }
}
