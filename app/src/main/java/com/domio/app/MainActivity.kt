package com.domio.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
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

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { DomioScreen(this) }
    }
}

@Composable
private fun DomioScreen(activity: ComponentActivity) {
    var selected by remember { mutableStateOf("Главная") }
    var product by remember { mutableStateOf("") }
    var shopping by remember { mutableStateOf(listOf<String>()) }
    val green = Color(0xFF174B37)
    Scaffold(bottomBar = {
        NavigationBar {
            listOf("Главная", "Покупки", "Камера", "Сравнение", "Запасы").forEach { tab ->
                NavigationBarItem(selected = selected == tab, onClick = { selected = tab },
                    icon = { Text(when(tab) { "Главная" -> "⌂"; "Покупки" -> "🛒"; "Камера" -> "📷"; "Сравнение" -> "₽"; else -> "▣" }) },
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
                            Button(onClick = { selected = "Камера" }, modifier = Modifier.fillMaxWidth()) { Text("📷 Открыть камеру") }
                        }
                    }
                }
                "Покупки" -> LazyColumn(contentPadding = PaddingValues(16.dp)) {
                    item { Text("Список покупок", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
                    items(shopping) { item -> ListItem(headlineContent = { Text(item) }) }
                    if (shopping.isEmpty()) item { Text("Ваш список пока пуст. Добавьте товары на вкладке «Главная».") }
                }
                "Камера" -> CameraPanel(activity)
                "Сравнение" -> Column(Modifier.padding(16.dp)) {
                    Text("Сравнение цен", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text("Автопоиск продуктов подготовлен. Для актуальных цен магазинов необходимо подключить поставщика цен.")
                    Card(Modifier.fillMaxWidth().padding(top = 12.dp)) {
                        Text("Не показываем фиктивные цены. Источник цен пока не подключён.", modifier = Modifier.padding(16.dp))
                    }
                }
                else -> Column(Modifier.padding(16.dp)) {
                    Text("Домашние запасы", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text("Добавление продуктов и распознавание камерой — через вкладку «Камера».")
                }
            }
        }
    }
}

@Composable
private fun CameraPanel(activity: ComponentActivity) {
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
        Text("Сканирование продукта", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text("Камера используется для фотографирования продуктов. Распознавание фото будет следующим шагом.")
        if (!hasPermission) {
            Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }, modifier = Modifier.fillMaxWidth()) {
                Text("Разрешить доступ к камере")
            }
        } else {
            AndroidView(
                factory = { ctx ->
                    PreviewView(ctx).apply {
                        scaleType = PreviewView.ScaleType.FILL_CENTER
                        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    }
                },
                modifier = Modifier.fillMaxWidth().weight(1f, fill = false).heightIn(min = 280.dp, max = 480.dp),
                update = { previewView ->
                    val providerFuture = ProcessCameraProvider.getInstance(context)
                    providerFuture.addListener({
                        try {
                            val provider = providerFuture.get()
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
                if (capture == null) {
                    status = "Камера ещё запускается. Попробуйте снова."
                } else {
                    val file = File(context.cacheDir, "domio-photo-${System.currentTimeMillis()}.jpg")
                    val options = ImageCapture.OutputFileOptions.Builder(file).build()
                    capture.takePicture(options, ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageSavedCallback {
                        override fun onImageSaved(output: ImageCapture.OutputFileResults) {
                            status = "Фото сделано. Файл сохранён временно; распознавание ещё не подключено."
                            Toast.makeText(context, "Фото сделано", Toast.LENGTH_SHORT).show()
                        }
                        override fun onError(exception: ImageCaptureException) {
                            status = "Ошибка съёмки: ${exception.message}"
                        }
                    })
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Сделать фото") }
        }
        Text(status, style = MaterialTheme.typography.bodyMedium)
    }
}
