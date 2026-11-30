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
    private var message by mutableStateOf("Offline test mode — no server required")
    private var running by mutableStateOf(false)
    private val permission = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) startLocalTunnel()
        else message = "VPN permission was declined"
    }
    private fun toggleTunnel() {
        if (running) {
            startService(Intent(this, NovaVpnService::class.java).setAction(NovaVpnService.ACTION_STOP))
            running = false
            message = "Local test tunnel stopped"
            return
        }
        val intent = VpnService.prepare(this)
        if (intent == null) startLocalTunnel() else permission.launch(intent)
    }
    private fun startLocalTunnel() {
        startService(Intent(this, NovaVpnService::class.java).setAction(NovaVpnService.ACTION_START))
        running = true
        message = "Local test interface active. No internet exit server."
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            var server by remember { mutableStateOf("📱 This device · Offline test") }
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
                                Text(if (running) "LOCAL TEST ACTIVE" else "OFFLINE TEST MODE", color = if (running) Color(0xFF48D6A1) else Cyan, fontWeight = FontWeight.Bold)
                                Spacer(Modifier.height(20.dp))
                                Box(Modifier.size(132.dp).background(Color(0xFF1C3855), CircleShape), contentAlignment = Alignment.Center) {
                                    Icon(if (running) Icons.Default.Shield else Icons.Default.PowerSettingsNew, null, tint = Cyan, modifier = Modifier.size(72.dp))
                                }
                                Spacer(Modifier.height(18.dp))
                                Text(if (running) "Test tunnel enabled" else "No remote VPN server", color = Color.White, fontWeight = FontWeight.SemiBold)
                                Spacer(Modifier.height(18.dp))
                                Button(onClick = { toggleTunnel() }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = if (running) Color(0xFFB94A58) else Color(0xFF1E8BD0))) {
                                    Text(if (running) "STOP TEST TUNNEL" else "START LOCAL TEST")
                                }
                                Spacer(Modifier.height(10.dp))
                                Text("Local test only: private subnet routing. This does not hide your public IP or tunnel internet traffic.", color = Color(0xFFB9C7D6, style = androidx.compose.ui.text.TextStyle()), style = MaterialTheme.typography.bodySmall)
                                Spacer(Modifier.height(16.dp))
                                Box {
                                    OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) { Text(server); Spacer(Modifier.weight(1f)); Text("⌄") }
                                    DropdownMenu(expanded, { expanded = false }) {
                                        listOf("📱 This device · Offline test", "🇩🇪 Germany · future server", "🇳🇱 Netherlands · future server", "🇹🇷 Turkey · future server").forEach {
                                            DropdownMenuItem(text = { Text(it) }, onClick = { server = it; expanded = false })
                                        }
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(18.dp))
                        Card(colors = CardDefaults.cardColors(containerColor = Panel)) {
                            Column(Modifier.padding(16.dp)) {
                                Text("Status", color = Cyan, fontWeight = FontWeight.Bold)
                                Text(message, color = Color.White)
                            }
                        }
                        Spacer(Modifier.weight(1f))
                        Text("NOVA VPN · Offline build 0.2.1", color = Color(0xFF71869D))
                    }
                }
            }
        }
    }
}
