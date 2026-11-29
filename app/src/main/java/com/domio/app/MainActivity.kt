package com.finar.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

private val Ink = Color(0xFF172B4D)
private val Green = Color(0xFF168568)
private val Canvas = Color(0xFFF3F6FA)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary = Green, background = Canvas, surface = Color.White)) { FinarApp() } }
    }
}

@Composable
private fun FinarApp() {
    var tab by remember { mutableStateOf("Обзор") }
    var inn by remember { mutableStateOf("") }
    var counterparty by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var entries by remember { mutableStateOf(listOf("Оплата от клиента · +85 000 ₽", "Аренда помещения · −25 000 ₽", "Покупка материалов · −12 400 ₽")) }
    Scaffold(
        containerColor = Canvas,
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                listOf("Обзор", "Операции", "Контрагенты", "Документы", "Налоги").forEach {
                    NavigationBarItem(selected = tab == it, onClick = { tab = it }, icon = { Text(when(it) { "Обзор" -> "⌂"; "Операции" -> "₽"; "Контрагенты" -> "♙"; "Документы" -> "▤"; else -> "▦" }) }, label = { Text(it, maxLines = 1) })
                }
            }
        }
    ) { pad ->
        Column(Modifier.fillMaxSize().padding(pad)) {
            Column(Modifier.fillMaxWidth().background(Ink).padding(horizontal = 20.dp, vertical = 18.dp)) {
                Text("ФИНАР", color = Color.White, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Black)
                Text("Финансы и бухгалтерия ИП", color = Color(0xFFCAD7E8))
            }
            when(tab) {
                "Обзор" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { Text("Добро пожаловать", color = Ink, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold) }
                    item {
                        Card(colors = CardDefaults.cardColors(containerColor = Ink), shape = RoundedCornerShape(20.dp)) {
                            Column(Modifier.fillMaxWidth().padding(18.dp)) {
                                Text("ФИНАНСОВЫЙ РЕЗУЛЬТАТ", color = Color(0xFFB8C7D9))
                                Text("₽ 247 600", color = Color.White, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Bold)
                                Text("Демо-значение · замените реальными данными учёта", color = Color(0xFFB8C7D9), style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    item { Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Metric("Доходы", "₽ 320 000", Green, Modifier.weight(1f))
                        Metric("Расходы", "₽ 72 400", Color(0xFFB85A45), Modifier.weight(1f))
                    } }
                    item { SectionTitle("Ближайшие задачи") }
                    item { InfoCard("Налоговый календарь", "Проверьте сроки уплаты налогов и сдачи отчётности", "Открыть") { tab = "Налоги" } }
                    item { InfoCard("Новая операция", "Добавить поступление или расход", "Добавить") { tab = "Операции" } }
                    item { InfoCard("Контрагент по ИНН", "Найти организацию или ИП и заполнить реквизиты", "Заполнить") { tab = "Контрагенты" } }
                }
                "Операции" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { SectionTitle("Новая операция") }
                    item { OutlinedTextField(note, { note = it }, label = { Text("Назначение платежа") }, modifier = Modifier.fillMaxWidth()) }
                    item { OutlinedTextField(amount, { amount = it.filter { c -> c.isDigit() || c == '.' || c == ',' } }, label = { Text("Сумма, ₽") }, modifier = Modifier.fillMaxWidth()) }
                    item { Button(onClick = { if(note.isNotBlank() && amount.isNotBlank()) { entries = listOf("${note.trim()} · ${amount} ₽") + entries; note = ""; amount = "" } }, modifier = Modifier.fillMaxWidth()) { Text("Сохранить операцию") } }
                    item { SectionTitle("Последние операции") }
                    items(entries) { InfoCard(it, "Локальная демонстрационная запись", " ") {} }
                }
                "Контрагенты" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { SectionTitle("Поиск контрагента") }
                    item { OutlinedTextField(inn, { inn = it.filter(Char::isDigit).take(12) }, label = { Text("ИНН (10 или 12 цифр)") }, modifier = Modifier.fillMaxWidth()) }
                    item { Button(onClick = { counterparty = if(inn.length == 10 || inn.length == 12) "ИНН принят. Для автозаполнения подключите защищённый сервер DaData." else "Проверьте ИНН: требуется 10 или 12 цифр." }, modifier = Modifier.fillMaxWidth()) { Text("Найти и заполнить") } }
                    item { Text(counterparty, color = Ink) }
                    item { Text("Реквизиты контрагента", fontWeight = FontWeight.Bold, color = Ink) }
                    item { OutlinedTextField("", {}, label = { Text("Название организации / ФИО ИП") }, modifier = Modifier.fillMaxWidth()) }
                    item { OutlinedTextField("", {}, label = { Text("КПП") }, modifier = Modifier.fillMaxWidth()) }
                    item { OutlinedTextField("", {}, label = { Text("ОГРН / ОГРНИП") }, modifier = Modifier.fillMaxWidth()) }
                    item { OutlinedTextField("", {}, label = { Text("Юридический адрес") }, modifier = Modifier.fillMaxWidth()) }
                    item { Text("Важно: ключ DaData нельзя хранить в APK. Запросы должны идти через защищённый backend.", style = MaterialTheme.typography.bodySmall) }
                }
                "Документы" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { SectionTitle("Документы") }
                    listOf("Счёт на оплату", "Акт выполненных работ", "Накладная", "Договор", "Счёт-фактура", "Печать и экспорт в PDF").forEach { item { InfoCard(it, "Шаблон и реквизиты документа", "Открыть") {} } }
                    item { Text("Создание и печать документов будут подключены к данным организации.", style = MaterialTheme.typography.bodySmall) }
                }
                else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { SectionTitle("Налоги и отчётность") }
                    item { InfoCard("УСН «Доходы»", "Расчёт налога по ставке, заданной для региона", "Настроить") {} }
                    item { InfoCard("УСН «Доходы минус расходы»", "Учёт расходов и минимального налога", "Настроить") {} }
                    item { InfoCard("Уведомления", "Подготовка уведомлений и контроль сроков", "Открыть") {} }
                    item { InfoCard("Декларация", "Подготовка данных для декларации и печати", "Открыть") {} }
                    item { InfoCard("Календарь", "Сроки уплаты и сдачи отчётности", "Посмотреть") {} }
                    item { Text("Налоговые ставки и сроки необходимо сверять с ФНС и законодательством региона. Расчёты в этой сборке демонстрационные.", style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    }
}

@Composable private fun Metric(title: String, value: String, color: Color, modifier: Modifier) {
    Card(modifier, colors = CardDefaults.cardColors(containerColor = Color.White)) { Column(Modifier.padding(14.dp)) { Text(title, color = Color.Gray); Text(value, color = color, fontWeight = FontWeight.Bold) } }
}
@Composable private fun SectionTitle(value: String) { Text(value, color = Ink, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
@Composable private fun InfoCard(title: String, description: String, action: String, onClick: () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(16.dp)) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, color = Ink, fontWeight = FontWeight.Bold)
            Text(description, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
            if(action.isNotBlank()) TextButton(onClick = onClick) { Text(action) }
        }
    }
}
