package com.finar.app.domain

import java.time.LocalDate

/**
 * Verified unified tax payment (ЕНП) recipient template.
 * Requisites checked against FNS publications for 2026.
 */
data class EnpRecipientRequisites(
    val bankName: String = "ОКЦ № 7 ГУ Банка России по ЦФО//УФК по Тульской области, г. Тула",
    val bik: String = "017003983",
    val bankAccount: String = "40102810445370000059",
    val name: String = "Казначейство России (ФНС России)",
    val inn: String = "7727406020",
    val kpp: String = "770701001",
    val treasuryAccount: String = "03100643000000018500",
    val kbk: String = "18201061201010000510",
    val oktmo: String = "0",
    val payerStatus: String = "01",
    val payerKpp: String = "0",
    val paymentPurpose: String = "ЕНП",
    val sourceVersion: String = "ФНС, реквизиты ЕНП 2026; КПП получателя с 05.12.2025"
)

data class EnpPaymentOrder(
    val payerName: String,
    val payerInn: String,
    val amount: MoneyAmount,
    val paymentDate: LocalDate,
    val taxPeriodTitle: String,
    val payerBankName: String = "",
    val payerBik: String = "",
    val payerAccount: String = "",
    val payerCorrespondentAccount: String = "",
    val recipient: EnpRecipientRequisites = EnpRecipientRequisites()
) {
    init {
        require(payerName.isNotBlank()) { "Укажите ФИО плательщика в реквизитах ИП" }
        require(payerInn.matches(Regex("\\d{12}"))) { "Для ИП нужен ИНН из 12 цифр" }
        require(amount.kopecks > 0) { "Сумма платежа должна быть больше нуля" }
        require(taxPeriodTitle.isNotBlank())
        val payerBankFields = listOf(payerBankName, payerBik, payerAccount)
        require(payerBankFields.all { it.isBlank() } || (
            payerBankName.isNotBlank() && payerBik.matches(Regex("\\d{9}")) &&
                payerAccount.matches(Regex("\\d{20}")) &&
                (payerCorrespondentAccount.isBlank() || payerCorrespondentAccount.matches(Regex("\\d{20}")))
        )) { "Проверьте банк, БИК и расчётный счёт плательщика" }
        require(recipient.inn.matches(Regex("\\d{10}")))
        require(recipient.kpp.matches(Regex("\\d{9}")))
        require(recipient.bik.matches(Regex("\\d{9}")))
        require(recipient.bankAccount.matches(Regex("\\d{20}")))
        require(recipient.treasuryAccount.matches(Regex("\\d{20}")))
        require(recipient.kbk.matches(Regex("\\d{20}")))
    }
}
