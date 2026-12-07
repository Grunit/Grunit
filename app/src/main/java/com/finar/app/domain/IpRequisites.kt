package com.finar.app.domain

/** Sole proprietor details used to prepare draft business documents. */
data class IpRequisites(
    val fullName: String = "",
    val inn: String = "",
    val ogrnip: String = "",
    val legalAddress: String = "",
    val phone: String = "",
    val email: String = "",
    val bankName: String = "",
    val bik: String = "",
    val settlementAccount: String = "",
    val correspondentAccount: String = ""
) {
    fun validate() {
        require(fullName.isNotBlank()) { "Укажите ФИО индивидуального предпринимателя" }
        require(inn.matches(Regex("""[0-9]{12}"""))) { "ИНН ИП должен содержать 12 цифр" }
        require(ogrnip.isBlank() || ogrnip.matches(Regex("""[0-9]{15}"""))) { "ОГРНИП должен содержать 15 цифр" }
        require(phone.isBlank() || phone.length >= 7) { "Проверьте номер телефона" }
        require(email.isBlank() || Regex("""^[^\s@]+@[^\s@]+\.[^\s@]+$""").matches(email)) {
            "Проверьте адрес электронной почты"
        }
        require(bik.isBlank() || bik.matches(Regex("""[0-9]{9}"""))) { "БИК должен содержать 9 цифр" }
        require(settlementAccount.isBlank() || settlementAccount.matches(Regex("""[0-9]{20}"""))) {
            "Расчётный счёт должен содержать 20 цифр"
        }
        require(correspondentAccount.isBlank() || correspondentAccount.matches(Regex("""[0-9]{20}"""))) {
            "Корреспондентский счёт должен содержать 20 цифр"
        }
        val anyBankDetails = bankName.isNotBlank() || bik.isNotBlank() || settlementAccount.isNotBlank() || correspondentAccount.isNotBlank()
        if (anyBankDetails) {
            require(bankName.isNotBlank() && bik.isNotBlank() && settlementAccount.isNotBlank()) {
                "Для банковских реквизитов заполните банк, БИК и расчётный счёт"
            }
        }
    }
}
