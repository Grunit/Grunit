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
    /**
     * Confirms the actual shipment. The document total is recalculated from the
     * quantities actually shipped, so a partial shipment does not keep the
     * original invoice total by mistake.
     */
    fun confirmActualShipment(actualLines: List<InvoiceLine>): GoodsDeliveryNote {
        require(status == DeliveryNoteStatus.DRAFT) { "Подтвердить можно только черновик накладной" }
        require(actualLines.isNotEmpty()) { "Добавьте хотя бы одну фактически отгруженную позицию" }
        actualLines.forEach { it.validate() }
        if (lines.isNotEmpty()) {
            require(actualLines.size == lines.size) { "Число позиций отгрузки должно совпадать со счётом" }
            lines.zip(actualLines).forEach { (ordered, actual) ->
                require(actual.description == ordered.description && actual.unit == ordered.unit) {
                    "Нельзя менять наименование или единицу измерения позиции"
                }
                require(actual.unitPrice == ordered.unitPrice) {
                    "Цена фактической отгрузки должна совпадать с ценой в счёте"
                }
                require(actual.quantity <= ordered.quantity) {
                    "Фактическое количество не может превышать количество в счёте"
                }
            }
        }
        val actualTotal = actualLines.fold(0L) { sum, line ->
            Math.addExact(sum, line.total().kopecks)
        }
        require(actualTotal > 0L) { "Сумма отгрузки должна быть больше нуля" }
        return copy(
            lines = actualLines.toList(),
            amount = MoneyAmount.fromKopecks(actualTotal),
            status = DeliveryNoteStatus.DELIVERED
        ).also { it.validate() }
    }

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
