package com.domio.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { DomioScreen() }
    }
}

@Composable
private fun DomioScreen() {
    var selected by remember { mutableStateOf("Главная") }
    var product by remember { mutableStateOf("") }
    var shopping by remember { mutableStateOf(listOf<String>()) }
    val green = Color(0xFF174B37)
    Scaffold(bottomBar = {
        NavigationBar {
            listOf("Главная", "Покупки", "Сравнение", "Запасы").forEach { tab ->
                NavigationBarItem(selected = selected == tab, onClick = { selected = tab },
                    icon = { Text(when(tab) { "Главная" -> "⌂"; "Покупки" -> "🛒"; "Сравнение" -> "₽"; else -> "▣" }) },
                    label = { Text(tab) })
            }
        }
    }) { padding ->
        Column(Modifier.fillMaxSize().background(Color(0xFFF5F7F5)).padding(padding)) {
            Column(Modifier.fillMaxWidth().background(green).padding(22.dp)) {
                Text("DOMIO", color = Color.White, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Black)
                Text("Умные покупки. Экономия каждый день.", color = Color.White)
            }
            when(selected) {
                "Главная" -> Column(Modifier.padding(16.dp)) {
                    Text("Добро пожаловать в DOMIO!", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text("Планируйте покупки, храните запасы и сравнивайте цены.", modifier = Modifier.padding(top = 8.dp))
                    Card(Modifier.fillMaxWidth().padding(top = 14.dp)) {
                        Column(Modifier.padding(16.dp)) {
                            Text("Быстрый список покупок", fontWeight = FontWeight.Bold)
                            OutlinedTextField(product, { product = it }, label = { Text("Добавить продукт") }, modifier = Modifier.fillMaxWidth())
                            Button(onClick = { if (product.isNotBlank()) { shopping = shopping + product.trim(); product = "" } }, modifier = Modifier.fillMaxWidth()) { Text("Добавить") }
                        }
                    }
                }
                "Покупки" -> LazyColumn(contentPadding = PaddingValues(16.dp)) {
                    item { Text("Список покупок", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
                    items(shopping) { item -> ListItem(headlineContent = { Text(item) }) }
                    if (shopping.isEmpty()) item { Text("Ваш список пока пуст. Добавьте товары на вкладке «Главная».") }
                }
                "Сравнение" -> Column(Modifier.padding(16.dp)) {
                    Text("Сравнение цен", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text("Автопоиск продуктов подготовлен. Для актуальных цен магазинов необходимо подключить поставщика цен.")
                    Card(Modifier.fillMaxWidth().padding(top = 12.dp)) {
                        Text("Не показываем фиктивные цены. Источник цен пока не подключён.", modifier = Modifier.padding(16.dp))
                    }
                }
                else -> Column(Modifier.padding(16.dp)) {
                    Text("Домашние запасы", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text("Добавление продуктов и распознавание камерой — в следующих обновлениях.")
                }
            }
        }
    }
}
