package com.finar.app.domain

import java.time.LocalDate

enum class WorkActStatus { DRAFT, SIGNED, CANCELLED }

/** Internal register record, not a legally approved printable form. */
data class WorkAct(
    val id: String,
    val number: String,
    val actDate: LocalDate,
    val customerName: String,
    val customerInn: String? = null,
    val description: String,
    val amount: MoneyAmount,
    val status: WorkActStatus = WorkActStatus.DRAFT,
    val linkedInvoiceId: String? = null,
    val customerAddress: String? = null,
    val sellerSnapshot: IpRequisites? = null,
    val lines: List<InvoiceLine> = emptyList()
) {
    fun validate() {
        require(id.isNotBlank()) { "Не указан идентификатор акта" }
        require(number.isNotBlank()) { "Укажите номер акта" }
        require(customerName.isNotBlank()) { "Укажите заказчика" }
        require(description.isNotBlank()) { "Укажите описание выполненных работ" }
        require(amount.kopecks > 0) { "Сумма акта должна быть больше нуля" }
        lines.forEach { it.validate() }
        if (lines.isNotEmpty()) {
            val linesTotal = lines.fold(0L) { total, line -> Math.addExact(total, line.total().kopecks) }
            require(linesTotal == amount.kopecks) { "Итог акта должен совпадать с суммой всех позиций" }
        }
        require(customerInn == null || customerInn.matches(Regex("""\d{10}|\d{12}"""))) {
            "ИНН должен содержать 10 или 12 цифр"
        }
    }

    fun sign(): WorkAct {
        require(status == WorkActStatus.DRAFT) { "Подписать можно только черновик" }
        return copy(status = WorkActStatus.SIGNED).also { it.validate() }
    }

    fun cancel(): WorkAct {
        require(status != WorkActStatus.CANCELLED) { "Акт уже отменён" }
        return copy(status = WorkActStatus.CANCELLED).also { it.validate() }
    }
}
