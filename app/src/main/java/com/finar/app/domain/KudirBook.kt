package com.finar.app.domain

/**
 * Builds draft KUDiR rows from confirmed ledger operations.
 *
 * This is deliberately conservative: every expense remains NEEDS_REVIEW.
 * A ledger category or a bank-import label is not sufficient evidence of tax deductibility.
 */
object KudirBook {
    fun synchronize(
        operations: List<LedgerEntry>,
        existing: List<KudirEntry>
    ): List<KudirEntry> {
        val linkedOperationIds = existing.mapNotNull { it.sourceOperationId }.toMutableSet()
        val additions = operations
            .asSequence()
            .filter { it.status == LedgerStatus.CONFIRMED }
            .filter { it.id !in linkedOperationIds }
            .map { operation ->
                KudirEntry(
                    id = "kudir:${operation.id}",
                    eventDate = operation.eventDate,
                    type = when (operation.direction) {
                        LedgerDirection.INCOME -> KudirRecordType.INCOME
                        LedgerDirection.EXPENSE -> KudirRecordType.EXPENSE
                    },
                    amount = operation.amount,
                    description = operation.description,
                    sourceOperationId = operation.id,
                    expenseStatus = KudirExpenseStatus.NEEDS_REVIEW
                ).also { it.validate(); linkedOperationIds += operation.id }
            }
            .toList()
        return existing + additions
    }
}
