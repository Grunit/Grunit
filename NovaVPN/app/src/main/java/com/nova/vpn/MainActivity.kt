package com.nova.vpn

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

private val Navy = Color(0xFF0D1726)
private val Panel = Color(0xFF13243A)
private val Cyan = Color(0xFF58D4FF)

class MainActivity : ComponentActivity() {
    private var config by mutableStateOf("")
    private var message by mutableStateOf("Импортируйте WireGuard .conf для подключения")
    private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        uri?.let { u ->
            runCatching { contentResolver.openInputStream(u)?.bufferedReader()?.use { it.readText() } ?: "" }
                .onSuccess { text ->
                    if (text.contains("[Interface]") && text.contains("[Peer]") && text.contains("PrivateKey") && text.contains("Endpoint")) {
                        config = text
                        getSharedPreferences("nova", MODE_PRIVATE).edit().putString("config", text).apply()
                        message = "Конфигурация загружена. Реальный туннель пока не активирован."
                    } else message = "Некорректный WireGuard файл"
                }.onFailure { message = "Не удалось прочитать файл" }
        }
    }
    private val permission = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) message = "Разрешение Android получено. Подключение требует WireGuard runtime."
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        config = getSharedPreferences("nova", MODE_PRIVATE).getString("config", "") ?: ""
        setContent {
            var server by remember { mutableStateOf("🇩🇪 Германия · тестовый узел") }
            var expanded by remember { mutableStateOf(false) }
            MaterialTheme(colorScheme = darkColorScheme(primary = Cyan, background = Navy, surface = Panel)) {
                Surface(Modifier.fillMaxSize(), color = Navy) {
                    Column(Modifier.fillMaxSize().padding(22.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Spacer(Modifier.height(28.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Shield, null, tint = Cyan, modifier = Modifier.size(34.dp))
                            Spacer(Modifier.width(10.dp))
                            Text("NOVA VPN", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                        }
                        Text("PRIVATE • SECURE • SIMPLE", color = Color(0xFF9EB4CA))
                        Spacer(Modifier.height(32.dp))
                        Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(28.dp)) {
                            Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("ТЕСТОВЫЙ РЕЖИМ", color = Color(0xFF48D6A1), fontWeight = FontWeight.Bold)
                                Spacer(Modifier.height(20.dp))
                                Box(Modifier.size(132.dp).background(Color(0xFF1C3855), CircleShape), contentAlignment = Alignment.Center) {
                                    Icon(Icons.Default.PowerSettingsNew, null, tint = Cyan, modifier = Modifier.size(72.dp))
                                }
                                Spacer(Modifier.height(18.dp))
                                Text("VPN-туннель не запущен", color = Color.White, fontWeight = FontWeight.SemiBold)
                                Spacer(Modifier.height(20.dp))
                                OutlinedButton(onClick = { picker.launch(arrayOf("text/*", "application/octet-stream")) }, modifier = Modifier.fillMaxWidth()) {
                                    Icon(Icons.Default.FolderOpen, null); Spacer(Modifier.width(8.dp)); Text("Импортировать WireGuard .conf")
                                }
                                Text(if (config.isBlank()) "Конфигурация не выбрана" else "Конфигурация сохранена", color = if (config.isBlank()) Color.LightGray else Color(0xFF48D6A1))
                                Spacer(Modifier.height(16.dp))
                                Box {
                                    OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) { Text(server); Spacer(Modifier.weight(1f)); Text("⌄") }
                                    DropdownMenu(expanded, { expanded = false }) {
                                        listOf("🇩🇪 Германия · тестовый узел", "🇳🇱 Нидерланды", "🇹🇷 Турция", "🇫🇮 Финляндия", "📱 Локальный телефон (эксперимент)").forEach {
                                            DropdownMenuItem(text = { Text(it) }, onClick = { server = it; expanded = false })
                                        }
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(18.dp))
                        Card(colors = CardDefaults.cardColors(containerColor = Panel)) {
                            Column(Modifier.padding(16.dp)) {
                                Text("Состояние", color = Cyan, fontWeight = FontWeight.Bold)
                                Text(message, color = Color.White)
                            }
                        }
                        Spacer(Modifier.weight(1f))
                        Text("Build 0.2.0 · сервер устройства требует отдельной настройки", color = Color(0xFF71869D))
                    }
                }
            }
        }
    }
}
