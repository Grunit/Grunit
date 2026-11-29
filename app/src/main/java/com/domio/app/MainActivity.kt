package com.domio.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.net.Uri
import android.content.Intent
import android.speech.RecognizerIntent
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import java.io.File
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xFF174B37), onPrimary = Color.White, secondary = Color(0xFF6B9D80), background = Color(0xFFF4F7F3), surface = Color.White, onSurface = Color(0xFF18382A))) { DomioScreen(this) } }
    }
}

@Composable
private fun DomioScreen(activity: ComponentActivity) {
    var selected by remember { mutableStateOf("Главная") }
    var product by remember { mutableStateOf("") }
    var shopping by remember { mutableStateOf(listOf<String>()) }
    var budgetText by remember { mutableStateOf("5000") }
    var household by remember { mutableStateOf("2") }
    var days by remember { mutableStateOf(7) }
    var dailyKcalTarget by remember { mutableStateOf("2000") }
    var plannedKcalTotal by remember { mutableIntStateOf(0) }
    var plannerMessage by remember { mutableStateOf("Настройте бюджет и период — DOMIO подготовит список.") }
    var foodName by remember { mutableStateOf("") }
    var kcalPer100 by remember { mutableStateOf("") }
    var grams by remember { mutableStateOf("100") }
    var calorieEntries by remember { mutableStateOf(listOf<String>()) }
    var calorieTotal by remember { mutableIntStateOf(0) }
    var agentMessage by remember { mutableStateOf("DOMIO готов слушать команды.") }
    var priceEntries by remember { mutableStateOf(listOf<String>()) }
    val voiceLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val spoken = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
        if (spoken.isNotBlank()) {
            val command = spoken.lowercase().trim()
            when {
                command.contains("добав") && (command.contains("покуп") || command.contains("спис")) -> {
                    val itemText = command.substringAfter("добав").replace("в покупки", "").replace("в список", "").trim()
                    shopping = shopping + itemText.split(Regex(",| и |\\s+и\\s+")).map { it.trim() }.filter { it.isNotBlank() }
                    agentMessage = "Добавил в покупки: $itemText"
                }
                command.contains("покуп") && (command.contains("открой") || command.contains("покажи")) -> { selected = "Покупки"; agentMessage = "Открываю покупки." }
                command.contains("камер") || command.contains("скан") -> { selected = "Камера"; agentMessage = "Открываю камеру." }
                command.contains("холод") || command.contains("запас") -> { selected = "Запасы"; agentMessage = "Открываю домашние запасы." }
                command.contains("калор") || command.contains("съел") || command.contains("питан") -> { agentMessage = "Сегодня записано $calorieTotal ккал. Ввод еды доступен на главной."; selected = "Главная" }
                command.contains("очист") && command.contains("спис") -> { shopping = emptyList(); agentMessage = "Список покупок очищен." }
                command.contains("глав") || command.contains("домой") -> { selected = "Главная"; agentMessage = "Открываю главную." }
                else -> agentMessage = "Понял: «$spoken». Пока могу управлять покупками, камерой, запасами и показывать калории."
            }
        }
    }
    fun startVoice() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Скажите команду для DOMIO")
        }
        try { voiceLauncher.launch(intent) } catch (_: Exception) { agentMessage = "На устройстве не найден сервис распознавания речи." }
    }
    val green = Color(0xFF174B37)
    Scaffold(containerColor = Color(0xFFF4F7F3), floatingActionButton = { FloatingActionButton(onClick = { startVoice() }, containerColor = Color(0xFF174B37), contentColor = Color.White, elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 6.dp, pressedElevation = 10.dp)) { Text("🎙") } }, bottomBar = {
        NavigationBar(containerColor = Color.White, contentColor = Color(0xFF174B37), tonalElevation = 3.dp, windowInsets = WindowInsets(0)) {
            listOf("Главная", "Покупки", "Камера", "Сравнение", "Запасы").forEach { tab ->
                NavigationBarItem(selected = selected == tab, onClick = { selected = tab },
                    icon = { Text(when(tab) { "Главная" -> "⌂"; "Покупки" -> "🛒"; "Камера" -> "📷"; "Сравнение" -> "₽"; else -> "▣" }) },
                    label = { Text(tab, maxLines = 1, style = MaterialTheme.typography.labelSmall, fontWeight = if (selected == tab) FontWeight.Bold else FontWeight.Medium) }, colors = NavigationBarItemDefaults.colors(selectedIconColor = Color(0xFF174B37), selectedTextColor = Color(0xFF174B37), indicatorColor = Color(0xFFDCECE2), unselectedIconColor = Color(0xFF7C8C82), unselectedTextColor = Color(0xFF7C8C82)))
            }
        }
    }) { padding ->
        Column(Modifier.fillMaxSize().background(Color(0xFFF4F7F3)).padding(padding)) {
            Column(Modifier.fillMaxWidth().background(Color(0xFF123D2C)).padding(horizontal = 20.dp, vertical = 18.dp)) {
                Text("DOMIO", color = Color.White, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Black)
                Text("Домашние покупки без хаоса", color = Color(0xFFD6E8DC), style = MaterialTheme.typography.bodyMedium)
            }
            when(selected) {
                "Главная" -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Color(0xFFE3F2E8))) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("DOMIO AI · Голосовой помощник", color = green, fontWeight = FontWeight.Bold)
                                Text(agentMessage, color = green)
                                OutlinedButton(onClick = { startVoice() }, modifier = Modifier.fillMaxWidth()) { Text("🎙 Сказать команду") }
                            }
                        }
                    }
                    item {
                        Text("Привет! 👋", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color(0xFF123D2C))
                        Text("Спланируем покупки на эту неделю?", color = Color(0xFF66746B))
                        Text("Список покупок на основе бюджета, состава семьи и срока.")
                    }
                    item {
                        Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Color(0xFFE3F2E8))) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("ПИТАНИЕ СЕГОДНЯ", fontWeight = FontWeight.Bold, color = green)
                                Text("${calorieTotal} ккал", style = MaterialTheme.typography.headlineMedium, color = green, fontWeight = FontWeight.Bold)
                                Text("Добавьте съеденный продукт — калории будут учитываться в общей статистике DOMIO.")
                                OutlinedTextField(foodName, { foodName = it }, label = { Text("Что съели?") }, modifier = Modifier.fillMaxWidth())
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(kcalPer100, { kcalPer100 = it.filter { ch -> ch.isDigit() } }, label = { Text("Ккал / 100 г") }, modifier = Modifier.weight(1f))
                                    OutlinedTextField(grams, { grams = it.filter { ch -> ch.isDigit() } }, label = { Text("Граммы") }, modifier = Modifier.weight(1f))
                                }
                                Button(onClick = {
                                    val kcal = kcalPer100.toIntOrNull(); val weight = grams.toIntOrNull()
                                    if (foodName.isNotBlank() && kcal != null && weight != null && kcal >= 0 && weight > 0) {
                                        val portion = kcal * weight / 100
                                        calorieEntries = calorieEntries + "${foodName.trim()} — ${weight} г · ${portion} ккал"
                                        calorieTotal += portion
                                        foodName = ""; kcalPer100 = ""; grams = "100"
                                    } else Toast.makeText(activity, "Введите продукт, калории и вес", Toast.LENGTH_SHORT).show()
                                }, modifier = Modifier.fillMaxWidth()) { Text("Добавить в питание") }
                                if (calorieEntries.isNotEmpty()) Text("Записей сегодня: ${calorieEntries.size}")
                            }
                        }
                    }
                    item {
                        Card(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.extraLarge, colors = CardDefaults.cardColors(containerColor = Color.White), elevation = CardDefaults.cardElevation(2.dp)) {
                            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text("БЮДЖЕТ НА ПОКУПКИ", fontWeight = FontWeight.Bold, color = Color(0xFF123D2C), style = MaterialTheme.typography.titleMedium)
                                OutlinedTextField(budgetText, { budgetText = it.filter { ch -> ch.isDigit() } }, label = { Text("Бюджет, ₽") }, modifier = Modifier.fillMaxWidth())
                                Text("Количество человек")
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf("1","2","3","4","5","6").forEach { n ->
                                        FilterChip(selected = household == n, onClick = { household = n }, label = { Text(n) })
                                    }
                                }
                                Text("Период планирования")
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf(1,3,7,14).forEach { d ->
                                        FilterChip(selected = days == d, onClick = { days = d }, label = { Text("$d дн.") })
                                    }
                                }
                                OutlinedTextField(
                                    value = dailyKcalTarget,
                                    onValueChange = { dailyKcalTarget = it.filter { ch -> ch.isDigit() }.take(5) },
                                    label = { Text("Цель калорий на человека в день, ккал") },
                                    supportingText = { Text("Например, 2000 ккал. Настройте под свой рацион.") },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFF0F5F0))) {
                                    Column(Modifier.padding(12.dp)) {
                                        Text("Потребность семьи за период", color = green, fontWeight = FontWeight.SemiBold)
                                        val peoplePreview = household.toIntOrNull() ?: 2
                                        val kcalPreview = dailyKcalTarget.toIntOrNull() ?: 2000
                                        Text("\${peoplePreview * days * kcalPreview} ккал", style = MaterialTheme.typography.titleLarge, color = green, fontWeight = FontWeight.Bold)
                                        Text("$peoplePreview чел. × $days дн. × $kcalPreview ккал", style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                                Button(onClick = {
                                    val people = household.toIntOrNull() ?: 2
                                    val budget = budgetText.toIntOrNull() ?: 0
                                    val dailyKcal = (dailyKcalTarget.toIntOrNull() ?: 2000).coerceIn(500, 6000)
                                    plannedKcalTotal = people * days * dailyKcal
                                    val generatedList = createSmartList(people, days, budget)
                                    shopping = (shopping + generatedList).distinct()
                                    plannerMessage = "Подготовлено \${generatedList.size} товаров. Плановая потребность семьи: \${plannedKcalTotal} ккал за \${days} дн. (\${dailyKcal} ккал на человека в день)."
                                    selected = "Покупки"
                                }, modifier = Modifier.fillMaxWidth()) { Text("✨  Составить план с учётом калорий") }
                                Text(plannerMessage, style = MaterialTheme.typography.bodySmall, color = green)
                            }
                        }
                    }
                    item {
                        Card(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Быстро добавить", fontWeight = FontWeight.Bold, color = Color(0xFF123D2C), style = MaterialTheme.typography.titleMedium)
                                OutlinedTextField(product, { product = it }, label = { Text("Название продукта") }, modifier = Modifier.fillMaxWidth())
                                Button(onClick = { if (product.isNotBlank()) { shopping = shopping + product.trim(); product = "" } }, modifier = Modifier.fillMaxWidth()) { Text("Добавить в список") }
                                OutlinedButton(onClick = { selected = "Камера" }, modifier = Modifier.fillMaxWidth()) { Text("📷 Открыть камеру") }
                            }
                        }
                    }
                    item {
                        Card(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp)) {
                                Text("Умные функции", fontWeight = FontWeight.Bold)
                                Text("• Планирование по бюджету и количеству человек")
                                Text("• Настройка периода: 1, 3, 7 или 14 дней")
                                Text("• Список основных продуктов с примерными количествами")
                                Text("• В дальнейшем — учёт холодильника, меню и акций")
                            }
                        }
                    }
                }
                "Покупки" -> LazyColumn(contentPadding = PaddingValues(16.dp)) {
                    item { Text("Список покупок (${shopping.size})", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
                    item { Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Color(0xFFE3F2E8))) { Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Питание сегодня", color = green); Text("\${calorieTotal} ккал", color = green, fontWeight = FontWeight.Bold) }
                        if (plannedKcalTotal > 0) Text("Плановая потребность семьи за период: \${plannedKcalTotal} ккал", color = green, style = MaterialTheme.typography.bodySmall)
                    } } }
                    items(shopping) { item -> ListItem(headlineContent = { Text(item) }) }
                    if (shopping.isEmpty()) item { Text("Список пуст. Создайте план на главном экране.") }
                    if (shopping.isNotEmpty()) item {
                        OutlinedButton(onClick = { shopping = emptyList() }, modifier = Modifier.fillMaxWidth()) { Text("Очистить список") }
                    }
                }
                "Камера" -> CameraPanel(activity, onPricesDetected = { detected -> priceEntries = (priceEntries + detected).distinct() })
                "Сравнение" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { Text("Цены и история", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = green) }
                    item { Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Color(0xFFE3F2E8))) { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("АВТОЗАПОЛНЕНИЕ ИЗ ЧЕКОВ", color = green, fontWeight = FontWeight.Bold)
                        Text("Сфотографируйте чек во вкладке «Камера». DOMIO распознает названия и суммы и добавит их в историю цен.")
                        Button(onClick = { selected = "Камера" }, modifier = Modifier.fillMaxWidth()) { Text("Сканировать чек") }
                    } } }
                    item { Text("Распознанные цены (" + priceEntries.size + ")", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
                    if (priceEntries.isEmpty()) item { Text("Пока нет цен. Добавьте первый чек — история начнёт формироваться автоматически.") }
                    items(priceEntries) { entry -> Card(Modifier.fillMaxWidth()) { Text(entry, Modifier.padding(14.dp), fontWeight = FontWeight.Medium) } }
                    item { Text("Цены в магазинах в реальном времени появятся после подключения каталога/поставщика конкретных торговых сетей. DOMIO не подставляет вымышленные цены.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF66746B)) }
                }
                else -> Column(Modifier.padding(16.dp)) {
                    Text("Домашние запасы", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text("Добавление продуктов и распознавание камерой — через вкладку «Камера».")
                }
            }
        }
    }
}

