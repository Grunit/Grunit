package com.finar.app.domain

/**
 * User-supplied tax registration details. Rates are deliberately not stored here:
 * they belong to effective-dated, source-backed tax rules.
 */
enum class UsnObject { INCOME, INCOME_MINUS_EXPENSES }

data class TaxProfile(
    val usnObject: UsnObject = UsnObject.INCOME,
    val region: String = "Тюменская область",
    val municipality: String = "",
    val primaryOkved: String = "",
    val registrationDate: String = "",
    val employeesCount: Int = 0,
    val taxYear: Int = 2026
) {
    /** Call only when the user saves; partially typed form values remain representable. */
    fun validate() {
        require(region.isNotBlank()) { "Укажите регион регистрации ИП" }
        require(employeesCount >= 0) { "Количество работников не может быть отрицательным" }
        require(taxYear in 2020..2100) { "Проверьте налоговый год" }
        require(primaryOkved.isEmpty() || primaryOkved.matches(Regex("""\d{2}(\.\d{1,2}){0,2}"""))) {
            "Проверьте формат ОКВЭД"
        }
    }
}
