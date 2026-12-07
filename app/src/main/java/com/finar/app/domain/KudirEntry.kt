package com.finar.app.domain

import java.time.LocalDate
import java.time.format.DateTimeParseException

enum class KudirRecordType { INCOME, EXPENSE }
enum class KudirExpenseStatus { NEEDS_REVIEW, ELIGIBLE, INELIGIBLE }

/**
 * Auditable foundation for the simplified-taxation income/expense ledger.
 * Expense eligibility is explicit and is never inferred from an operation category.
 */
data class KudirEntry(
    val id: String,
    val eventDate: LocalDate,
    val type: KudirRecordType,
    val amount: MoneyAmount,
    val description: String,
    val sourceOperationId: String? = null,
    val supportingDocument: String? = null,
    val expenseStatus: KudirExpenseStatus = KudirExpenseStatus.NEEDS_REVIEW
) {
    fun validate() {
        require(id.isNotBlank()) { "Не указан идентификатор записи" }
        require(amount.kopecks > 0) { "Сумма записи КУДиР должна быть больше нуля" }
        require(description.isNotBlank()) { "Укажите содержание хозяйственной операции" }
        if (type == KudirRecordType.EXPENSE && expenseStatus == KudirExpenseStatus.ELIGIBLE) {
            require(!supportingDocument.isNullOrBlank()) {
                "Для признания расхода приложите подтверждающий документ"
            }
        }
    }

    companion object {
        fun parseDate(value: String): LocalDate = try {
            LocalDate.parse(value)
        } catch (_: DateTimeParseException) {
            throw IllegalArgumentException("Дата КУДиР должна быть в формате ГГГГ-ММ-ДД")
        }
    }
}