private fun createSmartList(people: Int, days: Int, budget: Int): List<String> {
    val scale = (people * days / 7.0).coerceAtLeast(0.15)
    val full = listOf(
        "Молоко — ${(1 * scale).toInt().coerceAtLeast(1)} л",
        "Яйца — ${(10 * scale).toInt().coerceAtLeast(4)} шт",
        "Хлеб — ${(2 * scale).toInt().coerceAtLeast(1)} шт",
        "Крупа или рис — ${(1 * scale).toInt().coerceAtLeast(1)} уп.",
        "Макароны — ${(2 * scale).toInt().coerceAtLeast(1)} уп.",
        "Курица или мясо — ${(1.5 * scale).toInt().coerceAtLeast(1)} кг",
        "Овощи — ${(2 * scale).toInt().coerceAtLeast(1)} кг",
        "Фрукты — ${(1.5 * scale).toInt().coerceAtLeast(1)} кг",
        "Творог или йогурт — ${(4 * scale).toInt().coerceAtLeast(1)} шт",
        "Сыр — ${(0.3 * scale).toInt().coerceAtLeast(1)} уп.",
        "Растительное масло — 1 шт",
        "Чай или кофе — проверить остатки",
        "Замороженные овощи — 1 уп.",
        "Бытовые мелочи — по необходимости"
    )
    return if (budget in 1..1499) full.filterNot { it.startsWith("Сыр") || it.startsWith("Чай") || it.startsWith("Заморож") } else full
}

