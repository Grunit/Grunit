package com.finar.app.domain

import java.time.LocalDate
import java.math.BigDecimal

enum class DeliveryNoteStatus { DRAFT, DELIVERED, CANCELLED }

/** Internal goods delivery-note register linked to its source invoice. */
data class GoodsDeliveryNote(
    val id: String,
    val number: String,
    val documentDate: LocalDate,
    val customerName: String,
    val customerInn: String? = null,
    val description: String,
    val amount: MoneyAmount,
    val status: DeliveryNoteStatus = DeliveryNoteStatus.DRAFT,
    val linkedInvoiceId: String,
    val customerAddress: String? = null,
    val sellerSnapshot: IpRequisites? = null,
    val lines: List<InvoiceLine> = emptyList()
) {
    fun validate() {
        require(id.isNotBlank()) { "Не указан идентификатор накладной" }
        require(number.isNotBlank()) { "Укажите номер накладной" }
        require(customerName.isNotBlank()) { "Укажите получателя" }
        require(description.isNotBlank()) { "Укажите наименование товара" }
        require(amount.kopecks > 0) { "Сумма накладной должна быть больше нуля" }
        lines.forEach { it.validate() }
        if (lines.isNotEmpty()) {
            val total = lines.fold(0L) { sum, line -> Math.addExact(sum, line.total().kopecks) }
            require(total == amount.kopecks) { "Итог накладной должен совпадать с суммой позиций" }
        }
        require(linkedInvoiceId.isNotBlank()) { "Накладная должна быть связана со счётом" }
        require(customerInn == null || customerInn.matches(Regex("""\d{10}|\d{12}"""))) {
            "ИНН должен содержать 10 или 12 цифр"
        }
    }
}
