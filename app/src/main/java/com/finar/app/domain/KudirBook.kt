package com.finar.app.domain

/**
 * Rebuilds KUDiR rows from confirmed ledger operations.
 * Every expense starts as NEEDS_REVIEW; edits to amount/date/description invalidate
 * a prior eligibility decision so tax estimates cannot silently use stale evidence.
 */
object KudirBook {
    fun synchronize(
        operations: List<LedgerEntry>,
        existing: List<KudirEntry>
    ): List<KudirEntry> {
        val reversedSourceIds = operations.mapNotNull { it.reversesEntryId }.toSet()
        val operationsById = operations
            .filter { it.status == LedgerStatus.CONFIRMED }
            .filter { it.reversesEntryId == null && it.id !in reversedSourceIds }
            .associateBy { it.id }
        val linkedIds = mutableSetOf<String>()
        val updated = existing.mapNotNull { row ->
            val operationId = row.sourceOperationId
            if ((operationId != null && operationId in reversedSourceIds) || (operationId != null && operationId !in operationsById && operations.any { it.id == operationId && it.reversesEntryId != null })) {
                null
            } else {
            val operation = operationId?.let(operationsById::get)
            if (operation == null) row
            else {
                linkedIds += operation.id
                val materialChanged = row.eventDate != operation.eventDate ||
                    row.amount != operation.amount ||
                    row.description != operation.description
                val nextType = when (operation.direction) {
                    LedgerDirection.INCOME -> KudirRecordType.INCOME
                    LedgerDirection.EXPENSE -> KudirRecordType.EXPENSE
                }
                row.copy(
                    eventDate = operation.eventDate,
                    type = nextType,
                    amount = operation.amount,
                    description = operation.description,
                    expenseStatus = if (materialChanged && nextType == KudirRecordType.EXPENSE)
                        KudirExpenseStatus.NEEDS_REVIEW else row.expenseStatus
                ).also { it.validate() }
            }
            }
        }
        val additions = operationsById.values
            .filter { it.id !in linkedIds }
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
                ).also { it.validate() }
            }
        return updated + additions
    }
}