@Composable
private fun CameraPanel(activity: ComponentActivity, onPricesDetected: (List<String>) -> Unit) {
    val context = LocalContext.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    var captureUseCase by remember { mutableStateOf<ImageCapture?>(null) }
    var status by remember { mutableStateOf("Наведите камеру на продукт и нажмите кнопку съёмки.") }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasPermission = granted
        if (!granted) status = "Доступ к камере не предоставлен. Разрешите его в настройках приложения."
    }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Сканирование товаров и чеков", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text("Наведите камеру на чек. DOMIO распознает строки с суммами и сохранит цены в историю.")
        if (!hasPermission) {
            Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }, modifier = Modifier.fillMaxWidth()) { Text("Разрешить доступ к камере") }
        } else {
            AndroidView(
                factory = { ctx -> PreviewView(ctx).apply {
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                }},
                modifier = Modifier.fillMaxWidth().heightIn(min = 280.dp, max = 480.dp),
                update = { previewView ->
                    val future = ProcessCameraProvider.getInstance(context)
                    future.addListener({
                        try {
                            val provider = future.get()
                            val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
                            val imageCapture = ImageCapture.Builder().build()
                            captureUseCase = imageCapture
                            provider.unbindAll()
                            provider.bindToLifecycle(activity, CameraSelector.DEFAULT_BACK_CAMERA, preview, imageCapture)
                            status = "Камера подключена. Наведите на продукт."
                        } catch (e: Exception) {
                            status = "Не удалось подключить камеру: ${e.localizedMessage ?: "ошибка устройства"}"
                        }
                    }, ContextCompat.getMainExecutor(context))
                }
            )
            Button(onClick = {
                val capture = captureUseCase
                if (capture == null) status = "Камера ещё запускается. Попробуйте снова."
                else {
                    val photo = File(context.cacheDir, "domio-photo-${System.currentTimeMillis()}.jpg")
                    capture.takePicture(ImageCapture.OutputFileOptions.Builder(photo).build(), ContextCompat.getMainExecutor(context),
                        object : ImageCapture.OnImageSavedCallback {
                            override fun onImageSaved(output: ImageCapture.OutputFileResults) {
                                status = "Распознаю чек…"
                                try {
                                    val image = InputImage.fromFilePath(context, Uri.fromFile(photo))
                                    TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(image)
                                        .addOnSuccessListener { result ->
                                            val detected = result.textBlocks.flatMap { it.lines }.mapNotNull { line ->
                                                val value = line.text.trim()
                                                val match = Regex("^(.{2,}?)\\s+(\\d{1,6}[.,]\\d{2})\\s*(?:₽|р\\.?)?$", RegexOption.IGNORE_CASE).find(value)
                                                if (match != null) match.groupValues[1].trim() + " — " + match.groupValues[2].replace(',', '.') + " ₽" else null
                                            }.distinct()
                                            if (detected.isNotEmpty()) {
                                                onPricesDetected(detected)
                                                status = "Распознано цен: " + detected.size + ". Откройте вкладку «Сравнение»."
                                            } else {
                                                status = "Текст чека прочитан, но строки с ценами не распознаны. Снимите чек ровно и при хорошем освещении."
                                            }
                                        }
                                        .addOnFailureListener { error -> status = "Не удалось распознать чек: " + (error.localizedMessage ?: "ошибка OCR") }
                                } catch (error: Exception) {
                                    status = "Не удалось открыть фото: " + (error.localizedMessage ?: "ошибка")
                                }
                                Toast.makeText(context, "Фото чека обрабатывается", Toast.LENGTH_SHORT).show()
                            }
                            override fun onError(exception: ImageCaptureException) { status = "Ошибка съёмки: ${exception.message}" }
                        })
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Сделать фото") }
        }
        Text(status, style = MaterialTheme.typography.bodyMedium)
    }
}
