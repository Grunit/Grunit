package com.finar.app.domain

import java.time.LocalDate

enum class InvoiceStatus { DRAFT, ISSUED, PAID, CANCELLED }

/**
 * Internal invoice register record. It is not a legally formatted invoice document.
 * PDF generation and statutory invoice fields are handled by a later document-template stage.
 */
data class SalesInvoice(
    val id: String,
    val number: String,
    val issueDate: LocalDate,
    val dueDate: LocalDate?,
    val recipientName: String,
    val recipientInn: String? = null,
    val description: String,
    val amount: MoneyAmount,
    val status: InvoiceStatus = InvoiceStatus.DRAFT,
    val paidDate: LocalDate? = null,
    val linkedOperationId: String? = null
) {
    fun validate() {
        require(id.isNotBlank()) { "Не указан идентификатор счёта" }
        require(number.isNotBlank()) { "Укажите номер счёта" }
        require(recipientName.isNotBlank()) { "Укажите получателя счёта" }
        require(description.isNotBlank()) { "Укажите назначение платежа" }
        require(amount.kopecks > 0) { "Сумма счёта должна быть больше нуля" }
        require(dueDate == null || !dueDate.isBefore(issueDate)) {
            "Срок оплаты не может быть раньше даты счёта"
        }
        if (!recipientInn.isNullOrBlank()) {
            require(recipientInn.matches(Regex("\\d{10}|\\d{12}"))) {
                "ИНН получателя должен содержать 10 или 12 цифр"
            }
        }
        if (status == InvoiceStatus.PAID) {
            require(paidDate != null) { "Для оплаченного счёта укажите дату оплаты" }
            require(!paidDate.isBefore(issueDate)) { "Дата оплаты не может быть раньше даты счёта" }
        } else {
            require(paidDate == null) { "Дата оплаты допустима только для оплаченного счёта" }
        }
        require(linkedOperationId.isNullOrBlank() || status == InvoiceStatus.PAID) {
            "Привязать операцию можно только к оплаченному счёту"
        }
    }

    fun issue(): SalesInvoice {
        require(status == InvoiceStatus.DRAFT) { "Выставить можно только черновик счёта" }
        return copy(status = InvoiceStatus.ISSUED).also { it.validate() }
    }

    fun markPaid(date: LocalDate, operationId: String? = null): SalesInvoice {
        require(status == InvoiceStatus.ISSUED) { "Оплатить можно только выставленный счёт" }
        return copy(status = InvoiceStatus.PAID, paidDate = date, linkedOperationId = operationId)
            .also { it.validate() }
    }

    fun cancel(): SalesInvoice {
        require(status != InvoiceStatus.PAID) { "Оплаченный счёт нельзя отменить без корректировки" }
        require(status != InvoiceStatus.CANCELLED) { "Счёт уже отменён" }
        return copy(status = InvoiceStatus.CANCELLED).also { it.validate() }
    }
}
