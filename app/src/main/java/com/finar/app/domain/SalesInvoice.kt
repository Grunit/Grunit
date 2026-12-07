package com.finar.app.domain

import java.time.LocalDate
import java.math.BigDecimal
import java.math.RoundingMode

enum class InvoiceStatus { DRAFT, ISSUED, PAID, CANCELLED }
enum class InvoiceItemType { SERVICE, GOODS }

/** A quantity-based invoice line. Money is kept in kopecks; fractional quantities are supported. */
data class InvoiceLine(
    val description: String,
    val quantity: BigDecimal,
    val unit: String,
    val unitPrice: MoneyAmount
) {
    fun validate() {
        require(description.isNotBlank()) { "Укажите наименование позиции" }
        require(quantity > BigDecimal.ZERO) { "Количество должно быть больше нуля" }
        require(quantity.scale() <= 3) { "Количество допускает не более 3 знаков после запятой" }
        require(unit.isNotBlank()) { "Укажите единицу измерения" }
        require(unitPrice.kopecks > 0) { "Цена за единицу должна быть больше нуля" }
    }

    fun total(): MoneyAmount {
        validate()
        val kopecks = quantity.multiply(BigDecimal.valueOf(unitPrice.kopecks))
            .setScale(0, RoundingMode.HALF_UP).longValueExact()
        return MoneyAmount.fromKopecks(kopecks)
    }
}

/** Internal sales-invoice register record; not a legally formatted invoice document. */
data class SalesInvoice(
    val id: String,
    val number: String,
    val issueDate: LocalDate,
    val dueDate: LocalDate? = null,
    val recipientName: String,
    val recipientInn: String? = null,
    val description: String,
    val amount: MoneyAmount,
    val status: InvoiceStatus = InvoiceStatus.DRAFT,
    val paidDate: LocalDate? = null,
    val linkedOperationId: String? = null,
    val itemType: InvoiceItemType = InvoiceItemType.SERVICE,
    val lines: List<InvoiceLine> = emptyList()
) {
    fun validate() {
        require(id.isNotBlank()) { "Не указан идентификатор счёта" }
        require(number.isNotBlank()) { "Укажите номер счёта" }
        require(recipientName.isNotBlank()) { "Укажите получателя счёта" }
        require(description.isNotBlank()) { "Укажите назначение счёта" }
        require(amount.kopecks > 0) { "Сумма счёта должна быть больше нуля" }
        lines.forEach { it.validate() }
        if (lines.isNotEmpty()) {
            val linesTotal = lines.fold(0L) { total, line -> Math.addExact(total, line.total().kopecks) }
            require(linesTotal == amount.kopecks) { "Итог счёта должен совпадать с суммой всех позиций" }
        }
        require(dueDate == null || !dueDate.isBefore(issueDate)) { "Срок оплаты не может быть раньше даты счёта" }
        require(recipientInn == null || recipientInn.matches(Regex("""\d{10}|\d{12}"""))) {
            "ИНН должен содержать 10 или 12 цифр"
        }
        if (status == InvoiceStatus.PAID) {
            require(paidDate != null && !paidDate.isBefore(issueDate)) { "Для оплаченного счёта укажите корректную дату оплаты" }
        } else {
            require(paidDate == null) { "Дата оплаты допустима только для оплаченного счёта" }
            require(linkedOperationId == null) { "Связь с операцией допустима только для оплаченного счёта" }
        }
    }

    fun issue(): SalesInvoice {
        require(status == InvoiceStatus.DRAFT) { "Выставить можно только черновик" }
        return copy(status = InvoiceStatus.ISSUED).also { it.validate() }
    }

    fun markPaid(date: LocalDate, operationId: String? = null): SalesInvoice {
        require(status == InvoiceStatus.ISSUED) { "Оплатить можно только выставленный счёт" }
        return copy(status = InvoiceStatus.PAID, paidDate = date, linkedOperationId = operationId).also { it.validate() }
    }

    fun cancel(): SalesInvoice {
        require(status == InvoiceStatus.DRAFT || status == InvoiceStatus.ISSUED) {
            "Оплаченный или отменённый счёт нельзя отменить"
        }
        return copy(status = InvoiceStatus.CANCELLED).also { it.validate() }
    }
}
