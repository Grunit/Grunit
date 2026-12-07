package com.finar.app

import android.content.Context
import android.content.Intent
import android.content.ClipData
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PageRange
import android.print.PrintManager
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import android.content.SharedPreferences
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import androidx.core.content.FileProvider
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Settings
import androidx.compose.runtime.*
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.finar.app.domain.LedgerDirection
import com.finar.app.domain.LedgerEntry
import com.finar.app.domain.LedgerStatus
import com.finar.app.domain.LedgerSource
import com.finar.app.domain.BankCsvImporter
import com.finar.app.domain.BankCsvImportResult
import com.finar.app.domain.MoneyAmount
import com.finar.app.domain.TaxProfile
import com.finar.app.domain.RussianTaxRegions
import com.finar.app.domain.UsnObject
import com.finar.app.domain.KudirBook
import com.finar.app.domain.KudirEntry
import com.finar.app.domain.KudirRecordType
import com.finar.app.domain.KudirExpenseStatus
import com.finar.app.domain.KudirCsvExporter
import com.finar.app.domain.SalesInvoice
import com.finar.app.domain.InvoiceLine
import com.finar.app.domain.InvoiceStatus
import com.finar.app.domain.WorkAct
import com.finar.app.domain.WorkActStatus
import com.finar.app.domain.InvoiceItemType
import com.finar.app.domain.GoodsDeliveryNote
import com.finar.app.domain.DeliveryNoteStatus
import com.finar.app.domain.TaxCalendarPlanner
import com.finar.app.domain.EnpPaymentOrder
import com.finar.app.domain.TaxAccrual
import com.finar.app.domain.TaxAccrualKind
import com.finar.app.domain.TaxAccrualPayment
import com.finar.app.domain.TaxPaymentConfirmation
import com.finar.app.domain.TaxAccrualLedger
import com.finar.app.domain.UsnTaxCalculator
import com.finar.app.domain.UsnPeriodInput
import com.finar.app.domain.UsnTaxRuleCatalog
import com.finar.app.domain.IpRequisites
import org.json.JSONArray
import org.json.JSONObject
import java.math.BigDecimal
import java.text.DecimalFormat
import java.time.LocalDate
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.ui.text.input.PasswordVisualTransformation

private val Ink = Color(0xFF15313A)
private val Green = Color(0xFF0E806C)
private val Canvas = Color(0xFFF3F7F6)
private val BorderSoft = Color(0xFFDDE9E5)
private val Muted = Color(0xFF718580)
private val AccentSoft = Color(0xFFE3F3ED)
private const val PREFS = "finar_local_ledger"
private const val SECURE_PREFS = "finar_secure_ledger_v1"
private const val MIGRATION_DONE = "legacy_migration_done"
private val storageLock = Any()

private fun securePreferences(context: Context): SharedPreferences = synchronized(storageLock) {
    val appContext = context.applicationContext
    val masterKey = MasterKey.Builder(appContext).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
    val encrypted = EncryptedSharedPreferences.create(
        appContext, SECURE_PREFS, masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )
    if (!encrypted.getBoolean(MIGRATION_DONE, false)) {
        val legacy = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val migration = encrypted.edit()
        legacy.all.forEach { (key, value) ->
            if (value is String && key != MIGRATION_DONE) migration.putString(key, value)
        }
        migration.putBoolean(MIGRATION_DONE, true)
        check(migration.commit()) { "Не удалось перенести локальные данные в защищённое хранилище" }
        legacy.edit().clear().commit()
    }
    encrypted
}
private const val ENTRIES_KEY = "entries_v1"
private const val COUNTERPARTIES_KEY = "counterparties_v1"
private const val ACCOUNTS_KEY = "accounts_v1"
private const val TAX_PROFILE_KEY = "tax_profile_v1"
private const val KUDIR_KEY = "kudir_entries_v1"
private const val INVOICES_KEY = "sales_invoices_v1"
private const val WORK_ACTS_KEY = "work_acts_v1"
private const val DELIVERY_NOTES_KEY = "delivery_notes_v1"
private const val IP_REQUISITES_KEY = "ip_requisites_v1"
private const val DADATA_API_KEY_PREF = "dadata_api_key_v1"

private data class Counterparty(val id: String, val inn: String, val name: String, val address: String? = null, val kpp: String? = null, val ogrn: String? = null, val entityType: String? = null, val region: String? = null, val okved: String? = null, val bankName: String? = null, val bik: String? = null, val bankAccount: String? = null, val correspondentAccount: String? = null)
private data class BankAccount(val id: String, val title: String, val bank: String)

private data class StoredOperation(
    val id: String, val date: String, val direction: LedgerDirection,
    val amountKopecks: Long, val description: String, val category: String = "Без категории",
    val counterpartyId: String? = null, val accountId: String? = null,
    val reversalOfId: String? = null,
    val editCount: Int = 0,
    val updatedAt: String? = null,
    val editHistory: List<String> = emptyList(),
    val source: LedgerSource = LedgerSource.MANUAL,
    val importFingerprint: String? = null,
    val counterpartyName: String? = null,
    val paymentMode: Boolean = false,
    val recipientBank: String? = null,
    val recipientBik: String? = null,
    val recipientAccount: String? = null,
    val recipientCorrespondentAccount: String? = null
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Green, onPrimary = Color.White, secondary = Color(0xFF245B62), background = Canvas, surface = Color.White, onSurface = Ink)) {
                FinarApp()
            }
        }
    }
}

@Composable
private fun FinarApp() {
    val context = LocalContext.current
    var tab by remember { mutableStateOf("Обзор") }
    var operationSearch by remember { mutableStateOf("") }
    var operationFilter by remember { mutableStateOf("Все") }
    var innInput by remember { mutableStateOf("") }
    var personName by remember { mutableStateOf("") }
    var counterpartyNotice by remember { mutableStateOf("") }
    val counterpartiesState = remember { mutableStateOf(loadCounterparties(context)) }
    var counterparties by counterpartiesState
    var accountTitle by remember { mutableStateOf("") }
    var bankTitle by remember { mutableStateOf("") }
    var accounts by remember { mutableStateOf(loadAccounts(context)) }
    LaunchedEffect(accounts) { saveAccounts(context, accounts) }
    var category by remember { mutableStateOf("Продажи") }
    var selectedCounterpartyId by remember { mutableStateOf<String?>(null) }
    var selectedAccountId by remember { mutableStateOf<String?>(null) }
    var inn by remember { mutableStateOf("") }
    var counterpartyMessage by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var isSupplierPayment by remember { mutableStateOf(false) }
    var recipientBank by remember { mutableStateOf("") }
    var recipientBik by remember { mutableStateOf("") }
    var recipientAccount by remember { mutableStateOf("") }
    var recipientCorrespondentAccount by remember { mutableStateOf("") }
    LaunchedEffect(selectedCounterpartyId, isSupplierPayment) {
        if (isSupplierPayment) {
            counterparties.firstOrNull { it.id == selectedCounterpartyId }?.let { supplier ->
                recipientBank = supplier.bankName.orEmpty()
                recipientBik = supplier.bik.orEmpty()
                recipientAccount = supplier.bankAccount.orEmpty()
                recipientCorrespondentAccount = supplier.correspondentAccount.orEmpty()
            }
        }
    }
    var direction by remember { mutableStateOf(LedgerDirection.INCOME) }
    var error by remember { mutableStateOf("") }
    var entries by remember { mutableStateOf(loadOperations(context)) }
    var editingOperation by remember { mutableStateOf<StoredOperation?>(null) }
    var bankImportPreview by remember { mutableStateOf<BankCsvImportResult?>(null) }
    var bankImportMessage by remember { mutableStateOf("") }
    var kudirEntries by remember { mutableStateOf(loadKudirEntries(context)) }
    var invoices by remember { mutableStateOf(loadInvoices(context)) }
    var workActs by remember { mutableStateOf(loadWorkActs(context)) }
    var deliveryNotes by remember { mutableStateOf(loadDeliveryNotes(context)) }
    var invoicePaymentFocus by remember { mutableStateOf(false) }
    var selectedInvoiceForPdf by remember { mutableStateOf<String?>(null) }
    var selectedActForPdf by remember { mutableStateOf<String?>(null) }
    var selectedNoteForPdf by remember { mutableStateOf<String?>(null) }
    var invoicePdfMessage by remember { mutableStateOf("") }
    var previewPdfFile by remember { mutableStateOf<File?>(null) }
    var selectedKudirDocumentId by remember { mutableStateOf<String?>(null) }
    var kudirExportMessage by remember { mutableStateOf("") }
    LaunchedEffect(entries) {
        saveOperations(context, entries)
        val sources = entries.map { operation ->
            LedgerEntry(
                id = operation.id,
                eventDate = LocalDate.parse(operation.date),
                direction = operation.direction,
                amount = MoneyAmount.fromKopecks(operation.amountKopecks),
                description = operation.description,
                status = LedgerStatus.CONFIRMED,
                reversesEntryId = operation.reversalOfId
            )
        }
        val synchronized = KudirBook.synchronize(sources, kudirEntries)
        if (synchronized != kudirEntries) kudirEntries = synchronized
    }
    LaunchedEffect(kudirEntries) { saveKudirEntries(context, kudirEntries) }
    LaunchedEffect(invoices) { saveInvoices(context, invoices) }
    LaunchedEffect(workActs) { saveWorkActs(context, workActs) }
    LaunchedEffect(deliveryNotes) { saveDeliveryNotes(context, deliveryNotes) }
    val kudirDocumentLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val targetId = selectedKudirDocumentId
        if (uri != null && targetId != null) {
            runCatching { context.contentResolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            kudirEntries = kudirEntries.map { row -> if (row.id == targetId) row.copy(supportingDocument = uri.toString()) else row }
            selectedKudirDocumentId = null
        }
    }
    val invoicePdfLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        val invoice = invoices.firstOrNull { it.id == selectedInvoiceForPdf }
        if (uri != null && invoice != null) {
            val result = runCatching { writeInvoicePdf(context, uri, invoice, loadIpRequisites(context)) }
            invoicePdfMessage = result.fold({ "PDF счёта сохранён" }, { "Ошибка PDF: ${it.message ?: "не удалось создать документ"}" })
        }
        selectedInvoiceForPdf = null
    }
    val actPdfLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        val act = workActs.firstOrNull { it.id == selectedActForPdf }
        if (uri != null && act != null) {
            val result = runCatching { writeWorkActPdf(context, uri, act) }
            invoicePdfMessage = result.fold({ "PDF акта сохранён" }, { "Ошибка PDF акта: ${it.message ?: "не удалось сохранить"}" })
        }
        selectedActForPdf = null
    }
    val deliveryNotePdfLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        val note = deliveryNotes.firstOrNull { it.id == selectedNoteForPdf }
        if (uri != null && note != null) {
            val result = runCatching { writeDeliveryNotePdf(context, uri, note) }
            invoicePdfMessage = result.fold({ "PDF накладной сохранён" }, { "Ошибка PDF накладной: ${it.message ?: "не удалось сохранить"}" })
        }
        selectedNoteForPdf = null
    }
    val kudirExportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) {
            val result = runCatching {
                val output = context.contentResolver.openOutputStream(uri)
                    ?: throw IllegalStateException("Не удалось создать файл")
                output.use { it.write(KudirCsvExporter.export(kudirEntries).toByteArray(Charsets.UTF_8)) }
            }
            kudirExportMessage = result.fold({ "Книга экспортирована в CSV" }, { "Ошибка экспорта: ${it.message ?: "не удалось сохранить файл"}" })
        }
    }
    val bankCsvLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try {
                val csv = context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    ?: throw IllegalStateException("Не удалось открыть файл")
                val known = entries.mapNotNull { it.importFingerprint }.toSet()
                bankImportPreview = BankCsvImporter.parse(csv, known)
                bankImportMessage = ""
            } catch (e: Exception) {
                bankImportMessage = e.message ?: "Не удалось прочитать выписку"
            }
        }
    }

    val income = entries.filter { it.direction == LedgerDirection.INCOME }.sumOf { it.amountKopecks }
    val expense = entries.filter { it.direction == LedgerDirection.EXPENSE }.sumOf { it.amountKopecks }
    val balance = income - expense

    Scaffold(
        containerColor = Canvas,
        bottomBar = {
            NavigationBar(containerColor = Color.White, tonalElevation = 12.dp) {
                val tabs = listOf("Обзор", "Операции", "Справочники", "Ещё")
                tabs.forEach { item ->
                    val selected = tab == item ||
                        (item == "Справочники" && tab in listOf("Контрагенты", "Счета")) ||
                        (item == "Ещё" && tab in listOf("КУДиР", "Документы", "Налоги", "Реквизиты ИП"))
                    NavigationBarItem(
                        selected = selected,
                        onClick = { tab = item },
                        icon = { Icon(
                            imageVector = when(item) {
                                "Обзор" -> Icons.Filled.Home
                                "Операции" -> Icons.Filled.List
                                "Справочники" -> Icons.Filled.Settings
                                else -> Icons.Filled.Menu
                            },
                            contentDescription = item
                        ) },
                        label = { Text(if (item == "Справочники") "База" else item, maxLines = 1, style = MaterialTheme.typography.labelSmall) },
                        alwaysShowLabel = true,
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Green, selectedTextColor = Green,
                            indicatorColor = AccentSoft, unselectedIconColor = Muted,
                            unselectedTextColor = Muted
                        )
                    )
                }
            }
        }
    ) { pad ->
        Column(Modifier.fillMaxSize().padding(pad)) {
            val sectionTitle = when(tab) {
                "Обзор" -> "Финансовый обзор"
                "Операции" -> "Операции"
                "Справочники" -> "Справочники"
                "Ещё" -> "Все разделы"
                "Контрагенты" -> "Контрагенты"
                "Счета" -> "Банковские счета"
                "КУДиР" -> "Книга учёта"
                "Документы" -> "Документы"
                "Налоги" -> "Налоги"
                "Реквизиты ИП" -> "Реквизиты ИП"
                else -> "ФИНИП"
            }
            val parentTab = when(tab) {
                "Контрагенты", "Счета" -> "Справочники"
                "КУДиР", "Документы", "Налоги", "Реквизиты ИП" -> "Ещё"
                else -> null
            }
            Row(
                Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
            ) {
                if (parentTab != null) {
                    IconButton(onClick = { tab = parentTab }) {
                        Icon(Icons.Filled.ArrowBack, contentDescription = "Назад", tint = Ink)
                    }
                } else {
                    Box(Modifier.size(42.dp).background(
                        Brush.linearGradient(listOf(Color(0xFF123D45), Color(0xFF1D9A79))),
                        RoundedCornerShape(14.dp)
                    ), contentAlignment = androidx.compose.ui.Alignment.Center) {
                        Text("Ф", color = Color.White, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleLarge)
                    }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Text(if (tab == "Обзор") "ФИНИП" else sectionTitle, color = Ink, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                    Text(if (tab == "Обзор") "Финансы под контролем" else "Учёт ИП · " + sectionTitle.lowercase(),
                        color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                }
                Surface(color = AccentSoft, shape = RoundedCornerShape(50)) {
                    Text("На устройстве", Modifier.padding(horizontal = 10.dp, vertical = 8.dp), color = Green, style = MaterialTheme.typography.labelSmall)
                }
            }
            when(tab) {
                "Обзор" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { Column { Text("Добрый день!", color = Color(0xFF718096)); Text("Финансовый обзор", color = Ink, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold) } }
                    item {
                        Box(Modifier.fillMaxWidth().background(
                            Brush.linearGradient(listOf(Color(0xFF103B43), Color(0xFF168568), Color(0xFF55A98B))),
                            RoundedCornerShape(24.dp)
                        ).padding(20.dp)) {
                            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                Text("ФИНАНСОВАЯ КАРТИНА", color = Color(0xFFC5E6DC), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                                Text("${formatMoney(balance)} ₽", color = Color.White, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.ExtraBold)
                                Text("Текущий остаток по внесённым операциям", color = Color(0xFFE0F2EC), style = MaterialTheme.typography.bodySmall)
                                Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                                    Column { Text("Доходы", color = Color(0xFFC5E6DC), style = MaterialTheme.typography.labelSmall); Text("${formatMoney(income)} ₽", color = Color.White, fontWeight = FontWeight.Bold) }
                                    Column { Text("Расходы", color = Color(0xFFC5E6DC), style = MaterialTheme.typography.labelSmall); Text("${formatMoney(expense)} ₽", color = Color.White, fontWeight = FontWeight.Bold) }
                                }
                            }
                        }
                    }
                    item { Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Metric("Доходы", "${formatMoney(income)} ₽", Green, Modifier.weight(1f))
                        Metric("Расходы", "${formatMoney(expense)} ₽", Color(0xFFB85A45), Modifier.weight(1f))
                    } }
                    item { FinancialDistributionChart(income, expense) }
                    item { MonthlyFinanceChart(entries) }
                    item { SectionTitle("Быстрые операции") }
                    item { QuickActionHero("Налоговый календарь", "Автоматический расчёт УСН, взносов и ближайших сроков", "↗") { tab = "Налоги" } }
                    item { Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        QuickActionTile("Контрагенты", "Клиенты и ИНН", "♙", Modifier.weight(1f)) { tab = "Контрагенты" }
                        QuickActionTile("Выставить счёт", "Товар или услуга", "＋", Modifier.weight(1f)) { invoicePaymentFocus = false; tab = "Документы" }
                    } }
                    item { Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        QuickActionTile("Оплата", "Счёт от поставщика", "₽", Modifier.weight(1f)) {
                            isSupplierPayment = true
                            direction = LedgerDirection.EXPENSE
                            category = "Закупки"
                            note = ""
                            amount = ""
                            recipientBank = ""; recipientBik = ""; recipientAccount = ""; recipientCorrespondentAccount = ""
                            selectedCounterpartyId = null; selectedAccountId = null
                            tab = "Операции"
                        }
                        QuickActionTile("Добавить операцию", "Доход или расход", "↔", Modifier.weight(1f)) { tab = "Операции" }
                    } }
                    item { SectionTitle("Последние операции") }
                    if(entries.isEmpty()) item { EmptyState("Операций пока нет", "Добавьте первое поступление или расход.") }
                    items(entries.take(5), key = { it.id }) { entry -> OperationCard(entry,
                        counterparties.firstOrNull { it.id == entry.counterpartyId }?.name ?: entry.counterpartyName,
                        accounts.firstOrNull { it.id == entry.accountId }?.let { it.title + " · " + it.bank },
                        entries.any { it.reversalOfId == entry.id },
                        { entries = reverseOperation(entry, entries) },
                        { editingOperation = entry }) }
                }
                "Операции" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { SectionTitle(if (isSupplierPayment) "Оплата счёта поставщика" else "Банковская выписка") }
                    if (isSupplierPayment) item {
                        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFEAF6F2)), shape = RoundedCornerShape(16.dp)) {
                            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Text("Исходящий платёж", color = Ink, fontWeight = FontWeight.Bold)
                                Text("Вы оплачиваете счёт, выставленный вам поставщиком. Сейчас платёж регистрируется в учёте вручную; отправка в банк появится после подключения банковского API.", color = Muted, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    item {
                        OutlinedButton(onClick = { bankCsvLauncher.launch(arrayOf("text/*", "application/vnd.ms-excel", "application/octet-stream")) }, modifier = Modifier.fillMaxWidth()) {
                            Text("Выбрать CSV-выписку")
                        }
                    }
                    item { Text("Поддерживается CSV. Файл XLSX пока не поддерживается. Перед импортом приложение покажет новые строки, дубликаты и ошибки.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
                    if (bankImportMessage.isNotBlank()) item { Text(bankImportMessage, color = if (bankImportMessage.startsWith("Оплата")) Green else MaterialTheme.colorScheme.error) }
                    item { SectionTitle(if (isSupplierPayment) "Новая оплата поставщику" else "Новая операция") }
                    item { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = direction == LedgerDirection.INCOME, onClick = { direction = LedgerDirection.INCOME }, label = { Text("Доход") })
                        FilterChip(selected = direction == LedgerDirection.EXPENSE, onClick = { direction = LedgerDirection.EXPENSE }, label = { Text("Расход") })
                    } }
                    item { OutlinedTextField(note, { note = it; error = "" }, label = { Text(if (isSupplierPayment) "Назначение платежа" else "Назначение операции") }, modifier = Modifier.fillMaxWidth(), minLines = if (isSupplierPayment) 2 else 1) }
                    if (isSupplierPayment) {
                        item { Text("Реквизиты получателя", color = Ink, fontWeight = FontWeight.SemiBold) }
                        item { OutlinedTextField(recipientBank, { recipientBank = it }, label = { Text("Банк получателя") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
                        item { OutlinedTextField(recipientBik, { recipientBik = it.filter(Char::isDigit).take(9) }, label = { Text("БИК") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
                        item { OutlinedTextField(recipientAccount, { recipientAccount = it.filter(Char::isDigit).take(20) }, label = { Text("Расчётный счёт получателя") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
                        item { OutlinedTextField(recipientCorrespondentAccount, { recipientCorrespondentAccount = it.filter(Char::isDigit).take(20) }, label = { Text("Корреспондентский счёт (необязательно)") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
                    }
                    item { OutlinedTextField(amount, { amount = it.filter { c -> c.isDigit() || c == '.' || c == ',' }; error = "" }, label = { Text("Сумма, ₽") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
                    item { Text("Категория операции", color = Ink, fontWeight = FontWeight.SemiBold) }
                    item { LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        val choices = if (direction == LedgerDirection.INCOME) listOf("Продажи", "Услуги", "Авансы", "Прочие доходы") else listOf("Закупки", "Аренда", "Связь", "Транспорт", "Зарплата", "Страховые взносы", "Аванс УСН", "Налог УСН", "Прочие налоги", "Прочие расходы")
                        items(choices) { choice -> FilterChip(selected = category == choice, onClick = { category = choice }, label = { Text(choice) }) }
                    } }
                    item { Text("Контрагент", color = Ink, fontWeight = FontWeight.SemiBold) }
item { LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    item { FilterChip(selected = selectedCounterpartyId == null, onClick = { selectedCounterpartyId = null }, label = { Text("Не выбран") }) }
    items(counterparties, key = { it.id }) { person -> FilterChip(selected = selectedCounterpartyId == person.id, onClick = { selectedCounterpartyId = person.id }, label = { Text(person.name, maxLines = 1) }) }
} }
item { Text("Банковский счёт", color = Ink, fontWeight = FontWeight.SemiBold) }
item { LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    item { FilterChip(selected = selectedAccountId == null, onClick = { selectedAccountId = null }, label = { Text("Не выбран") }) }
    items(accounts, key = { it.id }) { account -> FilterChip(selected = selectedAccountId == account.id, onClick = { selectedAccountId = account.id }, label = { Text(account.title + " · " + account.bank, maxLines = 1) }) }
} }
                    item { Text("Дата операции: ${LocalDate.now()}", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
                    if(error.isNotBlank()) item { Text(error, color = MaterialTheme.colorScheme.error) }
                    item {
                        Button(onClick = {
                            try {
                                if (isSupplierPayment) {
                                    require(direction == LedgerDirection.EXPENSE) { "Оплата поставщику должна быть расходной операцией" }
                                    require(selectedCounterpartyId != null) { "Выберите поставщика из сохранённых контрагентов" }
                                    require(note.isNotBlank()) { "Укажите назначение платежа" }
                                    require(recipientBik.length == 9) { "Укажите корректный БИК получателя" }
                                    require(recipientAccount.length == 20) { "Укажите расчётный счёт получателя из 20 цифр" }
                                    require(selectedAccountId != null) { "Выберите свой расчётный счёт" }
                                }
                                val parsed = MoneyAmount.parseRubles(amount)
                                val record = LedgerEntry(
                                    eventDate = LocalDate.now(), direction = direction, amount = parsed,
                                    description = note.trim(), status = LedgerStatus.CONFIRMED
                                )
                                val selectedSupplier = counterparties.firstOrNull { it.id == selectedCounterpartyId }
                                entries = listOf(StoredOperation(
                                    record.id, record.eventDate.toString(), record.direction, record.amount.kopecks,
                                    record.description, category, selectedCounterpartyId, selectedAccountId,
                                    counterpartyName = selectedSupplier?.name,
                                    paymentMode = isSupplierPayment,
                                    recipientBank = recipientBank.takeIf { isSupplierPayment },
                                    recipientBik = recipientBik.takeIf { isSupplierPayment },
                                    recipientAccount = recipientAccount.takeIf { isSupplierPayment },
                                    recipientCorrespondentAccount = recipientCorrespondentAccount.takeIf { isSupplierPayment }
                                )) + entries
                                selectedCounterpartyId = null; selectedAccountId = null
                                amount = ""; note = ""; error = ""
                                if (isSupplierPayment) {
                                    bankImportMessage = "Оплата зарегистрирована вручную. Отправка из банка будет доступна после интеграции."
                                    isSupplierPayment = false
                                    recipientBank = ""; recipientBik = ""; recipientAccount = ""; recipientCorrespondentAccount = ""
                                }
                            } catch (e: Exception) { error = e.message ?: "Не удалось сохранить операцию" }
                        }, modifier = Modifier.fillMaxWidth()) { Text(if (isSupplierPayment) "Зарегистрировать оплату" else "Сохранить операцию") }
                    }
                    item { Text("Записи сохраняются на этом устройстве. Облачная синхронизация пока не подключена.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
                    item { SectionTitle("История операций") }
                    item { OutlinedTextField(
                        value = operationSearch,
                        onValueChange = { operationSearch = it },
                        label = { Text("Поиск по назначению, ИНН или контрагенту") },
                        modifier = Modifier.fillMaxWidth(), singleLine = true
                    ) }
                    item { LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("Все", "Доходы", "Расходы").forEach { filter ->
                            item { FilterChip(selected = operationFilter == filter, onClick = { operationFilter = filter }, label = { Text(filter) }) }
                        }
                    } }
                    val visibleEntries = entries.filter { entry ->
                        val matchesType = operationFilter == "Все" ||
                            (operationFilter == "Доходы" && entry.direction == LedgerDirection.INCOME) ||
                            (operationFilter == "Расходы" && entry.direction == LedgerDirection.EXPENSE)
                        val cpName = counterparties.firstOrNull { it.id == entry.counterpartyId }?.name ?: entry.counterpartyName.orEmpty()
                        val query = operationSearch.trim()
                        val matchesQuery = query.isBlank() || listOf(entry.description, entry.category, cpName, entry.date)
                            .any { it.contains(query, ignoreCase = true) }
                        matchesType && matchesQuery
                    }
                    if(entries.isEmpty()) item { EmptyState("История пуста", "Сохранённые операции будут отображаться здесь.") }
                    else if (visibleEntries.isEmpty()) item { EmptyState("Ничего не найдено", "Измените запрос или выберите другой фильтр.") }
                    items(visibleEntries, key = { it.id }) { entry -> OperationCard(entry,
                        counterparties.firstOrNull { it.id == entry.counterpartyId }?.name ?: entry.counterpartyName,
                        accounts.firstOrNull { it.id == entry.accountId }?.let { it.title + " · " + it.bank },
                        entries.any { it.reversalOfId == entry.id },
                        { entries = reverseOperation(entry, entries) },
                        { editingOperation = entry }) }
                }
                "Справочники" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { SectionTitle("Справочники") }
                    item { InfoCard("Контрагенты", "Клиенты, поставщики и ИНН", "Открыть") { tab = "Контрагенты" } }
                    item { InfoCard("Банковские счета", "Счета для привязки к операциям", "Открыть") { tab = "Счета" } }
                }
                "Ещё" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { SectionTitle("Все разделы") }
                    item { InfoCard("КУДиР", "Книга учёта доходов и расходов · проверка расходов", "Открыть") { tab = "КУДиР" } }
                    item { InfoCard("Документы", "Счета на оплату, акты и товарные накладные", "Открыть") { invoicePaymentFocus = false; tab = "Документы" } }
                    item { InfoCard("Налоги", "Налоговый профиль и расчёты", "Открыть") { tab = "Налоги" } }
                    item { InfoCard("Реквизиты ИП", "Данные предпринимателя и банковские реквизиты для документов", "Заполнить") { tab = "Реквизиты ИП" } }
                    item { InfoCard("Банковские счета", "Справочник расчётных счетов", "Открыть") { tab = "Счета" } }
                }
                "Контрагенты" -> CounterpartiesScreen(
                    context = context,
                    counterparties = counterparties,
                    onSave = { innValue, nameValue, addressValue, kppValue, ogrnValue, typeValue, regionValue, okvedValue, bankNameValue, bikValue, accountValue, correspondentValue, editingId ->
                        val bankDetailsEntered = listOf(bankNameValue, bikValue, accountValue, correspondentValue).any { !it.isNullOrBlank() }
                        val result = when {
                            innValue.length != 10 && innValue.length != 12 -> "Укажите ИНН из 10 или 12 цифр"
                            !isValidRussianInn(innValue) -> "ИНН не прошёл проверку контрольных цифр"
                            nameValue.isBlank() -> "Укажите название или ФИО"
                            bankDetailsEntered && (bikValue.isNullOrBlank() || accountValue.isNullOrBlank()) -> "Для проверки счёта укажите БИК и расчётный счёт"
                            !bikValue.isNullOrBlank() && !isValidRussianBankAccount(bikValue, accountValue.orEmpty()) -> "Расчётный счёт не прошёл проверку контрольной суммы"
                            !correspondentValue.isNullOrBlank() && !isValidRussianBankAccount(bikValue.orEmpty(), correspondentValue) -> "Корреспондентский счёт не прошёл проверку контрольной суммы"
                            counterparties.any { it.inn == innValue && it.id != editingId } -> "Контрагент с таким ИНН уже есть"
                            else -> {
                                val updated = Counterparty(
                                    editingId ?: java.util.UUID.randomUUID().toString(), innValue, nameValue.trim(),
                                    addressValue, kppValue, ogrnValue, typeValue, regionValue, okvedValue,
                                    bankNameValue, bikValue, accountValue, correspondentValue
                                )
                                val next = if (editingId == null) listOf(updated) + counterparties
                                    else counterparties.map { if (it.id == editingId) updated else it }
                                runCatching { saveCounterparties(context, next) }.fold(
                                    onSuccess = { counterpartiesState.value = next; "Контрагент сохранён" },
                                    onFailure = { "Ошибка сохранения: ${it.message ?: "не удалось записать данные"}" }
                                )
                            }
                        }
                        counterpartyNotice = result
                        result
                    },
                    notice = counterpartyNotice,
                    onDelete = { id ->
                        val next = counterparties.filterNot { it.id == id }
                        runCatching { saveCounterparties(context, next) }
                            .onSuccess { counterpartiesState.value = next; counterpartyNotice = "Контрагент удалён" }
                            .onFailure { counterpartyNotice = "Ошибка удаления: ${it.message ?: "не удалось записать данные"}" }
                    }
                )
                "Счета" -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item { SectionTitle("Банковские счета") }
                    item { OutlinedTextField(accountTitle, { accountTitle = it }, label = { Text("Название счёта") }, modifier = Modifier.fillMaxWidth()) }
                    item { OutlinedTextField(bankTitle, { bankTitle = it }, label = { Text("Банк") }, modifier = Modifier.fillMaxWidth()) }
                    item { Button(onClick = { if (accountTitle.isNotBlank() && bankTitle.isNotBlank()) { accounts = listOf(BankAccount(java.util.UUID.randomUUID().toString(), accountTitle.trim(), bankTitle.trim())) + accounts; accountTitle = ""; bankTitle = "" } }, modifier = Modifier.fillMaxWidth()) { Text("Добавить счёт") } }
                    if (accounts.isEmpty()) item { EmptyState("Счетов пока нет", "Добавьте расчётный или другой банковский счёт.") }
                    items(accounts, key = { it.id }) { account ->
                        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Column(Modifier.weight(1f)) { Text(account.title, color = Ink, fontWeight = FontWeight.SemiBold); Text(account.bank, color = Color.Gray, style = MaterialTheme.typography.bodySmall) }
                                TextButton(onClick = { accounts = accounts.filterNot { it.id == account.id } }) { Text("Удалить") }
                            }
                        }
                    }
                    item { Text("Это справочник счетов. Выписки, банковский импорт и синхронизация пока не подключены.", style = MaterialTheme.typography.bodySmall) }
                }
                "КУДиР" -> KudirScreen(
                    entries = kudirEntries,
                    onExport = { kudirExportMessage = ""; kudirExportLauncher.launch("КУДиР.csv") },
                    exportMessage = kudirExportMessage,
                    onAttachDocument = { rowId ->
                        selectedKudirDocumentId = rowId
                        kudirDocumentLauncher.launch(arrayOf("application/pdf", "image/*", "application/octet-stream"))
                    },
                    onExpenseStatusChange = { rowId, status ->
                        kudirEntries = kudirEntries.map { row ->
                            if (row.id == rowId) row.copy(expenseStatus = status).also { it.validate() } else row
                        }
                    }
                )
                "Документы" -> SalesInvoicesScreen(
                    invoices = invoices,
                    counterparties = counterparties,
                    paymentOnly = invoicePaymentFocus,
                    acts = workActs,
                    deliveryNotes = deliveryNotes,
                    onCreateAct = { invoice ->
                        if (workActs.none { it.linkedInvoiceId == invoice.id }) {
                            val buyer = counterparties.firstOrNull { it.inn == invoice.recipientInn }
                            val act = WorkAct(
                                java.util.UUID.randomUUID().toString(), invoice.number, LocalDate.now(),
                                invoice.recipientName, invoice.recipientInn, invoice.description, invoice.amount,
                                linkedInvoiceId = invoice.id,
                                customerAddress = buyer?.address,
                                sellerSnapshot = loadIpRequisites(context).takeIf { it.fullName.isNotBlank() && it.inn.isNotBlank() },
                                lines = invoice.lines.ifEmpty { listOf(InvoiceLine(invoice.description, BigDecimal.ONE, "усл. ед.", invoice.amount)) }
                            )
                            act.validate(); workActs = listOf(act) + workActs
                        }
                    },
                    onCreateDeliveryNote = { invoice ->
                        if (deliveryNotes.none { it.linkedInvoiceId == invoice.id }) {
                            val buyer = counterparties.firstOrNull { it.inn == invoice.recipientInn }
                            val note = GoodsDeliveryNote(
                                java.util.UUID.randomUUID().toString(), invoice.number, LocalDate.now(),
                                invoice.recipientName, invoice.recipientInn, invoice.description, invoice.amount,
                                linkedInvoiceId = invoice.id,
                                customerAddress = buyer?.address,
                                sellerSnapshot = loadIpRequisites(context).takeIf { it.fullName.isNotBlank() && it.inn.isNotBlank() },
                                lines = invoice.lines.ifEmpty { listOf(InvoiceLine(invoice.description, BigDecimal.ONE, "шт.", invoice.amount)) }
                            )
                            note.validate(); deliveryNotes = listOf(note) + deliveryNotes
                        }
                    },
                    onAdd = { invoice -> invoices = invoices + invoice },
                    onUpdate = { invoice ->
                        invoices = invoices.map { if (it.id == invoice.id) invoice else it }
                        invoice.linkedOperationId?.let { linkedId ->
                            entries = entries.map { operation ->
                                if (operation.id == linkedId) operation.copy(
                                    amountKopecks = invoice.amount.kopecks,
                                    description = "Оплата счёта №${invoice.number}: ${invoice.description}",
                                    counterpartyName = invoice.recipientName
                                ) else operation
                            }
                        }
                    },
                    onIssue = { id -> invoices = invoices.map { if (it.id == id) it.issue() else it } },
                    onPaid = { id ->
                        val invoice = invoices.firstOrNull { it.id == id && it.status == InvoiceStatus.ISSUED }
                        if (invoice != null) {
                            val operationId = java.util.UUID.randomUUID().toString()
                            val paidDate = LocalDate.now()
                            val operation = StoredOperation(
                                id = operationId,
                                date = paidDate.toString(),
                                direction = LedgerDirection.INCOME,
                                amountKopecks = invoice.amount.kopecks,
                                description = "Оплата счёта №${invoice.number}: ${invoice.description}",
                                category = "Продажи",
                                counterpartyId = counterparties.firstOrNull { it.name.equals(invoice.recipientName, ignoreCase = true) }?.id,
                                counterpartyName = invoice.recipientName
                            )
                            invoices = invoices.map { if (it.id == id) it.markPaid(paidDate, operationId) else it }
                            entries = listOf(operation) + entries
                        }
                    },
                    onCancel = { id -> invoices = invoices.map { if (it.id == id) it.cancel() else it } },
                    onOpenKudir = { tab = "КУДиР" },
                    onPreviewPdf = { id ->
                        val invoice = invoices.firstOrNull { it.id == id }
                        if (invoice != null) {
                            val result = runCatching {
                                val previewDir = File(context.cacheDir, "invoice-previews").apply { mkdirs() }
                                val safeId = invoice.id.replace(Regex("[^A-Za-z0-9_-]"), "_")
                                val previewFile = File(previewDir, "invoice-$safeId.pdf")
                                val previewUri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", previewFile)
                                writeInvoicePdf(context, previewUri, invoice, loadIpRequisites(context))
                                previewPdfFile = previewFile
                                invoicePdfMessage = "PDF счёта №${invoice.number} готов"
                            }
                            result.onFailure { invoicePdfMessage = "Не удалось создать PDF: ${it.message ?: "ошибка документа"}" }
                        }
                    },
                    onPreviewActPdf = { id ->
                        val act = workActs.firstOrNull { it.id == id }
                        if (act != null) {
                            val result = runCatching {
                                val previewDir = File(context.cacheDir, "invoice-previews").apply { mkdirs() }
                                val safeId = act.id.replace(Regex("[^A-Za-z0-9_-]"), "_")
                                val previewFile = File(previewDir, "act-$safeId.pdf")
                                val previewUri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", previewFile)
                                writeWorkActPdf(context, previewUri, act)
                                previewPdfFile = previewFile
                                invoicePdfMessage = "PDF акта №${act.number} готов"
                            }
                            result.onFailure { invoicePdfMessage = "Не удалось создать PDF акта: ${it.message ?: "ошибка документа"}" }
                        }
                    },
                    onPreviewNotePdf = { id ->
                        val note = deliveryNotes.firstOrNull { it.id == id }
                        if (note != null) {
                            val result = runCatching {
                                val previewDir = File(context.cacheDir, "invoice-previews").apply { mkdirs() }
                                val safeId = note.id.replace(Regex("[^A-Za-z0-9_-]"), "_")
                                val previewFile = File(previewDir, "delivery-note-$safeId.pdf")
                                val previewUri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", previewFile)
                                writeDeliveryNotePdf(context, previewUri, note)
                                previewPdfFile = previewFile
                                invoicePdfMessage = "PDF накладной №${note.number} готов"
                            }
                            result.onFailure { invoicePdfMessage = "Не удалось создать PDF накладной: ${it.message ?: "ошибка документа"}" }
                        }
                    },
                    onExportPdf = { id ->
                        selectedInvoiceForPdf = id
                        invoicePdfMessage = ""
                        val invoice = invoices.firstOrNull { it.id == id }
                        if (invoice != null) {
                            val safeNumber = invoice.number.replace(Regex("[^A-Za-zА-Яа-я0-9_-]"), "_")
                            invoicePdfLauncher.launch("Счёт-$safeNumber.pdf")
                        }
                    },
                    onExportActPdf = { id ->
                        selectedActForPdf = id
                        val act = workActs.firstOrNull { it.id == id }
                        if (act != null) actPdfLauncher.launch("Акт-${act.number}.pdf")
                    },
                    onExportNotePdf = { id ->
                        selectedNoteForPdf = id
                        val note = deliveryNotes.firstOrNull { it.id == id }
                        if (note != null) deliveryNotePdfLauncher.launch("Накладная-${note.number}.pdf")
                    },
                    onConfirmShipment = { id, quantities ->
                        deliveryNotes = deliveryNotes.map { note ->
                            if (note.id == id) note.confirmActualShipment(note.lines.mapIndexed { index, line -> line.copy(quantity = quantities[index]) }) else note
                        }
                    },
                    pdfMessage = invoicePdfMessage
                )
                "Реквизиты ИП" -> IpRequisitesScreen(context)
                else -> TaxProfileScreen(context, entries, kudirEntries, onEditTaxPayment = { editingOperation = it })
            }
        }
    }
    previewPdfFile?.let { file ->
        PdfPreviewDialog(
            file = file,
            onDismiss = { previewPdfFile = null },
            onShare = {
                runCatching {
                    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/pdf"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        clipData = ClipData.newUri(context.contentResolver, "Документ PDF", uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    context.startActivity(Intent.createChooser(shareIntent, "Отправить PDF"))
                }.onFailure { invoicePdfMessage = "Не удалось отправить PDF: ${it.message}" }
            },
            onPrint = {
                runCatching {
                    val printManager = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
                    printManager.print(
                        file.nameWithoutExtension,
                        PdfFilePrintAdapter(file),
                        PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                            .build()
                    )
                }.onFailure { invoicePdfMessage = "Не удалось открыть печать: ${it.message}" }
            }
        )
    }
    bankImportPreview?.let { preview ->
        AlertDialog(
            onDismissRequest = { bankImportPreview = null },
            title = { Text("Проверка выписки") },
            text = {
                Column(Modifier.heightIn(max = 360.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Новых операций: ${preview.transactions.size}")
                    Text("Дубликатов: ${preview.duplicates.size}")
                    Text("Ошибочных строк: ${preview.errors.size}")
                    preview.transactions.take(5).forEach { tx ->
                        Text("${tx.date} · ${if (tx.direction == LedgerDirection.INCOME) "Доход" else "Расход"} · ${formatMoney(tx.amount.kopecks)} ₽\n${tx.description}", style = MaterialTheme.typography.bodySmall)
                    }
                    preview.errors.take(3).forEach { issue ->
                        Text("Строка ${issue.rowNumber}: ${issue.message}", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    }
                    if (preview.errors.size > 3) Text("И ещё ошибок: ${preview.errors.size - 3}", style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = {
                if (preview.transactions.isNotEmpty()) TextButton(onClick = {
                    val additions = preview.transactions.map { tx ->
                        StoredOperation(
                            id = java.util.UUID.randomUUID().toString(),
                            date = tx.date.toString(),
                            direction = tx.direction,
                            amountKopecks = tx.amount.kopecks,
                            description = tx.description,
                            category = "Импорт банка",
                            counterpartyId = tx.counterpartyName?.let { name -> counterparties.firstOrNull { it.name.equals(name, ignoreCase = true) }?.id },
                            counterpartyName = tx.counterpartyName,
                            source = LedgerSource.BANK_IMPORT,
                            importFingerprint = tx.fingerprint
                        )
                    }
                    entries = additions + entries
                    bankImportMessage = "Импортировано операций: ${additions.size}"
                    bankImportPreview = null
                }) { Text("Импортировать") }
                else TextButton(onClick = { bankImportPreview = null }) { Text("Закрыть") }
            },
            dismissButton = { if (preview.transactions.isNotEmpty()) TextButton(onClick = { bankImportPreview = null }) { Text("Отмена") } }
        )
    }
    editingOperation?.let { current ->
        EditOperationDialog(current, onDismiss = { editingOperation = null }) { description, amountValue, categoryValue ->
            try {
                val parsed = MoneyAmount.parseRubles(amountValue)
                entries = entries.map { old -> if (old.id == current.id) old.copy(
                    description = description.trim(), amountKopecks = parsed.kopecks,
                    category = categoryValue.trim().ifBlank { old.category },
                    editCount = old.editCount + 1,
                    updatedAt = java.time.OffsetDateTime.now().toString(),
                    editHistory = (old.editHistory + "${java.time.OffsetDateTime.now()} · ${old.description} · ${formatMoney(old.amountKopecks)} ₽ · ${old.category}").takeLast(20)
                ) else old }
                editingOperation = null
            } catch (_: Exception) { /* Dialog validates and keeps the edit open on invalid amount. */ }
        }
    }
}

private fun reverseOperation(entry: StoredOperation, all: List<StoredOperation>): List<StoredOperation> {
    if (entry.reversalOfId != null || all.any { it.reversalOfId == entry.id }) return all
    val opposite = if (entry.direction == LedgerDirection.INCOME) LedgerDirection.EXPENSE else LedgerDirection.INCOME
    val reversal = StoredOperation(
        id = java.util.UUID.randomUUID().toString(),
        date = LocalDate.now().toString(),
        direction = opposite,
        amountKopecks = entry.amountKopecks,
        description = "Сторно: " + entry.description,
        category = "Сторно",
        counterpartyId = entry.counterpartyId,
        accountId = entry.accountId,
        reversalOfId = entry.id
    )
    return listOf(reversal) + all
}

private fun loadOperations(context: Context): List<StoredOperation> = try {
    val raw = securePreferences(context).getString(ENTRIES_KEY, "[]") ?: "[]"
    val array = JSONArray(raw)
    (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        StoredOperation(item.getString("id"), item.getString("date"), LedgerDirection.valueOf(item.getString("direction")), item.getLong("amountKopecks"), item.getString("description"), item.optString("category", "Без категории"), item.optString("counterpartyId").takeIf { it.isNotBlank() }, item.optString("accountId").takeIf { it.isNotBlank() }, item.optString("reversalOfId").takeIf { it.isNotBlank() }, item.optInt("editCount", 0), item.optString("updatedAt").takeIf { it.isNotBlank() }, (item.optJSONArray("editHistory") ?: JSONArray()).let { history -> (0 until history.length()).map { history.getString(it) } }, runCatching { LedgerSource.valueOf(item.optString("source", "MANUAL")) }.getOrDefault(LedgerSource.MANUAL), item.optString("importFingerprint").takeIf { it.isNotBlank() }, item.optString("counterpartyName").takeIf { it.isNotBlank() },
            item.optBoolean("paymentMode", false), item.optString("recipientBank").takeIf { it.isNotBlank() },
            item.optString("recipientBik").takeIf { it.isNotBlank() }, item.optString("recipientAccount").takeIf { it.isNotBlank() },
            item.optString("recipientCorrespondentAccount").takeIf { it.isNotBlank() })
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось безопасно прочитать данные ФИНИП", error) }

private fun saveOperations(context: Context, entries: List<StoredOperation>) {
    val array = JSONArray()
    entries.forEach { entry ->
        array.put(JSONObject().apply {
            put("id", entry.id); put("date", entry.date); put("direction", entry.direction.name)
            put("amountKopecks", entry.amountKopecks); put("description", entry.description); put("category", entry.category); put("counterpartyId", entry.counterpartyId); put("accountId", entry.accountId); put("reversalOfId", entry.reversalOfId); put("editCount", entry.editCount); put("updatedAt", entry.updatedAt); put("editHistory", JSONArray(entry.editHistory)); put("source", entry.source.name); put("importFingerprint", entry.importFingerprint); put("counterpartyName", entry.counterpartyName)
            put("paymentMode", entry.paymentMode); put("recipientBank", entry.recipientBank); put("recipientBik", entry.recipientBik)
            put("recipientAccount", entry.recipientAccount); put("recipientCorrespondentAccount", entry.recipientCorrespondentAccount)
        })
    }
    securePreferences(context).edit().putString(ENTRIES_KEY, array.toString()).apply()
}

private fun loadInvoices(context: Context): List<SalesInvoice> = try {
    val raw = securePreferences(context).getString(INVOICES_KEY, "[]") ?: "[]"
    val array = JSONArray(raw)
    (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        SalesInvoice(
            id = item.getString("id"),
            number = item.getString("number"),
            issueDate = LocalDate.parse(item.getString("issueDate")),
            dueDate = item.optString("dueDate").takeIf { it.isNotBlank() }?.let(LocalDate::parse),
            recipientName = item.getString("recipientName"),
            recipientInn = item.optString("recipientInn").takeIf { it.isNotBlank() },
            description = item.getString("description"),
            amount = MoneyAmount.fromKopecks(item.getLong("amountKopecks")),
            status = InvoiceStatus.valueOf(item.getString("status")),
            paidDate = item.optString("paidDate").takeIf { it.isNotBlank() }?.let(LocalDate::parse),
            linkedOperationId = item.optString("linkedOperationId").takeIf { it.isNotBlank() },
            itemType = runCatching { InvoiceItemType.valueOf(item.optString("itemType", "SERVICE")) }.getOrDefault(InvoiceItemType.SERVICE),
            lines = (item.optJSONArray("lines") ?: JSONArray()).let { rows ->
                (0 until rows.length()).map { rowIndex ->
                    val row = rows.getJSONObject(rowIndex)
                    InvoiceLine(
                        description = row.getString("description"),
                        quantity = BigDecimal(row.getString("quantity")),
                        unit = row.getString("unit"),
                        unitPrice = MoneyAmount.fromKopecks(row.getLong("unitPriceKopecks"))
                    )
                }
            }
        ).also { it.validate() }
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось прочитать реестр счетов", error) }

private fun saveInvoices(context: Context, invoices: List<SalesInvoice>) {
    val array = JSONArray()
    invoices.forEach { invoice ->
        invoice.validate()
        array.put(JSONObject().apply {
            put("id", invoice.id); put("number", invoice.number); put("issueDate", invoice.issueDate.toString())
            put("dueDate", invoice.dueDate?.toString()); put("recipientName", invoice.recipientName)
            put("recipientInn", invoice.recipientInn); put("description", invoice.description)
            put("amountKopecks", invoice.amount.kopecks); put("status", invoice.status.name)
            put("paidDate", invoice.paidDate?.toString()); put("linkedOperationId", invoice.linkedOperationId); put("itemType", invoice.itemType.name)
            put("lines", JSONArray().apply {
                invoice.lines.forEach { line ->
                    put(JSONObject().apply {
                        put("description", line.description); put("quantity", line.quantity.toPlainString())
                        put("unit", line.unit); put("unitPriceKopecks", line.unitPrice.kopecks)
                    })
                }
            })
        })
    }
    check(securePreferences(context).edit().putString(INVOICES_KEY, array.toString()).commit()) { "Не удалось сохранить счета" }
}

private fun ipRequisitesToJson(details: IpRequisites): JSONObject = JSONObject().apply {
    put("fullName", details.fullName); put("inn", details.inn); put("ogrnip", details.ogrnip)
    put("legalAddress", details.legalAddress); put("phone", details.phone); put("email", details.email)
    put("bankName", details.bankName); put("bik", details.bik)
    put("settlementAccount", details.settlementAccount); put("correspondentAccount", details.correspondentAccount)
}

private fun ipRequisitesFromJson(obj: JSONObject): IpRequisites = IpRequisites(
    fullName = obj.optString("fullName"), inn = obj.optString("inn"), ogrnip = obj.optString("ogrnip"),
    legalAddress = obj.optString("legalAddress"), phone = obj.optString("phone"), email = obj.optString("email"),
    bankName = obj.optString("bankName"), bik = obj.optString("bik"),
    settlementAccount = obj.optString("settlementAccount"), correspondentAccount = obj.optString("correspondentAccount")
)

private fun loadWorkActs(context: Context): List<WorkAct> = try {
    val raw = securePreferences(context).getString(WORK_ACTS_KEY, "[]") ?: "[]"
    val array = JSONArray(raw)
    (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        WorkAct(
            id = item.getString("id"),
            number = item.getString("number"),
            actDate = LocalDate.parse(item.getString("actDate")),
            customerName = item.getString("customerName"),
            customerInn = item.optString("customerInn").takeIf { it.isNotBlank() },
            description = item.getString("description"),
            amount = MoneyAmount.fromKopecks(item.getLong("amountKopecks")),
            status = WorkActStatus.valueOf(item.getString("status")),
            linkedInvoiceId = item.optString("linkedInvoiceId").takeIf { it.isNotBlank() },
            customerAddress = item.optString("customerAddress").takeIf { it.isNotBlank() },
            sellerSnapshot = item.optJSONObject("sellerSnapshot")?.let(::ipRequisitesFromJson),
            lines = item.optJSONArray("lines")?.let { rows -> (0 until rows.length()).map { rowIndex ->
                rows.getJSONObject(rowIndex).let { row ->
                    InvoiceLine(row.getString("description"), BigDecimal(row.getString("quantity")),
                        row.getString("unit"), MoneyAmount.fromKopecks(row.getLong("unitPriceKopecks")))
                }
            } } ?: emptyList()
        ).also { it.validate() }
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось прочитать реестр актов", error) }

private fun loadDeliveryNotes(context: Context): List<GoodsDeliveryNote> = try {
    val raw = securePreferences(context).getString(DELIVERY_NOTES_KEY, "[]") ?: "[]"
    val array = JSONArray(raw)
    (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        GoodsDeliveryNote(
            id = item.getString("id"),
            number = item.getString("number"),
            documentDate = LocalDate.parse(item.getString("documentDate")),
            customerName = item.getString("customerName"),
            customerInn = item.optString("customerInn").takeIf { it.isNotBlank() },
            description = item.getString("description"),
            amount = MoneyAmount.fromKopecks(item.getLong("amountKopecks")),
            status = runCatching { DeliveryNoteStatus.valueOf(item.optString("status", "DRAFT")) }.getOrDefault(DeliveryNoteStatus.DRAFT),
            linkedInvoiceId = item.getString("linkedInvoiceId"),
            customerAddress = item.optString("customerAddress").takeIf { it.isNotBlank() },
            sellerSnapshot = item.optJSONObject("sellerSnapshot")?.let(::ipRequisitesFromJson),
            lines = (item.optJSONArray("lines") ?: JSONArray()).let { rows ->
                (0 until rows.length()).map { rowIndex ->
                    val row = rows.getJSONObject(rowIndex)
                    InvoiceLine(row.getString("description"), BigDecimal(row.getString("quantity")), row.getString("unit"), MoneyAmount.fromKopecks(row.getLong("unitPriceKopecks")))
                }
            }
        ).also { it.validate() }
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось прочитать реестр товарных накладных", error) }

private fun saveDeliveryNotes(context: Context, notes: List<GoodsDeliveryNote>) {
    val array = JSONArray()
    notes.forEach { note ->
        note.validate()
        array.put(JSONObject().apply {
            put("id", note.id); put("number", note.number); put("documentDate", note.documentDate.toString())
            put("customerName", note.customerName); put("customerInn", note.customerInn)
            put("description", note.description); put("amountKopecks", note.amount.kopecks)
            put("status", note.status.name); put("linkedInvoiceId", note.linkedInvoiceId)
            put("customerAddress", note.customerAddress); put("sellerSnapshot", note.sellerSnapshot?.let(::ipRequisitesToJson) ?: JSONObject.NULL)
            put("lines", JSONArray().apply { note.lines.forEach { line -> put(JSONObject().apply {
                put("description", line.description); put("quantity", line.quantity.toPlainString())
                put("unit", line.unit); put("unitPriceKopecks", line.unitPrice.kopecks)
            }) } })
        })
    }
    check(securePreferences(context).edit().putString(DELIVERY_NOTES_KEY, array.toString()).commit()) {
        "Не удалось сохранить товарные накладные"
    }
}

private fun saveWorkActs(context: Context, acts: List<WorkAct>) {
    val array = JSONArray()
    acts.forEach { act ->
        act.validate()
        array.put(JSONObject().apply {
            put("id", act.id); put("number", act.number); put("actDate", act.actDate.toString())
            put("customerName", act.customerName); put("customerInn", act.customerInn)
            put("description", act.description); put("amountKopecks", act.amount.kopecks)
            put("status", act.status.name); put("linkedInvoiceId", act.linkedInvoiceId)
            put("customerAddress", act.customerAddress); put("sellerSnapshot", act.sellerSnapshot?.let(::ipRequisitesToJson) ?: JSONObject.NULL)
            put("lines", JSONArray().apply { act.lines.forEach { line -> put(JSONObject().apply {
                put("description", line.description); put("quantity", line.quantity.toPlainString())
                put("unit", line.unit); put("unitPriceKopecks", line.unitPrice.kopecks)
            }) } })
        })
    }
    check(securePreferences(context).edit().putString(WORK_ACTS_KEY, array.toString()).commit()) { "Не удалось сохранить акты" }
}

private fun loadKudirEntries(context: Context): List<KudirEntry> = try {
    val raw = securePreferences(context).getString(KUDIR_KEY, "[]") ?: "[]"
    val array = JSONArray(raw)
    (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        KudirEntry(
            id = item.getString("id"),
            eventDate = LocalDate.parse(item.getString("eventDate")),
            type = KudirRecordType.valueOf(item.getString("type")),
            amount = MoneyAmount.fromKopecks(item.getLong("amountKopecks")),
            description = item.getString("description"),
            sourceOperationId = item.optString("sourceOperationId").takeIf { it.isNotBlank() },
            supportingDocument = item.optString("supportingDocument").takeIf { it.isNotBlank() },
            expenseStatus = runCatching { KudirExpenseStatus.valueOf(item.optString("expenseStatus", "NEEDS_REVIEW")) }
                .getOrDefault(KudirExpenseStatus.NEEDS_REVIEW)
        ).also { it.validate() }
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось безопасно прочитать КУДиР", error) }

private fun saveKudirEntries(context: Context, entries: List<KudirEntry>) {
    val array = JSONArray()
    entries.forEach { row ->
        array.put(JSONObject().apply {
            put("id", row.id); put("eventDate", row.eventDate.toString()); put("type", row.type.name)
            put("amountKopecks", row.amount.kopecks); put("description", row.description)
            put("sourceOperationId", row.sourceOperationId); put("supportingDocument", row.supportingDocument)
            put("expenseStatus", row.expenseStatus.name)
        })
    }
    check(securePreferences(context).edit().putString(KUDIR_KEY, array.toString()).commit()) { "Не удалось сохранить КУДиР" }
}

private data class InvoiceLineDraft(
    val id: String = java.util.UUID.randomUUID().toString(),
    val description: String = "",
    val quantity: String = "1",
    val unit: String = "шт.",
    val unitPrice: String = ""
)

@Composable
private fun SalesInvoicesScreen(
    invoices: List<SalesInvoice>,
    counterparties: List<Counterparty>,
    paymentOnly: Boolean,
    acts: List<WorkAct>,
    deliveryNotes: List<GoodsDeliveryNote>,
    onCreateAct: (SalesInvoice) -> Unit,
    onCreateDeliveryNote: (SalesInvoice) -> Unit,
    onAdd: (SalesInvoice) -> Unit,
    onUpdate: (SalesInvoice) -> Unit,
    onIssue: (String) -> Unit,
    onPaid: (String) -> Unit,
    onCancel: (String) -> Unit,
    onOpenKudir: () -> Unit,
    onPreviewPdf: (String) -> Unit,
    onPreviewActPdf: (String) -> Unit,
    onPreviewNotePdf: (String) -> Unit,
    onExportPdf: (String) -> Unit,
    onExportActPdf: (String) -> Unit,
    onExportNotePdf: (String) -> Unit,
    onConfirmShipment: (String, List<BigDecimal>) -> Unit,
    pdfMessage: String
) {
    var number by remember(invoices.size) { mutableStateOf(nextDocumentNumber(invoices.map { it.number })) }
    var recipient by remember { mutableStateOf("") }
    var inn by remember { mutableStateOf("") }
    var selectedCounterpartyId by remember { mutableStateOf<String?>(null) }
    var counterpartyMenuExpanded by remember { mutableStateOf(false) }
    var description by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("") }
    var invoiceLines by remember { mutableStateOf(listOf(InvoiceLineDraft())) }
    val calculatedLines = invoiceLines.mapNotNull { draft ->
        runCatching {
            require(draft.description.isNotBlank())
            val qty = BigDecimal(draft.quantity.trim().replace(',', '.'))
            require(qty > BigDecimal.ZERO && draft.unitPrice.isNotBlank())
            InvoiceLine(draft.description.trim(), qty, draft.unit, MoneyAmount.parseRubles(draft.unitPrice))
        }.getOrNull()
    }
    val calculatedTotalKopecks = calculatedLines.sumOf { it.total().kopecks }
    val allLinesValid = invoiceLines.isNotEmpty() && calculatedLines.size == invoiceLines.size
    var dueDate by remember { mutableStateOf("") }
    var itemType by remember { mutableStateOf(InvoiceItemType.SERVICE) }
    var error by remember { mutableStateOf("") }
    var invoiceSearch by remember { mutableStateOf("") }
    var invoiceFilter by remember { mutableStateOf("Все") }
    var editingInvoiceId by remember { mutableStateOf<String?>(null) }
    var openedInvoice by remember { mutableStateOf<SalesInvoice?>(null) }
    var editingShipment by remember { mutableStateOf<GoodsDeliveryNote?>(null) }
    var shipmentQuantities by remember { mutableStateOf(emptyList<String>()) }
    var shipmentError by remember { mutableStateOf("") }
    val unpaid = invoices.filter { it.status == InvoiceStatus.ISSUED }.sumOf { it.amount.kopecks }
    val visibleInvoices = invoices.filter { invoice ->
        val query = invoiceSearch.trim()
        val matchesQuery = query.isBlank() || listOf(invoice.number, invoice.recipientName, invoice.recipientInn.orEmpty(), invoice.description)
            .any { it.contains(query, ignoreCase = true) }
        val matchesStatus = when (invoiceFilter) {
            "Черновики" -> invoice.status == InvoiceStatus.DRAFT
            "Ожидают оплаты" -> invoice.status == InvoiceStatus.ISSUED
            "Оплачены" -> invoice.status == InvoiceStatus.PAID
            "Отменены" -> invoice.status == InvoiceStatus.CANCELLED
            else -> true
        }
        matchesQuery && matchesStatus && (!paymentOnly || invoice.status == InvoiceStatus.ISSUED)
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SectionTitle(if (paymentOnly) "Оплата выставленных счетов" else "Счета на оплату") }
        item { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Metric("Выставлено", invoices.count { it.status == InvoiceStatus.ISSUED }.toString(), Green, Modifier.weight(1f))
            Metric("Ожидается", formatMoney(unpaid) + " ₽", Ink, Modifier.weight(1f))
        } }
        if (pdfMessage.isNotBlank()) item { Text(pdfMessage, color = if (pdfMessage.startsWith("Ошибка")) MaterialTheme.colorScheme.error else Green, style = MaterialTheme.typography.bodySmall) }
        if (!paymentOnly) item { SectionTitle(if (editingInvoiceId == null) "Новый счёт" else "Редактирование счёта") }
        if (!paymentOnly) item { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = itemType == InvoiceItemType.SERVICE, onClick = { itemType = InvoiceItemType.SERVICE }, label = { Text("Услуга") })
            FilterChip(selected = itemType == InvoiceItemType.GOODS, onClick = { itemType = InvoiceItemType.GOODS }, label = { Text("Товар") })
        } }
        if (!paymentOnly) item { OutlinedTextField(number, { number = it.filter(Char::isDigit); error = "" }, label = { Text("Номер счёта") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        if (!paymentOnly) item {
            Box(Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = selectedCounterpartyId?.let { id -> counterparties.firstOrNull { it.id == id }?.name }.orEmpty()
                        .ifBlank { if (counterparties.isEmpty()) "Нет сохранённых контрагентов" else "Выбрать из сохранённых" },
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Контрагент из справочника") },
                    trailingIcon = { IconButton(onClick = { counterpartyMenuExpanded = true }) { Icon(Icons.Filled.Menu, contentDescription = "Выбрать контрагента") } },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Box(Modifier.matchParentSize().clickable { counterpartyMenuExpanded = true })
                DropdownMenu(
                    expanded = counterpartyMenuExpanded,
                    onDismissRequest = { counterpartyMenuExpanded = false },
                    modifier = Modifier.heightIn(max = 300.dp)
                ) {
                    if (counterparties.isEmpty()) {
                        DropdownMenuItem(text = { Text("Сначала добавьте контрагента в справочник") }, onClick = { counterpartyMenuExpanded = false })
                    } else {
                        DropdownMenuItem(text = { Text("Не выбирать") }, onClick = {
                            selectedCounterpartyId = null
                            counterpartyMenuExpanded = false
                        })
                        counterparties.sortedBy { it.name.lowercase() }.forEach { saved ->
                            DropdownMenuItem(
                                text = {
                                    Column {
                                        Text(saved.name, fontWeight = FontWeight.SemiBold)
                                        Text("ИНН ${saved.inn}", color = Muted, style = MaterialTheme.typography.labelSmall)
                                    }
                                },
                                onClick = {
                                    selectedCounterpartyId = saved.id
                                    recipient = saved.name
                                    inn = saved.inn
                                    error = ""
                                    counterpartyMenuExpanded = false
                                }
                            )
                        }
                    }
                }
            }
        }
        if (!paymentOnly) item { OutlinedTextField(recipient, { recipient = it; selectedCounterpartyId = null; error = "" }, label = { Text("Получатель / организация") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        if (!paymentOnly) item { OutlinedTextField(inn, { inn = it.filter(Char::isDigit).take(12); selectedCounterpartyId = null; error = "" }, label = { Text("ИНН получателя (необязательно)") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        if (!paymentOnly) item { OutlinedTextField(description, { description = it; error = "" }, label = { Text("За что выставлен счёт") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        if (!paymentOnly) item { SectionTitle("Позиции счёта") }
        if (!paymentOnly) {
            items(invoiceLines, key = { it.id }) { draft ->
                var unitMenuExpanded by remember(draft.id) { mutableStateOf(false) }
                Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Позиция " + (invoiceLines.indexOfFirst { it.id == draft.id } + 1), fontWeight = FontWeight.SemiBold)
                            if (invoiceLines.size > 1) TextButton(onClick = { invoiceLines = invoiceLines.filterNot { it.id == draft.id }; error = "" }) { Text("Удалить") }
                        }
                        OutlinedTextField(draft.description, { value -> invoiceLines = invoiceLines.map { if (it.id == draft.id) it.copy(description = value) else it }; error = "" }, label = { Text("Наименование позиции") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                            OutlinedTextField(draft.quantity, { value -> invoiceLines = invoiceLines.map { if (it.id == draft.id) it.copy(quantity = value.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }) else it }; error = "" }, label = { Text("Количество") }, modifier = Modifier.weight(1f), singleLine = true)
                            Box(Modifier.weight(1f)) {
                                OutlinedTextField(draft.unit, {}, readOnly = true, label = { Text("Ед. изм.") }, trailingIcon = { TextButton(onClick = { unitMenuExpanded = true }) { Text("⌄") } }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                                Box(Modifier.matchParentSize().clickable { unitMenuExpanded = true })
                                DropdownMenu(expanded = unitMenuExpanded, onDismissRequest = { unitMenuExpanded = false }) {
                                    listOf("шт.", "усл. ед.").forEach { option -> DropdownMenuItem(text = { Text(option) }, onClick = { invoiceLines = invoiceLines.map { if (it.id == draft.id) it.copy(unit = option) else it }; unitMenuExpanded = false }) }
                                }
                            }
                        }
                        OutlinedTextField(draft.unitPrice, { value -> invoiceLines = invoiceLines.map { if (it.id == draft.id) it.copy(unitPrice = value.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }) else it }; error = "" }, label = { Text("Цена за единицу, ₽") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                        val lineTotal = runCatching {
                            val qty = BigDecimal(draft.quantity.trim().replace(',', '.'))
                            require(qty > BigDecimal.ZERO && draft.unitPrice.isNotBlank())
                            InvoiceLine(draft.description, qty, draft.unit, MoneyAmount.parseRubles(draft.unitPrice)).total()
                        }.getOrNull()
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Сумма позиции", color = Muted)
                            Text(lineTotal?.let { formatMoney(it.kopecks) + " ₽" } ?: "—", fontWeight = FontWeight.Bold, color = Green)
                        }
                    }
                }
            }
        }
        if (!paymentOnly) item { OutlinedButton(onClick = { invoiceLines = invoiceLines + InvoiceLineDraft(); error = "" }, modifier = Modifier.fillMaxWidth()) { Text("+ Добавить строку") } }
        if (!paymentOnly) item {
            Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = AccentSoft)) {
                Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Итого по счёту", fontWeight = FontWeight.SemiBold, color = Ink)
                    Text(formatMoney(calculatedTotalKopecks) + " ₽", fontWeight = FontWeight.Bold, color = Green)
                }
            }
        }
        if (!paymentOnly) item { OutlinedTextField(description, { description = it; error = "" }, label = { Text("Общее описание / комментарий (необязательно)") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        if (!paymentOnly) item { OutlinedTextField(formatMoney(calculatedTotalKopecks), {}, readOnly = true, label = { Text("Итоговая сумма, ₽ (автоматически)") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        if (!paymentOnly) item { OutlinedTextField(dueDate, { dueDate = it; error = "" }, label = { Text("Срок оплаты (ГГГГ-ММ-ДД, необязательно)") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        if (!paymentOnly) item {
            Button(onClick = {
                try {
                    require(invoices.none { it.id != editingInvoiceId && it.number.equals(number.trim(), ignoreCase = true) }) {
                        "Счёт с таким номером уже существует"
                    }
                    require(allLinesValid) { "Заполните наименование, количество и цену для каждой позиции" }
                    require(calculatedTotalKopecks > 0L) { "Итог счёта должен быть больше нуля" }
                    val lineItems = calculatedLines
                    val previous = invoices.firstOrNull { it.id == editingInvoiceId }
                    // Existing status and payment link are retained when editing any saved invoice.
                    val invoice = SalesInvoice(
                        id = previous?.id ?: java.util.UUID.randomUUID().toString(),
                        number = number.trim(),
                        issueDate = previous?.issueDate ?: LocalDate.now(),
                        dueDate = dueDate.trim().takeIf { it.isNotBlank() }?.let(LocalDate::parse),
                        recipientName = recipient.trim(),
                        recipientInn = inn.trim().takeIf { it.isNotBlank() },
                        description = description.trim().ifBlank { lineItems.joinToString("; ") { it.description } },
                        amount = MoneyAmount.fromKopecks(calculatedTotalKopecks),
                        status = previous?.status ?: InvoiceStatus.DRAFT,
                        paidDate = previous?.paidDate,
                        linkedOperationId = previous?.linkedOperationId,
                        itemType = itemType,
                        lines = lineItems
                    )
                    invoice.validate()
                    if (previous == null) onAdd(invoice) else onUpdate(invoice)
                    editingInvoiceId = null
                    number = nextDocumentNumber((invoices.filterNot { it.id == invoice.id } + invoice).map { it.number })
                    recipient = ""; inn = ""; selectedCounterpartyId = null; description = ""; amount = ""; invoiceLines = listOf(InvoiceLineDraft()); dueDate = ""; error = ""
                } catch (e: Exception) { error = e.message ?: "Проверьте заполненные поля" }
            }, modifier = Modifier.fillMaxWidth()) { Text(if (editingInvoiceId == null) "Сохранить черновик" else "Сохранить изменения") }
        }
        if (!paymentOnly && error.isNotBlank()) item { Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        item { SectionTitle("Реестр счетов · ${invoices.size}") }
        if (invoices.isNotEmpty()) {
            item { OutlinedTextField(invoiceSearch, { invoiceSearch = it }, label = { Text("Поиск по номеру, получателю или ИНН") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
            item { LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Все", "Черновики", "Ожидают оплаты", "Оплачены", "Отменены").forEach { filter ->
                    item { FilterChip(selected = invoiceFilter == filter, onClick = { invoiceFilter = filter }, label = { Text(filter) }) }
                }
            } }
        }
        if (invoices.isEmpty()) item { EmptyState("Счетов пока нет", "Создайте черновик выше. После проверки его можно выставить и отметить оплату.") }
        else if (visibleInvoices.isEmpty()) item { EmptyState("Счета не найдены", "Измените запрос или статус фильтра.") }
        items(visibleInvoices.sortedByDescending { it.issueDate }, key = { it.id }) { invoice ->
            val statusText = when (invoice.status) {
                InvoiceStatus.DRAFT -> "Черновик"
                InvoiceStatus.ISSUED -> "Выставлен · ожидает оплаты"
                InvoiceStatus.PAID -> "Оплачен" + (invoice.paidDate?.let { " · $it" } ?: "")
                InvoiceStatus.CANCELLED -> "Отменён"
            }
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(16.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE6ECEF))) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(Modifier.weight(1f)) {
                            Text("Счёт ${invoice.number}", color = Ink, fontWeight = FontWeight.Bold)
                            Text(invoice.recipientName, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                        }
                        Text(formatMoney(invoice.amount.kopecks) + " ₽", color = Green, fontWeight = FontWeight.Bold)
                    }
                    Text((if (invoice.itemType == InvoiceItemType.SERVICE) "Услуга: " else "Товар: ") + invoice.description, color = Ink)
                    val generatedAct = acts.firstOrNull { it.linkedInvoiceId == invoice.id }
                    val generatedNote = deliveryNotes.firstOrNull { it.linkedInvoiceId == invoice.id }
                    when (invoice.itemType) {
                        InvoiceItemType.SERVICE -> if (generatedAct != null) {
                            Text("Акт выполненных работ №${generatedAct.number} · ${generatedAct.status.name}", color = Green, style = MaterialTheme.typography.bodySmall)
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                TextButton(onClick = { onPreviewActPdf(generatedAct.id) }) { Text("Открыть акт") }
                                TextButton(onClick = { onExportActPdf(generatedAct.id) }) { Text("Скачать PDF") }
                            }
                        }
                        InvoiceItemType.GOODS -> if (generatedNote != null) {
                            Text("Товарная накладная №${generatedNote.number} · ${if (generatedNote.status == DeliveryNoteStatus.DELIVERED) "Отгружено" else generatedNote.status.name}", color = Green, style = MaterialTheme.typography.bodySmall)
                            if (generatedNote.status == DeliveryNoteStatus.DRAFT && generatedNote.lines.isNotEmpty()) TextButton(onClick = {
                                editingShipment = generatedNote
                                shipmentQuantities = generatedNote.lines.map { it.quantity.stripTrailingZeros().toPlainString() }
                                shipmentError = ""
                            }) { Text("Указать фактическое количество") }
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                TextButton(onClick = { onPreviewNotePdf(generatedNote.id) }) { Text("Открыть накладную") }
                                TextButton(onClick = { onExportNotePdf(generatedNote.id) }) { Text("Скачать PDF") }
                            }
                        }
                    }
                    if (invoice.status != InvoiceStatus.CANCELLED) {
                        TextButton(onClick = { if (invoice.itemType == InvoiceItemType.SERVICE) onCreateAct(invoice) else onCreateDeliveryNote(invoice) }, enabled = generatedAct == null && generatedNote == null) {
                            Text(if (invoice.itemType == InvoiceItemType.SERVICE) "Создать акт по счёту" else "Создать товарную накладную")
                        }
                    }
                    Text("Дата: ${invoice.issueDate}" + (invoice.dueDate?.let { " · оплатить до $it" } ?: ""),
                        color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                    Text(statusText, color = if (invoice.status == InvoiceStatus.PAID) Green else Color(0xFF8A5A20),
                        style = MaterialTheme.typography.labelMedium)
                    when (invoice.status) {
                        InvoiceStatus.DRAFT -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { onIssue(invoice.id) }) { Text("Выставить") }
                            TextButton(onClick = { onCancel(invoice.id) }) { Text("Отменить") }
                        }
                        InvoiceStatus.ISSUED -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { onPaid(invoice.id) }) { Text("Отметить оплату") }
                            TextButton(onClick = { onCancel(invoice.id) }) { Text("Отменить") }
                        }
                        else -> Unit
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        TextButton(onClick = { onPreviewPdf(invoice.id) }) { Text("Открыть счёт") }
                        TextButton(onClick = { openedInvoice = invoice }) { Text("Изменить") }
                        TextButton(onClick = { onExportPdf(invoice.id) }) { Text("Скачать PDF") }
                    }
                }
            }
        }
        if (!paymentOnly) item { InfoCard("КУДиР", "Рабочая книга доходов и расходов", "Открыть") { onOpenKudir() } }
        item { Text("Это внутренний реестр счетов. При отметке оплаты ФИНИП создаёт связанную доходную операцию и запись в рабочей КУДиР. Это не подтверждение поступления из банка: сверку выписки нужно выполнить отдельно. PDF-шаблон пока не является юридически проверенной формой.",
            color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
    }
    editingShipment?.let { note ->
        AlertDialog(
            onDismissRequest = { editingShipment = null },
            title = { Text("Фактическая отгрузка · №${note.number}") },
            text = {
                Column(Modifier.heightIn(max = 420.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Укажите фактическое количество по каждой позиции. Цена и наименование останутся из исходного счёта.", color = Muted)
                    note.lines.forEachIndexed { index, line ->
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(line.description, fontWeight = FontWeight.SemiBold)
                            Text("По счёту: ${line.quantity.stripTrailingZeros().toPlainString()} ${line.unit}", color = Muted, style = MaterialTheme.typography.bodySmall)
                            OutlinedTextField(value = shipmentQuantities.getOrElse(index) { "" }, onValueChange = { value -> shipmentQuantities = shipmentQuantities.toMutableList().also { it[index] = value } }, label = { Text("Фактически отгружено") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                        }
                    }
                    if (shipmentError.isNotBlank()) Text(shipmentError, color = MaterialTheme.colorScheme.error)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    val parsed = runCatching {
                        require(shipmentQuantities.size == note.lines.size) { "Заполните количество по всем позициям" }
                        shipmentQuantities.map { BigDecimal(it.trim().replace(',', '.')) }
                    }
                    parsed.onSuccess { quantities ->
                        runCatching { onConfirmShipment(note.id, quantities) }
                            .onSuccess { editingShipment = null }
                            .onFailure { shipmentError = it.message ?: "Не удалось подтвердить отгрузку" }
                    }.onFailure { shipmentError = it.message ?: "Проверьте фактическое количество" }
                }) { Text("Подтвердить отгрузку") }
            },
            dismissButton = { TextButton(onClick = { editingShipment = null }) { Text("Отмена") } }
        )
    }
    openedInvoice?.let { invoice ->
        AlertDialog(
            onDismissRequest = { openedInvoice = null },
            title = { Text("Данные счёта №${invoice.number}") },
            text = {
                Column(Modifier.heightIn(max = 480.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Text("Получатель: ${invoice.recipientName}", fontWeight = FontWeight.SemiBold)
                    invoice.recipientInn?.let { Text("ИНН: $it", color = Muted) }
                    Text("Дата: ${invoice.issueDate}" + (invoice.dueDate?.let { " · оплатить до $it" } ?: ""), color = Muted)
                    Text("Статус: " + when(invoice.status) {
                        InvoiceStatus.DRAFT -> "Черновик"
                        InvoiceStatus.ISSUED -> "Выставлен"
                        InvoiceStatus.PAID -> "Оплачен"
                        InvoiceStatus.CANCELLED -> "Отменён"
                    }, color = Green, fontWeight = FontWeight.SemiBold)
                    Divider()
                    Text("Позиции счёта", fontWeight = FontWeight.Bold)
                    if (invoice.lines.isNotEmpty()) invoice.lines.forEachIndexed { index, line ->
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("${index + 1}. ${line.description}", fontWeight = FontWeight.SemiBold)
                            Text("${line.quantity.stripTrailingZeros().toPlainString()} ${line.unit} × ${formatMoney(line.unitPrice.kopecks)} ₽ = ${formatMoney(line.total().kopecks)} ₽", color = Muted)
                        }
                    } else Text(invoice.description)
                    Divider()
                    Text("ИТОГО: ${formatMoney(invoice.amount.kopecks)} ₽", fontWeight = FontWeight.ExtraBold, color = Green)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    number = invoice.number
                    recipient = invoice.recipientName
                    inn = invoice.recipientInn.orEmpty()
                    selectedCounterpartyId = counterparties.firstOrNull { it.inn == invoice.recipientInn }?.id
                    description = invoice.description
                    dueDate = invoice.dueDate?.toString().orEmpty()
                    itemType = invoice.itemType
                    invoiceLines = if (invoice.lines.isEmpty()) listOf(InvoiceLineDraft(description = invoice.description, quantity = "1", unitPrice = BigDecimal.valueOf(invoice.amount.kopecks, 2).toPlainString())) else invoice.lines.map { line ->
                        InvoiceLineDraft(description = line.description, quantity = line.quantity.stripTrailingZeros().toPlainString(), unit = line.unit, unitPrice = BigDecimal.valueOf(line.unitPrice.kopecks, 2).toPlainString())
                    }
                    editingInvoiceId = invoice.id
                    openedInvoice = null
                    error = ""
                }) { Text("Редактировать") }
            },
            dismissButton = { TextButton(onClick = { openedInvoice = null }) { Text("Закрыть") } }
        )
    }

}

@Composable
private fun KudirScreen(
    entries: List<KudirEntry>,
    onExport: () -> Unit,
    exportMessage: String,
    onAttachDocument: (String) -> Unit,
    onExpenseStatusChange: (String, KudirExpenseStatus) -> Unit
) {
    val income = entries.filter { it.type == KudirRecordType.INCOME }.sumOf { it.amount.kopecks }
    val eligibleExpenses = entries.filter {
        it.type == KudirRecordType.EXPENSE && it.expenseStatus == KudirExpenseStatus.ELIGIBLE
    }.sumOf { it.amount.kopecks }
    val needsReview = entries.count {
        it.type == KudirRecordType.EXPENSE && it.expenseStatus == KudirExpenseStatus.NEEDS_REVIEW
    }
    var kudirSearch by remember { mutableStateOf("") }
    var kudirFilter by remember { mutableStateOf("Все") }
    val visibleRows = entries.filter { row ->
        val query = kudirSearch.trim()
        val matchesQuery = query.isBlank() || row.description.contains(query, ignoreCase = true) || row.eventDate.toString().contains(query)
        val matchesFilter = when (kudirFilter) {
            "Доходы" -> row.type == KudirRecordType.INCOME
            "Расходы" -> row.type == KudirRecordType.EXPENSE
            "Требуют проверки" -> row.type == KudirRecordType.EXPENSE && row.expenseStatus == KudirExpenseStatus.NEEDS_REVIEW
            else -> true
        }
        matchesQuery && matchesFilter
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SectionTitle("Книга учёта доходов и расходов") }
        item {
            OutlinedButton(onClick = onExport, modifier = Modifier.fillMaxWidth()) {
                Text("Экспортировать книгу в CSV")
            }
        }
        if (exportMessage.isNotBlank()) item {
            Text(exportMessage, color = if (exportMessage.startsWith("Ошибка")) MaterialTheme.colorScheme.error else Green,
                style = MaterialTheme.typography.bodySmall)
        }
        item {
            Text("Записи создаются из подтверждённых операций. Расходы не уменьшают налоговую базу, пока вы не проверите документы и право на учёт.",
                color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Metric("Доходы", formatMoney(income) + " ₽", Green, Modifier.weight(1f))
                Metric("Расходы учтены", formatMoney(eligibleExpenses) + " ₽", Ink, Modifier.weight(1f))
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF5E8))) {
                Column(Modifier.fillMaxWidth().padding(14.dp)) {
                    Text("Требуют проверки: " + needsReview, color = Ink, fontWeight = FontWeight.Bold)
                    Text("Приложите первичный документ и только после проверки отметьте расход как признанный.",
                        color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        item { SectionTitle("Записи книги · ${entries.size}") }
        if (entries.isNotEmpty()) {
            item { OutlinedTextField(kudirSearch, { kudirSearch = it }, label = { Text("Поиск по описанию или дате") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
            item { LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Все", "Доходы", "Расходы", "Требуют проверки").forEach { filter ->
                    item { FilterChip(selected = kudirFilter == filter, onClick = { kudirFilter = filter }, label = { Text(filter) }) }
                }
            } }
        }
        if (entries.isEmpty()) item { EmptyState("Книга пока пуста", "Добавьте и подтвердите операции — они появятся здесь автоматически.") }
        else if (visibleRows.isEmpty()) item { EmptyState("Записи не найдены", "Измените запрос или фильтр.") }
        items(visibleRows.sortedByDescending { it.eventDate }, key = { it.id }) { row ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(16.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE6ECEF))) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(Modifier.weight(1f)) {
                            Text(row.description, color = Ink, fontWeight = FontWeight.SemiBold)
                            Text(row.eventDate.toString() + " · " + if (row.type == KudirRecordType.INCOME) "Доход" else "Расход",
                                color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                        }
                        Text((if (row.type == KudirRecordType.INCOME) "+" else "−") + formatMoney(row.amount.kopecks) + " ₽",
                            color = if (row.type == KudirRecordType.INCOME) Green else Color(0xFFB85A45), fontWeight = FontWeight.Bold)
                    }
                    if (row.type == KudirRecordType.EXPENSE) {
                        val statusLabel = when (row.expenseStatus) {
                            KudirExpenseStatus.NEEDS_REVIEW -> "Требует проверки"
                            KudirExpenseStatus.ELIGIBLE -> "Признан расходом"
                            KudirExpenseStatus.INELIGIBLE -> "Не принимается к учёту"
                        }
                        Text(statusLabel, color = if (row.expenseStatus == KudirExpenseStatus.ELIGIBLE) Green else Color(0xFF8A5A20),
                            style = MaterialTheme.typography.labelMedium)
                        Text(if (row.supportingDocument.isNullOrBlank()) "Подтверждающий документ не приложен"
                            else "Документ прикреплён: " + row.supportingDocument.substringAfterLast('/').take(48),
                            color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(onClick = { onAttachDocument(row.id) }, modifier = Modifier.fillMaxWidth()) {
                            Text(if (row.supportingDocument.isNullOrBlank()) "Прикрепить документ" else "Заменить документ")
                        }
                        if (row.expenseStatus != KudirExpenseStatus.ELIGIBLE) {
                            Button(onClick = { onExpenseStatusChange(row.id, KudirExpenseStatus.ELIGIBLE) },
                                enabled = !row.supportingDocument.isNullOrBlank(), modifier = Modifier.fillMaxWidth()) {
                                Text("Подтвердить расход")
                            }
                        } else {
                            TextButton(onClick = { onExpenseStatusChange(row.id, KudirExpenseStatus.NEEDS_REVIEW) }) {
                                Text("Вернуть на проверку")
                            }
                        }
                        if (row.expenseStatus != KudirExpenseStatus.INELIGIBLE) {
                            TextButton(onClick = { onExpenseStatusChange(row.id, KudirExpenseStatus.INELIGIBLE) }) {
                                Text("Не принимать к учёту")
                            }
                        } else {
                            TextButton(onClick = { onExpenseStatusChange(row.id, KudirExpenseStatus.NEEDS_REVIEW) }) {
                                Text("Пересмотреть решение")
                            }
                        }
                    } else {
                        Text("Доход из подтверждённой операции", color = Color(0xFF65758B), style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
        item {
            Text("Это рабочий регистр, а не готовая официальная книга или декларация. Перед сдачей отчётности проверьте применимые нормы и первичные документы.",
                color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
        }
    }
}


private suspend fun findDadataParty(apiKey: String, inn: String): DadataParty? =
    kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        require(inn.matches(Regex("^(?:\\d{10}|\\d{12})$"))) { "Некорректный ИНН" }
        require(apiKey.isNotBlank()) { "Не задан API-ключ DaData" }
        val connection = java.net.URL("https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById/party")
            .openConnection() as java.net.HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 12_000
            connection.readTimeout = 12_000
            connection.doOutput = true
            connection.setRequestProperty("Authorization", "Token $apiKey")
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Accept", "application/json")
            connection.outputStream.use { it.write(JSONObject().put("query", inn).put("count", 1).put("branch_type", "MAIN").toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (status !in 200..299) {
                val message = when (status) {
                    401, 403 -> "DaData отклонила API-ключ или доступ к методу (HTTP $status)"
                    429 -> "Превышен лимит запросов DaData (HTTP 429)"
                    else -> "Ошибка DaData (HTTP $status)"
                }
                throw IllegalStateException(message)
            }
            val suggestions = JSONObject(body).optJSONArray("suggestions") ?: JSONArray()
            if (suggestions.length() == 0) return@withContext null
            val suggestion = suggestions.getJSONObject(0)
            val data = suggestion.optJSONObject("data") ?: JSONObject()
            val nameData = data.optJSONObject("name") ?: JSONObject()
            val name = sequenceOf(
                nameData.optString("full_with_opf"),
                nameData.optString("short_with_opf"),
                nameData.optString("full"),
                suggestion.optString("value")
            ).firstOrNull { it.isNotBlank() } ?: throw IllegalStateException("DaData вернула запись без названия")
            val addressData = data.optJSONObject("address") ?: JSONObject()
            DadataParty(
                name = name,
                address = addressData.optString("value").takeIf(String::isNotBlank),
                region = com.finar.app.domain.RussianTaxRegions.fromDaData(
                    addressData.optJSONObject("data")?.let { addressDataFields ->
                        addressDataFields.optString("region").takeIf(String::isNotBlank)
                            ?: addressDataFields.optString("region_with_type").takeIf(String::isNotBlank)
                    },
                    addressData.optJSONObject("data")?.optString("region_type_full")?.takeIf(String::isNotBlank)
                ),
                municipality = sequenceOf("city_with_type", "settlement_with_type", "area_with_type")
                    .mapNotNull { addressData.optJSONObject("data")?.optString(it)?.takeIf(String::isNotBlank) }
                    .firstOrNull(),
                okved = data.optString("okved").takeIf(String::isNotBlank),
                kpp = data.optString("kpp").takeIf(String::isNotBlank),
                ogrn = data.optString("ogrn").takeIf(String::isNotBlank),
                entityType = data.optString("type").takeIf(String::isNotBlank),
                registrationState = data.optJSONObject("state")?.optString("status")?.takeIf(String::isNotBlank),
                registrationDate = data.optJSONObject("state")?.optString("registration_date")?.takeIf { it.isNotBlank() && it != "0" },
                liquidationDate = data.optJSONObject("state")?.optString("liquidation_date")?.takeIf { it.isNotBlank() && it != "0" }
            )
        } finally {
            connection.disconnect()
        }
    }

private data class DadataParty(
    val name: String,
    val address: String?,
    val kpp: String?,
    val ogrn: String?,
    val entityType: String?,
    val region: String?,
    val municipality: String?,
    val okved: String?,
    val registrationState: String?,
    val registrationDate: String?,
    val liquidationDate: String?
)

private fun isValidRussianInn(inn: String): Boolean {
    if (!inn.matches(Regex("^(?:\\d{10}|\\d{12})$"))) return false
    val digits = inn.map { it.digitToInt() }
    fun checksum(weights: List<Int>): Int =
        (weights.indices.sumOf { weights[it] * digits[it] } % 11) % 10
    return if (inn.length == 10) {
        checksum(listOf(2, 4, 10, 3, 5, 9, 4, 6, 8)) == digits[9]
    } else {
        checksum(listOf(7, 2, 4, 10, 3, 5, 9, 4, 6, 8)) == digits[10] &&
            checksum(listOf(3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8)) == digits[11]
    }
}

private fun isValidRussianBankAccount(bik: String, account: String): Boolean {
    if (!bik.matches(Regex("\\d{9}")) || !account.matches(Regex("\\d{20}"))) return false
    val controlDigits = bik.takeLast(3) + account
    val weights = intArrayOf(7, 1, 3)
    val checksum = controlDigits.mapIndexed { index, char ->
        char.digitToInt() * weights[index % weights.size]
    }.sum() % 10
    return checksum == 0
}

private fun registrationStateLabel(state: String?): String = when (state?.uppercase()) {
    "ACTIVE" -> "Действующая организация"
    "LIQUIDATING" -> "В процессе ликвидации"
    "LIQUIDATED" -> "Ликвидирована"
    "BANKRUPT" -> "Банкротство"
    "REORGANIZING" -> "В процессе реорганизации"
    else -> "Статус не определён по данным сервиса"
}

private fun loadCounterparties(context: Context): List<Counterparty> = try {
    val a = JSONArray(securePreferences(context).getString(COUNTERPARTIES_KEY, "[]") ?: "[]")
    (0 until a.length()).map { i -> a.getJSONObject(i).let {
        Counterparty(
            it.getString("id"), it.getString("inn"), it.getString("name"),
            it.optString("address").takeIf(String::isNotBlank),
            it.optString("kpp").takeIf(String::isNotBlank),
            it.optString("ogrn").takeIf(String::isNotBlank),
            it.optString("entityType").takeIf(String::isNotBlank),
            it.optString("region").takeIf(String::isNotBlank),
            it.optString("okved").takeIf(String::isNotBlank),
            it.optString("bankName").takeIf(String::isNotBlank),
            it.optString("bik").takeIf(String::isNotBlank),
            it.optString("bankAccount").takeIf(String::isNotBlank),
            it.optString("correspondentAccount").takeIf(String::isNotBlank)
        )
    } }
} catch (error: Exception) { throw IllegalStateException("Не удалось безопасно прочитать данные ФИНИП", error) }
private fun saveCounterparties(context: Context, values: List<Counterparty>) {
    val a = JSONArray(); values.forEach { v -> a.put(JSONObject().apply {
        put("id", v.id); put("inn", v.inn); put("name", v.name)
        put("address", v.address); put("kpp", v.kpp); put("ogrn", v.ogrn); put("entityType", v.entityType)
        put("region", v.region); put("okved", v.okved)
        put("bankName", v.bankName); put("bik", v.bik); put("bankAccount", v.bankAccount)
        put("correspondentAccount", v.correspondentAccount)
    }) }
    check(securePreferences(context).edit().putString(COUNTERPARTIES_KEY, a.toString()).commit()) {
        "Не удалось записать список контрагентов в защищённое хранилище"
    }
}
private fun loadAccounts(context: Context): List<BankAccount> = try {
    val a = JSONArray(securePreferences(context).getString(ACCOUNTS_KEY, "[]") ?: "[]")
    (0 until a.length()).map { i -> a.getJSONObject(i).let { BankAccount(it.getString("id"), it.getString("title"), it.getString("bank")) } }
} catch (error: Exception) { throw IllegalStateException("Не удалось безопасно прочитать данные ФИНИП", error) }
private fun saveAccounts(context: Context, values: List<BankAccount>) {
    val a = JSONArray(); values.forEach { v -> a.put(JSONObject().apply { put("id", v.id); put("title", v.title); put("bank", v.bank) }) }
    securePreferences(context).edit().putString(ACCOUNTS_KEY, a.toString()).apply()
}
private fun nextDocumentNumber(existing: List<String>): String {
    val maxNumber = existing.mapNotNull { value ->
        Regex("(\\d+)\\s*$").find(value.trim())?.groupValues?.get(1)?.toLongOrNull()
    }.maxOrNull() ?: 0L
    return (maxNumber + 1L).toString()
}

private fun formatMoney(kopecks: Long): String = DecimalFormat("#,##0.00").format(BigDecimal.valueOf(kopecks, 2))



@Composable
private fun CounterpartiesScreen(
    context: Context,
    counterparties: List<Counterparty>,
    onSave: (String, String, String?, String?, String?, String?, String?, String?, String?, String?, String?, String?, String?) -> String,
    notice: String,
    onDelete: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var inn by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var kpp by remember { mutableStateOf("") }
    var ogrn by remember { mutableStateOf("") }
    var entityType by remember { mutableStateOf("") }
    var region by remember { mutableStateOf("") }
    var okved by remember { mutableStateOf("") }
    var bankName by remember { mutableStateOf("") }
    var bik by remember { mutableStateOf("") }
    var bankAccount by remember { mutableStateOf("") }
    var correspondentAccount by remember { mutableStateOf("") }
    var editingId by remember { mutableStateOf<String?>(null) }
    var apiKey by remember { mutableStateOf(securePreferences(context).getString(DADATA_API_KEY_PREF, "") ?: "") }
    var keySaved by remember { mutableStateOf(apiKey.isNotBlank()) }
    var searching by remember { mutableStateOf(false) }
    var verifiedState by remember { mutableStateOf<String?>(null) }
    var verifiedRegistrationDate by remember { mutableStateOf<String?>(null) }
    var verifiedLiquidationDate by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf("") }
    var keyMessage by remember { mutableStateOf("") }
    var counterpartySearch by remember { mutableStateOf("") }
    val visibleCounterparties = counterparties.filter { person ->
        val query = counterpartySearch.trim()
        query.isBlank() || listOf(person.name, person.inn, person.address.orEmpty(), person.kpp.orEmpty(), person.region.orEmpty(), person.okved.orEmpty())
            .any { it.contains(query, ignoreCase = true) }
    }
    val regionalTaxInfo = com.finar.app.domain.RegionalUsnRateReference.find(region)
    val bankCheckMessage = when {
        bik.isBlank() && bankAccount.isBlank() && correspondentAccount.isBlank() -> "Банковские реквизиты можно добавить сейчас или позже"
        bik.length != 9 -> "БИК должен содержать 9 цифр"
        bankAccount.length != 20 -> "Расчётный счёт должен содержать 20 цифр"
        !isValidRussianBankAccount(bik, bankAccount) -> "Проверьте контрольную сумму расчётного счёта"
        correspondentAccount.isNotBlank() && correspondentAccount.length != 20 -> "Корреспондентский счёт должен содержать 20 цифр"
        correspondentAccount.isNotBlank() && !isValidRussianBankAccount(bik, correspondentAccount) -> "Проверьте контрольную сумму корреспондентского счёта"
        else -> "Формат и контрольные суммы реквизитов прошли проверку"
    }
    val bankCheckPassed = bankCheckMessage.startsWith("Формат")
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SectionTitle("Контрагенты") }
        item { Text("Введи ИНН и получи реквизиты из DaData. Проверь данные перед сохранением.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
        item { OutlinedTextField(apiKey, { apiKey = it; keySaved = false; keyMessage = "" },
            label = { Text("API-ключ DaData") }, modifier = Modifier.fillMaxWidth(), singleLine = true,
            visualTransformation = PasswordVisualTransformation()) }
        item {
            OutlinedButton(onClick = {
                val value = apiKey.trim()
                if (value.length < 20) keyMessage = "Проверьте API-ключ DaData"
                else {
                    securePreferences(context).edit().putString(DADATA_API_KEY_PREF, value).apply()
                    apiKey = value; keySaved = true; keyMessage = "Ключ сохранён в зашифрованном хранилище устройства"
                }
            }, modifier = Modifier.fillMaxWidth()) { Text(if (keySaved) "Обновить API-ключ" else "Сохранить API-ключ") }
        }
        if (keyMessage.isNotBlank()) item { Text(keyMessage, color = if (keySaved) Green else MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        item { OutlinedTextField(inn, {
            inn = it.filter(Char::isDigit).take(12)
            message = ""
            verifiedState = null
            verifiedRegistrationDate = null
            verifiedLiquidationDate = null
        }, label = { Text("ИНН (10 или 12 цифр)") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item {
            Button(onClick = {
                when {
                    inn.length != 10 && inn.length != 12 -> message = "Укажите ИНН из 10 или 12 цифр"
                    !isValidRussianInn(inn) -> message = "ИНН не прошёл проверку контрольных цифр. Проверьте ввод."
                    !keySaved || securePreferences(context).getString(DADATA_API_KEY_PREF, null).isNullOrBlank() -> message = "Сначала сохраните API-ключ DaData"
                    else -> {
                        searching = true; message = "Ищем организацию…"
                        scope.launch {
                            val result = runCatching { findDadataParty(apiKey.trim(), inn) }
                            result.onSuccess { party ->
                                if (party == null) message = "По этому ИНН ничего не найдено"
                                else {
                                    name = party.name
                                    address = party.address.orEmpty()
                                    kpp = party.kpp.orEmpty()
                                    ogrn = party.ogrn.orEmpty()
                                    entityType = party.entityType.orEmpty()
                                    region = party.region.orEmpty()
                                    okved = party.okved.orEmpty()
                                    verifiedState = party.registrationState
                                    verifiedRegistrationDate = party.registrationDate
                                    verifiedLiquidationDate = party.liquidationDate
                                    message = "Проверка выполнена по DaData. Сверьте реквизиты перед сохранением."
                                }
                            }.onFailure { error ->
                                message = when (error) {
                                    is java.net.SocketTimeoutException -> "DaData не ответила вовремя. Повторите попытку."
                                    else -> error.message ?: "Не удалось получить данные DaData"
                                }
                            }
                            searching = false
                        }
                    }
                }
            }, enabled = !searching, modifier = Modifier.fillMaxWidth()) {
                if (searching) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                else Text("Найти и заполнить по ИНН")
            }
        }
        if (message.isNotBlank()) item { Text(message, color = if (verifiedState != null) Green else Ink, style = MaterialTheme.typography.bodySmall) }
        if (verifiedState != null) item {
            val stateLabel = registrationStateLabel(verifiedState)
            val inactive = verifiedState in listOf("LIQUIDATED", "BANKRUPT")
            Card(
                colors = CardDefaults.cardColors(containerColor = if (inactive) Color(0xFFFFF0EC) else AccentSoft),
                shape = RoundedCornerShape(16.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, if (inactive) Color(0xFFF2C4B8) else BorderSoft)
            ) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text("Результат проверки", color = Ink, fontWeight = FontWeight.Bold)
                    Text(stateLabel, color = if (inactive) Color(0xFFB54732) else Green, fontWeight = FontWeight.SemiBold)
                    verifiedRegistrationDate?.let { Text("Регистрация: ${java.time.Instant.ofEpochMilli(it.toLongOrNull() ?: 0L).atZone(java.time.ZoneId.systemDefault()).toLocalDate()}", color = Muted, style = MaterialTheme.typography.bodySmall) }
                    verifiedLiquidationDate?.let { Text("Дата прекращения: ${java.time.Instant.ofEpochMilli(it.toLongOrNull() ?: 0L).atZone(java.time.ZoneId.systemDefault()).toLocalDate()}", color = Color(0xFFB54732), style = MaterialTheme.typography.bodySmall) }
                    Text("Источник: DaData. Это справочная проверка статуса, а не юридическое заключение.", color = Muted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        item { OutlinedTextField(name, { name = it }, label = { Text("Название организации / ФИО ИП") }, modifier = Modifier.fillMaxWidth()) }
        item { OutlinedTextField(address, { address = it }, label = { Text("Юридический адрес") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { OutlinedTextField(region, { region = it }, label = { Text("Регион регистрации") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(okved, { okved = it }, label = { Text("Основной ОКВЭД") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        if (region.isNotBlank()) item {
            val rates = regionalTaxInfo
            Text(
                if (rates == null) "Регион контрагента сохранён. Налоговый профиль вашего ИП не меняется."
                else "Справка по УСН региона: «Доходы» — " +
                    (rates.incomeRates.takeIf { it.isNotEmpty() }?.joinToString("%, ", postfix = "%") ?: "отдельная льготная ставка не указана") +
                    "; «Доходы минус расходы» — " +
                    (rates.incomeMinusExpensesRates.takeIf { it.isNotEmpty() }?.joinToString("%, ", postfix = "%") ?: "отдельная льготная ставка не указана") +
                    ". Это справочная информация о регионе контрагента, она не меняет налоговый расчёт вашего ИП.",
                color = Muted, style = MaterialTheme.typography.bodySmall
            )
        }
        item { OutlinedTextField(kpp, { kpp = it.filter(Char::isDigit).take(9) }, label = { Text("КПП") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(ogrn, { ogrn = it.filter(Char::isDigit).take(15) }, label = { Text("ОГРН / ОГРНИП") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { SectionTitle("Банковские реквизиты (необязательно)") }
        item { OutlinedTextField(bankName, { bankName = it }, label = { Text("Банк получателя") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(bik, { bik = it.filter(Char::isDigit).take(9) }, label = { Text("БИК · 9 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(bankAccount, { bankAccount = it.filter(Char::isDigit).take(20) }, label = { Text("Расчётный счёт · 20 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(correspondentAccount, { correspondentAccount = it.filter(Char::isDigit).take(20) }, label = { Text("Корреспондентский счёт · 20 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item {
            Surface(color = if (bankCheckPassed) Color(0xFFE8F5EF) else Color(0xFFFFF5E8), shape = RoundedCornerShape(12.dp)) {
                Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Text(if (bankCheckPassed) "✓" else "i", color = if (bankCheckPassed) Green else Color(0xFF9A6715), fontWeight = FontWeight.Bold)
                    Text(bankCheckMessage, color = Ink, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        item { Text("Проверка контролирует формат и контрольную сумму счёта. Она не подтверждает владельца счёта или актуальность банковских реквизитов.", color = Muted, style = MaterialTheme.typography.bodySmall) }
        item { Button(onClick = {
            message = onSave(inn.trim(), name.trim(), address.trim().takeIf(String::isNotBlank),
                kpp.trim().takeIf(String::isNotBlank), ogrn.trim().takeIf(String::isNotBlank),
                entityType.takeIf(String::isNotBlank), region.trim().takeIf(String::isNotBlank),
                okved.trim().takeIf(String::isNotBlank), bankName.trim().takeIf(String::isNotBlank),
                bik.trim().takeIf(String::isNotBlank), bankAccount.trim().takeIf(String::isNotBlank),
                correspondentAccount.trim().takeIf(String::isNotBlank), editingId)
            if (message == "Контрагент сохранён") {
                inn = ""; name = ""; address = ""; kpp = ""; ogrn = ""; entityType = ""; region = ""; okved = ""
                bankName = ""; bik = ""; bankAccount = ""; correspondentAccount = ""; editingId = null
            }
        }, modifier = Modifier.fillMaxWidth()) { Text(if (editingId == null) "Сохранить контрагента" else "Сохранить изменения") } }
        if (editingId != null) item { OutlinedButton(onClick = {
            editingId = null; inn = ""; name = ""; address = ""; kpp = ""; ogrn = ""; entityType = ""; region = ""; okved = ""
            bankName = ""; bik = ""; bankAccount = ""; correspondentAccount = ""; message = "Редактирование отменено"
        }, modifier = Modifier.fillMaxWidth()) { Text("Отменить редактирование") } }
        if (notice.isNotBlank()) item { Text(notice, color = Ink) }
        item { SectionTitle("Сохранённые контрагенты · ${counterparties.size}") }
        if (counterparties.isNotEmpty()) item { OutlinedTextField(
            value = counterpartySearch, onValueChange = { counterpartySearch = it },
            label = { Text("Поиск по названию, ИНН или адресу") },
            modifier = Modifier.fillMaxWidth(), singleLine = true
        ) }
        if (counterparties.isEmpty()) item { EmptyState("Список пуст", "Добавьте первого контрагента.") }
        else if (visibleCounterparties.isEmpty()) item { EmptyState("Контрагенты не найдены", "Проверьте написание или ИНН.") }
        items(visibleCounterparties, key = { it.id }) { person ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(person.name, color = Ink, fontWeight = FontWeight.SemiBold)
                        Text("ИНН: " + person.inn + (person.entityType?.let { " · " + if (it == "INDIVIDUAL") "ИП" else "Организация" } ?: ""),
                            color = Color.Gray, style = MaterialTheme.typography.bodySmall)
                        person.kpp?.let { Text("КПП: $it", color = Color.Gray, style = MaterialTheme.typography.bodySmall) }
                        person.ogrn?.let { Text("ОГРН: $it", color = Color.Gray, style = MaterialTheme.typography.bodySmall) }
                        person.bankName?.let { Text("Банк: $it", color = Muted, style = MaterialTheme.typography.bodySmall) }
                        person.bik?.let { Text("БИК: $it", color = Muted, style = MaterialTheme.typography.bodySmall) }
                        person.bankAccount?.let { Text("Счёт: $it", color = Muted, style = MaterialTheme.typography.bodySmall) }
                        person.correspondentAccount?.let { Text("Корр. счёт: $it", color = Muted, style = MaterialTheme.typography.bodySmall) }
                        person.address?.let { Text(it, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
                        person.region?.let { Text("Регион: $it", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
                        person.okved?.let { Text("ОКВЭД: $it", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
                    }
                    Column(horizontalAlignment = androidx.compose.ui.Alignment.End) {
                        TextButton(onClick = {
                            editingId = person.id; inn = person.inn; name = person.name
                            address = person.address.orEmpty(); kpp = person.kpp.orEmpty(); ogrn = person.ogrn.orEmpty()
                            entityType = person.entityType.orEmpty(); region = person.region.orEmpty(); okved = person.okved.orEmpty()
                            bankName = person.bankName.orEmpty(); bik = person.bik.orEmpty()
                            bankAccount = person.bankAccount.orEmpty(); correspondentAccount = person.correspondentAccount.orEmpty()
                            verifiedState = null; message = "Редактирование: ${person.name}"
                        }) { Text("Изменить") }
                        TextButton(onClick = { onDelete(person.id) }) { Text("Удалить") }
                    }
                }
            }
        }
        item { Text("Ключ хранится в зашифрованном хранилище приложения. Прямой вызов DaData из мобильного приложения означает, что технически ключ может быть извлечён с устройства; для публичного релиза лучше перенести запросы на собственный сервер.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
private fun IpRequisitesScreen(context: Context) {
    var details by remember { mutableStateOf(loadIpRequisites(context)) }
    var saved by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    var lookingUp by remember { mutableStateOf(false) }
    var lookupMessage by remember { mutableStateOf("") }
    fun update(next: IpRequisites) { details = next; saved = false; error = "" }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SectionTitle("Реквизиты индивидуального предпринимателя") }
        item { Text("Заполните данные один раз. Они будут храниться в зашифрованном локальном хранилище и использоваться при подготовке счетов и других документов.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
        item { OutlinedTextField(details.fullName, { update(details.copy(fullName = it)) }, label = { Text("ФИО ИП") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(details.inn, { update(details.copy(inn = it.filter(Char::isDigit).take(12))); lookupMessage = "" }, label = { Text("ИНН ИП · 12 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item {
            Button(
                onClick = {
                    val key = securePreferences(context).getString(DADATA_API_KEY_PREF, "").orEmpty()
                    when {
                        details.inn.length != 12 -> lookupMessage = "Для заполнения реквизитов ИП укажите ИНН из 12 цифр"
                        key.isBlank() -> lookupMessage = "Сначала сохраните API-ключ DaData в разделе «Контрагенты»"
                        else -> {
                            lookingUp = true
                            lookupMessage = "Проверяем ИНН в DaData…"
                            scope.launch {
                                val result = runCatching { findDadataParty(key, details.inn) }
                                result.onSuccess { party ->
                                    if (party == null) {
                                        lookupMessage = "По этому ИНН DaData ничего не нашла"
                                    } else {
                                        details = details.copy(
                                            fullName = party.name.ifBlank { details.fullName },
                                            ogrnip = party.ogrn ?: details.ogrnip,
                                            legalAddress = party.address ?: details.legalAddress
                                        )
                                        val current = loadTaxProfile(context)
                                        val updatedProfile = current.copy(
                                            region = party.region ?: current.region,
                                            municipality = party.municipality ?: current.municipality,
                                            primaryOkved = party.okved ?: current.primaryOkved
                                        )
                                        runCatching { saveTaxProfile(context, updatedProfile) }
                                            .onSuccess {
                                                saved = false
                                                lookupMessage = "Реквизиты заполнены. Налоговый профиль ИП обновлён: " +
                                                    (party.region ?: "регион не распознан") + ", ОКВЭД " +
                                                    (party.okved ?: "не найден") + ". Проверьте данные перед сохранением."
                                            }
                                            .onFailure { lookupMessage = "Реквизиты получены, но налоговый профиль не обновлён: " + (it.message ?: "ошибка сохранения") }
                                    }
                                }.onFailure { lookupMessage = it.message ?: "Не удалось получить сведения из DaData" }
                                lookingUp = false
                            }
                        }
                    }
                },
                enabled = !lookingUp,
                modifier = Modifier.fillMaxWidth()
            ) {
                if (lookingUp) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                else Text("Заполнить реквизиты и налоги по ИНН")
            }
        }
        if (lookupMessage.isNotBlank()) item {
            Text(lookupMessage, color = if (lookupMessage.startsWith("Реквизиты заполнены")) Green else Ink, style = MaterialTheme.typography.bodySmall)
        }
        item { OutlinedTextField(details.ogrnip, { update(details.copy(ogrnip = it.filter(Char::isDigit).take(15))) }, label = { Text("ОГРНИП · необязательно") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(details.legalAddress, { update(details.copy(legalAddress = it)) }, label = { Text("Адрес регистрации") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { OutlinedTextField(details.phone, { update(details.copy(phone = it)) }, label = { Text("Телефон") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(details.email, { update(details.copy(email = it)) }, label = { Text("Электронная почта") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { SectionTitle("Банковские реквизиты") }
        item { OutlinedTextField(details.bankName, { update(details.copy(bankName = it)) }, label = { Text("Наименование банка") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(details.bik, { update(details.copy(bik = it.filter(Char::isDigit).take(9))) }, label = { Text("БИК · 9 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(details.settlementAccount, { update(details.copy(settlementAccount = it.filter(Char::isDigit).take(20))) }, label = { Text("Расчётный счёт · 20 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(details.correspondentAccount, { update(details.copy(correspondentAccount = it.filter(Char::isDigit).take(20))) }, label = { Text("Корреспондентский счёт · 20 цифр") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { Button(onClick = { runCatching { saveIpRequisites(context, details) }.onSuccess { saved = true; error = "" }.onFailure { error = it.message ?: "Не удалось сохранить реквизиты" } }, modifier = Modifier.fillMaxWidth()) { Text("Сохранить реквизиты") } }
        if (error.isNotBlank()) item { Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        if (saved) item { Text("Реквизиты сохранены на устройстве.", color = Green, style = MaterialTheme.typography.bodySmall) }
        item { Text("Проверяется формат полей, но реквизиты не сверяются с государственными и банковскими реестрами. Перед отправкой документа проверьте их вручную.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
    }
}

private fun loadIpRequisites(context: Context): IpRequisites = try {
    val raw = securePreferences(context).getString(IP_REQUISITES_KEY, null)
    if (raw.isNullOrBlank()) IpRequisites() else JSONObject(raw).let { obj ->
        IpRequisites(
            fullName = obj.optString("fullName"),
            inn = obj.optString("inn"),
            ogrnip = obj.optString("ogrnip"),
            legalAddress = obj.optString("legalAddress"),
            phone = obj.optString("phone"),
            email = obj.optString("email"),
            bankName = obj.optString("bankName"),
            bik = obj.optString("bik"),
            settlementAccount = obj.optString("settlementAccount"),
            correspondentAccount = obj.optString("correspondentAccount")
        )
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось прочитать реквизиты ИП", error) }

private fun saveIpRequisites(context: Context, details: IpRequisites) {
    details.validate()
    val json = JSONObject().apply {
        put("fullName", details.fullName); put("inn", details.inn); put("ogrnip", details.ogrnip)
        put("legalAddress", details.legalAddress); put("phone", details.phone); put("email", details.email)
        put("bankName", details.bankName); put("bik", details.bik)
        put("settlementAccount", details.settlementAccount); put("correspondentAccount", details.correspondentAccount)
    }
    check(securePreferences(context).edit().putString(IP_REQUISITES_KEY, json.toString()).commit()) {
        "Не удалось сохранить реквизиты ИП"
    }
}

 
private fun writeWorkActPdf(context: Context, uri: android.net.Uri, act: WorkAct) {
    val output = context.contentResolver.openOutputStream(uri)
        ?: throw IllegalStateException("Не удалось открыть файл для записи")
    val pdf = android.graphics.pdf.PdfDocument()
    try {
        val normal = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.rgb(35, 48, 68); textSize = 10f
        }
        val small = android.graphics.Paint(normal).apply { textSize = 8f; color = android.graphics.Color.rgb(95, 108, 126) }
        val bold = android.graphics.Paint(normal).apply { textSize = 11f; typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD) }
        val heading = android.graphics.Paint(bold).apply { textSize = 18f }
        var pageNumber = 0
        var page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, ++pageNumber).create())
        var canvas = page.canvas
        var y = 48f
        fun newPage() {
            pdf.finishPage(page)
            page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, ++pageNumber).create())
            canvas = page.canvas; y = 48f
        }
        fun line(value: String, paint: android.graphics.Paint = normal, gap: Float = 16f) {
            if (y > 780f) newPage()
            canvas.drawText(value.take(105), 42f, y, paint); y += gap
        }
        fun paragraph(value: String, paint: android.graphics.Paint = normal) {
            var current = ""
            value.split(Regex("\\s+")).forEach { word ->
                val candidate = if (current.isEmpty()) word else "$current $word"
                if (paint.measureText(candidate) > 510f && current.isNotEmpty()) { line(current, paint); current = word }
                else current = candidate
            }
            if (current.isNotEmpty()) line(current, paint)
        }
        line("АКТ ВЫПОЛНЕННЫХ РАБОТ / ОКАЗАННЫХ УСЛУГ", heading, 26f)
        line("№ ${act.number} от ${act.actDate}", bold, 24f)
        line("ИСПОЛНИТЕЛЬ", bold)
        val seller = act.sellerSnapshot
        if (seller == null) line("Реквизиты исполнителя не сохранены", small)
        else {
            paragraph(seller.fullName); line("ИНН: ${seller.inn}" + if (seller.ogrnip.isNotBlank()) " · ОГРНИП: ${seller.ogrnip}" else "")
            paragraph(seller.legalAddress); paragraph("Телефон: ${seller.phone} · Email: ${seller.email}", small)
            paragraph("Банк: ${seller.bankName} · БИК: ${seller.bik}", small)
            paragraph("Р/с: ${seller.settlementAccount} · к/с: ${seller.correspondentAccount}", small)
        }
        y += 6f; line("ЗАКАЗЧИК", bold); paragraph(act.customerName)
        act.customerInn?.let { line("ИНН: $it") }; act.customerAddress?.let { paragraph(it) }
        y += 10f
        line("№   Наименование выполненных работ / услуг", bold, 18f)
        line("       Количество       Ед.       Цена за ед.       Сумма", small, 18f)
        val rows = act.lines.ifEmpty { listOf(InvoiceLine(act.description, BigDecimal.ONE, "усл. ед.", act.amount)) }
        rows.forEachIndexed { index, item ->
            if (y > 735f) newPage()
            paragraph("${index + 1}. ${item.description}")
            line("       ${item.quantity.stripTrailingZeros().toPlainString()}       ${item.unit}       ${formatMoney(item.unitPrice.kopecks)} ₽       ${formatMoney(item.total().kopecks)} ₽", small, 19f)
        }
        y += 8f; line("ИТОГО: ${formatMoney(act.amount.kopecks)} ₽", heading, 28f)
        paragraph("Работы выполнены, услуги оказаны в указанном объёме. Заказчик претензий по объёму и качеству не имеет (если соответствует фактическим обстоятельствам).")
        y += 22f; line("Исполнитель: __________________________")
        line("Заказчик: _____________________________")
        line("Подписи и печати (при наличии)", small)
        pdf.finishPage(page); output.use { pdf.writeTo(it) }
    } finally { pdf.close() }
}

private fun writeDeliveryNotePdf(context: Context, uri: android.net.Uri, note: GoodsDeliveryNote) {
    val output = context.contentResolver.openOutputStream(uri)
        ?: throw IllegalStateException("Не удалось открыть файл для записи")
    val pdf = android.graphics.pdf.PdfDocument()
    try {
        val normal = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.rgb(35, 48, 68); textSize = 10f
        }
        val small = android.graphics.Paint(normal).apply { textSize = 8f; color = android.graphics.Color.rgb(95, 108, 126) }
        val bold = android.graphics.Paint(normal).apply { textSize = 11f; typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD) }
        val heading = android.graphics.Paint(bold).apply { textSize = 18f }
        var pageNumber = 0
        var page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, ++pageNumber).create())
        var canvas = page.canvas
        var y = 48f
        fun newPage() {
            pdf.finishPage(page)
            page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, ++pageNumber).create())
            canvas = page.canvas; y = 48f
        }
        fun line(value: String, paint: android.graphics.Paint = normal, gap: Float = 16f) {
            if (y > 780f) newPage()
            canvas.drawText(value.take(105), 42f, y, paint); y += gap
        }
        fun paragraph(value: String, paint: android.graphics.Paint = normal) {
            var current = ""
            value.split(Regex("\\s+")).forEach { word ->
                val candidate = if (current.isEmpty()) word else "$current $word"
                if (paint.measureText(candidate) > 510f && current.isNotEmpty()) { line(current, paint); current = word }
                else current = candidate
            }
            if (current.isNotEmpty()) line(current, paint)
        }
        line("ТОВАРНАЯ НАКЛАДНАЯ", heading, 26f)
        line("№ ${note.number} от ${note.documentDate}", bold, 24f)
        line("ПРОДАВЕЦ", bold)
        val seller = note.sellerSnapshot
        if (seller == null) line("Реквизиты продавца не сохранены", small)
        else {
            paragraph(seller.fullName); line("ИНН: ${seller.inn}" + if (seller.ogrnip.isNotBlank()) " · ОГРНИП: ${seller.ogrnip}" else "")
            paragraph(seller.legalAddress); paragraph("Банк: ${seller.bankName} · БИК: ${seller.bik}", small)
            paragraph("Р/с: ${seller.settlementAccount} · к/с: ${seller.correspondentAccount}", small)
        }
        y += 6f; line("ПОКУПАТЕЛЬ / ПОЛУЧАТЕЛЬ", bold); paragraph(note.customerName)
        note.customerInn?.let { line("ИНН: $it") }; note.customerAddress?.let { paragraph(it) }
        y += 10f
        line("№   Наименование товара", bold, 17f)
        line("       Количество       Ед.       Цена за ед.       Сумма", small, 18f)
        val rows = note.lines.ifEmpty { listOf(InvoiceLine(note.description, BigDecimal.ONE, "шт.", note.amount)) }
        rows.forEachIndexed { index, item ->
            if (y > 735f) newPage()
            paragraph("${index + 1}. ${item.description}", normal)
            line("       ${item.quantity.stripTrailingZeros().toPlainString()}       ${item.unit}       ${formatMoney(item.unitPrice.kopecks)} ₽       ${formatMoney(item.total().kopecks)} ₽", small, 19f)
        }
        y += 8f; line("ИТОГО: ${formatMoney(note.amount.kopecks)} ₽", heading, 28f)
        paragraph("Товар передан получателю. Количество и комплектность проверены сторонами.")
        y += 22f; line("Продавец: __________________________")
        line("Получатель: _________________________")
        line("Подписи и печати (при наличии)", small)
        pdf.finishPage(page); output.use { pdf.writeTo(it) }
    } finally { pdf.close() }
}

private fun writeBusinessDocumentPdf(
    context: Context,
    uri: android.net.Uri,
    title: String,
    number: String,
    date: String,
    seller: IpRequisites?,
    customerName: String,
    customerInn: String?,
    customerAddress: String?,
    description: String,
    amountKopecks: Long,
    closingText: String
) {
    val output = context.contentResolver.openOutputStream(uri)
        ?: throw IllegalStateException("Не удалось открыть файл для записи")
    val pdf = android.graphics.pdf.PdfDocument()
    try {
        val normal = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.rgb(35, 48, 68); textSize = 11f
        }
        val small = android.graphics.Paint(normal).apply { textSize = 9f; color = android.graphics.Color.rgb(95, 108, 126) }
        val bold = android.graphics.Paint(normal).apply {
            textSize = 13f; typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
        }
        val heading = android.graphics.Paint(bold).apply { textSize = 19f }
        var pageNumber = 0
        var page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, ++pageNumber).create())
        var canvas = page.canvas
        var y = 54f
        fun newPage() {
            pdf.finishPage(page)
            page = pdf.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, ++pageNumber).create())
            canvas = page.canvas
            y = 54f
        }
        fun line(text: String, paint: android.graphics.Paint = normal, gap: Float = 17f) {
            if (y > 780f) newPage()
            canvas.drawText(text, 42f, y, paint)
            y += gap
        }
        fun paragraph(text: String, paint: android.graphics.Paint = normal) {
            var current = ""
            text.split(Regex("\\s+")).forEach { word ->
                val candidate = if (current.isEmpty()) word else "$current $word"
                if (paint.measureText(candidate) > 510f && current.isNotEmpty()) {
                    line(current, paint)
                    current = word
                } else current = candidate
            }
            if (current.isNotEmpty()) line(current, paint)
        }
        line(title, heading, 28f)
        line("№ $number    от $date", bold, 28f)
        line("ИСПОЛНИТЕЛЬ / ПРОДАВЕЦ", bold)
        if (seller == null) {
            paragraph("Реквизиты продавца не были сохранены при создании документа. Для нового документа заполните реквизиты ИП заранее.", small)
        } else {
            paragraph(seller.fullName)
            paragraph("ИНН: ${seller.inn}" + if (seller.ogrnip.isNotBlank()) " · ОГРНИП: ${seller.ogrnip}" else "")
            paragraph(seller.legalAddress)
            paragraph("Телефон: ${seller.phone} · Email: ${seller.email}", small)
            paragraph("Банк: ${seller.bankName} · БИК: ${seller.bik}", small)
            paragraph("Р/с: ${seller.settlementAccount} · к/с: ${seller.correspondentAccount}", small)
        }
        y += 8f
        line("ЗАКАЗЧИК / ПОЛУЧАТЕЛЬ", bold)
        paragraph(customerName)
        if (!customerInn.isNullOrBlank()) line("ИНН: $customerInn")
        if (!customerAddress.isNullOrBlank()) paragraph(customerAddress)
        y += 12f
        line(if (title.startsWith("АКТ")) "СОДЕРЖАНИЕ ВЫПОЛНЕННЫХ РАБОТ" else "ПЕРЕЧЕНЬ ПЕРЕДАННОГО ТОВАРА", bold)
        paragraph(description)
        y += 8f
        line("ИТОГО: ${formatMoney(amountKopecks)} ₽", heading, 30f)
        paragraph(closingText)
        y += 22f
        line("Исполнитель / продавец: __________________________")
        line("Заказчик / получатель: ____________________________")
        line("Подписи и печати (при наличии)", small)
        pdf.finishPage(page)
        output.use { pdf.writeTo(it) }
    } finally {
        pdf.close()
    }
}

private class PdfFilePrintAdapter(private val file: File) : PrintDocumentAdapter() {
    override fun onLayout(
        oldAttributes: PrintAttributes?,
        newAttributes: PrintAttributes,
        cancellationSignal: android.os.CancellationSignal,
        callback: LayoutResultCallback,
        extras: android.os.Bundle?
    ) {
        if (cancellationSignal.isCanceled) {
            callback.onLayoutCancelled()
            return
        }
        val info = PrintDocumentInfo.Builder(file.name)
            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
            .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
            .build()
        callback.onLayoutFinished(info, true)
    }

    override fun onWrite(
        pages: Array<out PageRange>,
        destination: android.os.ParcelFileDescriptor,
        cancellationSignal: android.os.CancellationSignal,
        callback: WriteResultCallback
    ) {
        if (cancellationSignal.isCanceled) {
            callback.onWriteCancelled()
            return
        }
        try {
            FileInputStream(file).use { input ->
                FileOutputStream(destination.fileDescriptor).use { output -> input.copyTo(output) }
            }
            callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
        } catch (error: Exception) {
            callback.onWriteFailed(error.message ?: "Не удалось передать PDF на печать")
        }
    }
}

@Composable
private fun PdfPreviewDialog(
    file: File,
    onDismiss: () -> Unit,
    onShare: () -> Unit,
    onPrint: () -> Unit
) {
    var pages by remember(file.absolutePath) { mutableStateOf<List<androidx.compose.ui.graphics.ImageBitmap>>(emptyList()) }
    var loadError by remember(file.absolutePath) { mutableStateOf<String?>(null) }
    var zoom by remember(file.absolutePath) { mutableFloatStateOf(1f) }

    LaunchedEffect(file) {
        val result = runCatching {
            withContext(Dispatchers.IO) {
                ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
                    PdfRenderer(descriptor).use { renderer ->
                        (0 until renderer.pageCount).map { pageIndex ->
                            renderer.openPage(pageIndex).use { page ->
                                val renderWidth = minOf(page.width, 1200)
                                val renderHeight = (page.height.toFloat() * renderWidth / page.width).toInt().coerceAtLeast(1)
                                val bitmap = Bitmap.createBitmap(renderWidth, renderHeight, Bitmap.Config.ARGB_8888)
                                bitmap.eraseColor(android.graphics.Color.WHITE)
                                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                bitmap.asImageBitmap()
                            }
                        }
                    }
                }
            }
        }
        result.onSuccess { pages = it }.onFailure { loadError = it.message ?: "Не удалось открыть PDF" }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(0.97f).fillMaxHeight(0.94f),
            shape = RoundedCornerShape(22.dp),
            color = Color(0xFFF2F6F5),
            shadowElevation = 12.dp
        ) {
            Column(Modifier.fillMaxSize()) {
                Row(
                    Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("Просмотр PDF", fontWeight = FontWeight.Bold, color = Ink)
                        Text(file.name, color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                    }
                    TextButton(onClick = onDismiss) { Text("Закрыть") }
                }
                Row(
                    Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 10.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(onClick = { zoom = (zoom / 1.2f).coerceAtLeast(1f) }, modifier = Modifier.weight(1f)) { Text("−") }
                    TextButton(onClick = { zoom = 1f }) { Text("100%") }
                    OutlinedButton(onClick = { zoom = (zoom * 1.2f).coerceAtMost(3f) }, modifier = Modifier.weight(1f)) { Text("+") }
                }
                Box(Modifier.weight(1f).fillMaxWidth().padding(8.dp)) {
                    when {
                        loadError != null -> Text(loadError!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.align(androidx.compose.ui.Alignment.Center))
                        pages.isEmpty() -> CircularProgressIndicator(Modifier.align(androidx.compose.ui.Alignment.Center), color = Green)
                        else -> LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally
                        ) {
                            items(pages.size) { index ->
                                Card(
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(8.dp),
                                    colors = CardDefaults.cardColors(containerColor = Color.White),
                                    elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
                                ) {
                                    Image(
                                        bitmap = pages[index],
                                        contentDescription = "Страница ${index + 1}",
                                        modifier = Modifier.fillMaxWidth().graphicsLayer(scaleX = zoom, scaleY = zoom)
                                    )
                                }
                                Text("Страница ${index + 1} из ${pages.size}", color = Muted, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
                Row(
                    Modifier.fillMaxWidth().background(Color.White).padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(onClick = onShare, modifier = Modifier.weight(1f), enabled = pages.isNotEmpty()) { Text("Отправить") }
                    OutlinedButton(onClick = onPrint, modifier = Modifier.weight(1f), enabled = pages.isNotEmpty()) { Text("Печать") }
                }
            }
        }
    }
}

private fun writeInvoicePdf(context: Context, uri: android.net.Uri, invoice: SalesInvoice, seller: IpRequisites) {
    seller.validate()
    val output = context.contentResolver.openOutputStream(uri)
        ?: throw IllegalStateException("Не удалось открыть файл для записи")
    val document = android.graphics.pdf.PdfDocument()
    try {
        val page = document.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, 1).create())
        val canvas = page.canvas
        val margin = 42f
        val width = 511f
        val normal = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.rgb(35, 48, 68)
            textSize = 11f
            typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.NORMAL)
        }
        val small = android.graphics.Paint(normal).apply { textSize = 9f; color = android.graphics.Color.rgb(95, 108, 126) }
        val heading = android.graphics.Paint(normal).apply {
            textSize = 20f
            typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
        }
        val bold = android.graphics.Paint(normal).apply {
            textSize = 12f
            typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
        }
        var y = 58f
        canvas.drawText("СЧЁТ НА ОПЛАТУ № ${invoice.number}", margin, y, heading)
        y += 24f
        canvas.drawText("от ${invoice.issueDate}", margin, y, normal)
        y += 28f
        fun paragraph(value: String, paint: android.graphics.Paint = normal) {
            if (value.isBlank()) return
            var line = ""
            value.split(Regex("\\s+")).forEach { word ->
                val candidate = if (line.isEmpty()) word else "$line $word"
                if (paint.measureText(candidate) > width && line.isNotEmpty()) {
                    canvas.drawText(line, margin, y, paint)
                    y += paint.textSize + 5f
                    line = word
                } else line = candidate
            }
            if (line.isNotEmpty()) { canvas.drawText(line, margin, y, paint); y += paint.textSize + 5f }
        }
        paragraph("Поставщик: ИП ${seller.fullName}", bold)
        paragraph("ИНН: ${seller.inn}" + if (seller.ogrnip.isNotBlank()) " · ОГРНИП: ${seller.ogrnip}" else "")
        paragraph("Адрес: ${seller.legalAddress}")
        paragraph("Телефон: ${seller.phone} · E-mail: ${seller.email}")
        if (seller.bankName.isNotBlank()) {
            paragraph("Банк: ${seller.bankName}")
            paragraph("БИК: ${seller.bik} · Расчётный счёт: ${seller.settlementAccount}")
            paragraph("Корреспондентский счёт: ${seller.correspondentAccount}")
        }
        y += 12f
        paragraph("Покупатель: ${invoice.recipientName}", bold)
        if (!invoice.recipientInn.isNullOrBlank()) paragraph("ИНН покупателя: ${invoice.recipientInn}")
        y += 10f
        canvas.drawLine(margin, y, margin + width, y, normal)
        y += 24f
        paragraph("Позиции счёта", bold)
        if (invoice.lines.isNotEmpty()) {
            invoice.lines.forEachIndexed { index, line ->
                paragraph("${index + 1}. ${line.description}")
                paragraph("   ${line.quantity.stripTrailingZeros().toPlainString()} ${line.unit} × ${formatMoney(line.unitPrice.kopecks)} руб. = ${formatMoney(line.total().kopecks)} руб.")
            }
        } else {
            paragraph("1. ${invoice.description}")
            paragraph("   ${formatMoney(invoice.amount.kopecks)} руб.")
        }
        paragraph("Сумма к оплате: ${formatMoney(invoice.amount.kopecks)} руб.")
        paragraph("Итого: ${formatMoney(invoice.amount.kopecks)} руб.", bold)
        if (invoice.dueDate != null) paragraph("Срок оплаты: ${invoice.dueDate}")
        y += 18f
        paragraph("Статус в реестре: " + when (invoice.status) {
            InvoiceStatus.DRAFT -> "Черновик"
            InvoiceStatus.ISSUED -> "Выставлен"
            InvoiceStatus.PAID -> "Оплачен"
            InvoiceStatus.CANCELLED -> "Отменён"
        }, small)
        y += 18f
        paragraph("Сформировано приложением ФИНИП. Это внутренний шаблон счёта; проверьте реквизиты и применимость налоговых формулировок перед отправкой.", small)
        canvas.drawText("ФИНИП", margin, 800f, bold)
        document.finishPage(page)
        document.writeTo(output)
    } finally {
        output.close()
        document.close()
    }
}

@Composable
private fun TaxProfileScreen(
    context: Context,
    operations: List<StoredOperation>,
    kudirEntries: List<KudirEntry>,
    onEditTaxPayment: (StoredOperation) -> Unit
) {
    var profile by remember { mutableStateOf(loadTaxProfile(context)) }
    var saved by remember { mutableStateOf(false) }
    var profileError by remember { mutableStateOf("") }
    var paymentMessage by remember { mutableStateOf("") }
    var regionExpanded by remember { mutableStateOf(false) }
    var selectedTaxPeriodIndex by remember { mutableStateOf<Int?>(null) }
    var pendingEnpPaymentOrder by remember { mutableStateOf<EnpPaymentOrder?>(null) }
    var accrualLedgerRevision by remember { mutableIntStateOf(0) }
    var showPaymentEntry by remember { mutableStateOf(false) }
    var paymentEntryAmount by remember { mutableStateOf("") }
    var paymentEntryError by remember { mutableStateOf("") }
    var paymentEntryAccrualId by remember { mutableStateOf<String?>(null) }
    val enpPaymentOrderLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        val order = pendingEnpPaymentOrder
        if (uri != null && order != null) {
            runCatching { writeEnpPaymentOrderPdf(context, uri, order) }
                .onSuccess { paymentMessage = "Платёжное поручение сохранено в PDF. Это подготовленный документ, а не подтверждение исполнения банком." }
                .onFailure { paymentMessage = it.message ?: "Не удалось сформировать платёжное поручение" }
        }
        pendingEnpPaymentOrder = null
    }

    val insurancePaymentOperations = remember(operations) {
        operations.filter { operation ->
            if (operation.direction != LedgerDirection.EXPENSE) false
            else {
                val text = (operation.category + " " + operation.description).lowercase()
                text.contains("страх") || text.contains("взнос")
            }
        }.sortedByDescending { it.date }
    }
    val usnPaymentOperations = remember(operations) {
        operations.filter { operation ->
            if (operation.direction != LedgerDirection.EXPENSE) false
            else {
                val text = (operation.category + " " + operation.description).lowercase()
                text.contains("усн")
            }
        }.sortedByDescending { it.date }
    }
    val storedTaxLedgerPayments = remember(accrualLedgerRevision) {
        runCatching { loadTaxAccrualPayments(context) }.getOrDefault(emptyList())
    }
    val storedTaxLedgerAccruals = remember(accrualLedgerRevision) {
        runCatching { loadTaxAccruals(context) }.getOrDefault(emptyList())
    }
    val taxPayments = remember(operations, storedTaxLedgerPayments, storedTaxLedgerAccruals) {
        val operationPayments = operations.mapNotNull { operation ->
            if (operation.direction != LedgerDirection.EXPENSE) return@mapNotNull null
            val text = (operation.category + " " + operation.description).lowercase()
            val kind = when {
                text.contains("усн") -> com.finar.app.domain.TaxPaymentKind.USN_ADVANCE
                text.contains("страх") || text.contains("взнос") -> com.finar.app.domain.TaxPaymentKind.INSURANCE_CONTRIBUTION
                else -> return@mapNotNull null
            }
            runCatching {
                com.finar.app.domain.RecordedTaxPayment(
                    date = LocalDate.parse(operation.date),
                    amount = MoneyAmount.fromKopecks(operation.amountKopecks),
                    kind = kind
                )
            }.getOrNull()
        }
        val confirmedQuarterPayments = TaxAccrualLedger.toRecordedUsnAdvances(
            profile.taxYear, storedTaxLedgerAccruals, storedTaxLedgerPayments
        )
        operationPayments + confirmedQuarterPayments
    }
    val calendarEvents = TaxCalendarPlanner.events(profile.taxYear)
    val fixedContribution = TaxCalendarPlanner.fixedContribution(profile.taxYear)
    val installments = TaxCalendarPlanner.quarterlyFixedInstallments(profile.taxYear)
    val taxPaymentOperationIds = remember(operations) {
        operations.filter { operation ->
            if (operation.direction != LedgerDirection.EXPENSE) false
            else {
                val text = (operation.category + " " + operation.description).lowercase()
                text.contains("усн") || text.contains("страх") || text.contains("взнос")
            }
        }.map { it.id }.toSet()
    }
    val taxRelevantKudir = remember(kudirEntries, taxPaymentOperationIds) {
        kudirEntries.filterNot { it.sourceOperationId in taxPaymentOperationIds }
    }
    val automaticPeriods = remember(profile, taxRelevantKudir, taxPayments) {
        runCatching { com.finar.app.domain.AutomaticUsnTaxCalculator.calculate(profile, taxRelevantKudir, taxPayments) }.getOrNull()
    }
    val currentPeriodIndex = when (LocalDate.now().monthValue) {
        in 1..3 -> 0
        in 4..6 -> 1
        in 7..9 -> 2
        else -> 3
    }
    val latest = automaticPeriods?.lastOrNull()
    val vatThresholdReached = (latest?.cumulativeIncome?.kopecks ?: 0L) >= 2_000_000_000L

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Box(Modifier.fillMaxWidth().background(
                Brush.linearGradient(listOf(Color(0xFF102F43), Color(0xFF176B68), Color(0xFF2E9B79))),
                RoundedCornerShape(24.dp)
            ).padding(20.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Text("НАЛОГОВЫЙ ЦЕНТР", color = Color(0xFFC8EAE0), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                    Text("Налоги под контролем", color = Color.White, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
                    Text("ФИНИП пересчитывает суммы автоматически по операциям и проверенным расходам КУДиР.", color = Color(0xFFE0F2EC), style = MaterialTheme.typography.bodySmall)
                    if (latest != null) {
                        Spacer(Modifier.height(4.dp))
                        Text("Расчётный остаток УСН за год", color = Color(0xFFC8EAE0), style = MaterialTheme.typography.labelMedium)
                        Text("${formatMoney(latest.taxStillDue.kopecks)} ₽", color = Color.White, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
        item { SectionTitle("Налоговый профиль") }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(20.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Режим налогообложения", color = Ink, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = profile.usnObject == UsnObject.INCOME, onClick = { profile = profile.copy(usnObject = UsnObject.INCOME); saved = false }, label = { Text("УСН Доходы") })
                        FilterChip(selected = profile.usnObject == UsnObject.INCOME_MINUS_EXPENSES, onClick = { profile = profile.copy(usnObject = UsnObject.INCOME_MINUS_EXPENSES); saved = false }, label = { Text("Доходы − расходы") })
                    }
                    Box(Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = { regionExpanded = true },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 15.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text("Регион регистрации ИП", color = Muted, style = MaterialTheme.typography.labelSmall)
                                    Text(profile.region, color = Ink, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold)
                                }
                                Icon(Icons.Filled.Menu, contentDescription = "Выбрать регион", tint = Green,
                                    modifier = Modifier.size(18.dp))
                            }
                        }
                        DropdownMenu(
                            expanded = regionExpanded,
                            onDismissRequest = { regionExpanded = false },
                            modifier = Modifier.heightIn(max = 360.dp)
                        ) {
                            RussianTaxRegions.all.forEach { regionName ->
                                DropdownMenuItem(
                                    text = { Text(regionName, maxLines = 2) },
                                    onClick = {
                                        profile = profile.copy(region = regionName)
                                        saved = false
                                        regionExpanded = false
                                    }
                                )
                            }
                        }
                    }
                    val regionalRates = com.finar.app.domain.RegionalUsnRateReference.find(profile.region, profile.taxYear)
                    val incomeRateText = regionalRates?.incomeRates?.takeIf { it.isNotEmpty() }?.joinToString("%, ", postfix = "%") ?: "отдельная пониженная ставка в сводке не указана"
                    val expenseRateText = regionalRates?.incomeMinusExpensesRates?.takeIf { it.isNotEmpty() }?.joinToString("%, ", postfix = "%") ?: "отдельная пониженная ставка в сводке не указана"
                    Text(
                        if (regionalRates != null)
                            "Справочник " + profile.taxYear + ": «Доходы» — " + incomeRateText + "; «Доходы минус расходы» — " + expenseRateText + ". Это возможные льготные ставки, а не автоматическое назначение: проверьте ОКВЭД и условия регионального закона."
                        else
                            "Для этого года региональная запись отсутствует. До проверки официального закона льготу применять нельзя.",
                        color = Muted, style = MaterialTheme.typography.bodySmall
                    )
                    OutlinedTextField(profile.municipality, { profile = profile.copy(municipality = it); saved = false }, label = { Text("Муниципалитет / город") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(profile.primaryOkved, { profile = profile.copy(primaryOkved = it); saved = false }, label = { Text("Основной ОКВЭД") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(profile.registrationDate, { profile = profile.copy(registrationDate = it); saved = false }, label = { Text("Дата регистрации ИП") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(profile.employeesCount.toString(), { value -> profile = profile.copy(employeesCount = value.filter(Char::isDigit).take(3).toIntOrNull() ?: 0); saved = false }, label = { Text("Количество работников") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(profile.taxYear.toString(), { value -> profile = profile.copy(taxYear = value.filter(Char::isDigit).take(4).toIntOrNull() ?: 0); saved = false }, label = { Text("Налоговый год") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(onClick = {
                        runCatching { saveTaxProfile(context, profile) }
                            .onSuccess { saved = true; profileError = "" }
                            .onFailure { saved = false; profileError = it.message ?: "Не удалось сохранить профиль" }
                    }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp)) { Text("Сохранить профиль") }
                    if (profileError.isNotBlank()) Text(profileError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    if (saved) Text("Профиль сохранён в защищённом хранилище.", color = Green, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        item { SectionTitle("Автоматический расчёт за ${profile.taxYear}") }
        if (automaticPeriods == null || fixedContribution == null || installments == null || calendarEvents == null) {
            item { EmptyState("Нужна проверка налогового правила", "Для региона «" + profile.region + "» и " + profile.taxYear + " года пока нет подтверждённой записи в справочнике ФИНИП. Приложение не подставляет ставку наугад и не показывает недостоверный расчёт.") }
        } else {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Metric("Доходы КУДиР", "${formatMoney(latest!!.cumulativeIncome.kopecks)} ₽", Green, Modifier.weight(1f))
                    Metric("Принятые расходы", "${formatMoney(latest.cumulativeEligibleExpenses.kopecks)} ₽", Ink, Modifier.weight(1f))
                }
            }
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(20.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Страховые взносы за год", color = Ink, fontWeight = FontWeight.Bold)
                        Text("${formatMoney(fixedContribution.kopecks)} ₽", color = Green, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
                        Text("Рекомендуемый взнос за квартал: ${formatMoney(installments.first().kopecks)} ₽. ФИНИП показывает план по кварталам, а обязательный срок фиксированного платежа — 28 декабря.", color = Muted, style = MaterialTheme.typography.bodySmall)
                        val paid = latest!!.fixedContributionsRecordedPaid.kopecks
                        Text("Отмечено как уплаченное в операциях: ${formatMoney(paid)} ₽", color = if (paid >= fixedContribution.kopecks) Green else Muted, fontWeight = FontWeight.SemiBold)
                        if (insurancePaymentOperations.isNotEmpty()) {
                            Divider(color = BorderSoft)
                            Text("Платежи по страховым взносам", color = Ink, fontWeight = FontWeight.Bold)
                            insurancePaymentOperations.forEach { payment ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text("${payment.date} · ${formatMoney(payment.amountKopecks)} ₽", color = Ink, fontWeight = FontWeight.SemiBold)
                                        Text(payment.description, color = Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    TextButton(onClick = { onEditTaxPayment(payment) }) { Text("Изменить") }
                                }
                            }
                        } else {
                            Text("Платежи появятся здесь после добавления расходной операции с категорией «Страховые взносы».", color = Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            item {
                Card(colors = CardDefaults.cardColors(containerColor = AccentSoft), shape = RoundedCornerShape(20.dp)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text("Дополнительный взнос 1%", color = Ink, fontWeight = FontWeight.Bold)
                        Text("${formatMoney(latest!!.additionalOnePercent.kopecks)} ₽", color = Green, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
                        Text("Рассчитан по базе КУДиР с превышения 300 000 ₽. Срок за 2026 год — 1 июля 2027 года; максимум — 321 818 ₽.", color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            if (vatThresholdReached) item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF1E8)), shape = RoundedCornerShape(16.dp)) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Проверьте обязанность по НДС", color = Color(0xFF9A4D1D), fontWeight = FontWeight.Bold)
                        Text("Доходы достигли порога 20 млн ₽ для освобождения от НДС на УСН в 2026 году. Требуется отдельная проверка даты превышения и применимой ставки.", color = Color(0xFF8A5A3A), style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            item { SectionTitle("Квартальный налоговый календарь") }
            items(automaticPeriods.size) { index ->
                val period = automaticPeriods[index]
                val isCurrent = index == currentPeriodIndex
                val installment = installments[index]
                val fixedDue = listOf("31.03.2026", "30.06.2026", "30.09.2026", "28.12.2026")[index]
                val advanceDue = listOf("28.04.2026", "28.07.2026", "28.10.2026", "28.04.2027")[index]
                Card(modifier = Modifier.clickable { selectedTaxPeriodIndex = index },
                    colors = CardDefaults.cardColors(containerColor = if (isCurrent) Color(0xFFF0F8F5) else Color.White),
                    shape = RoundedCornerShape(20.dp),
                    border = androidx.compose.foundation.BorderStroke(if (isCurrent) 1.5.dp else 1.dp, if (isCurrent) Green else BorderSoft)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(period.periodLabel, color = Ink, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                            if (isCurrent) Surface(color = AccentSoft, shape = RoundedCornerShape(50)) {
                                Text("Текущий период", Modifier.padding(horizontal = 10.dp, vertical = 5.dp), color = Green, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                        Text("1 · Страховые взносы: ${formatMoney(installment.kopecks)} ₽", color = Green, fontWeight = FontWeight.SemiBold)
                        Text("Рекомендовано пополнить до $fixedDue · не отдельный обязательный срок", color = Muted, style = MaterialTheme.typography.bodySmall)
                        Divider(color = BorderSoft)
                        Text("2 · Аванс / налог УСН", color = Ink, fontWeight = FontWeight.SemiBold)
                        Text("${formatMoney(period.taxStillDue.kopecks)} ₽", color = Ink, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
                        Text("Срок: $advanceDue · уже учтено авансов: ${formatMoney(period.advancesAlreadyPaid.kopecks)} ₽", color = Muted, style = MaterialTheme.typography.bodySmall)
                        if (period.minimumTaxApplies) Text("Применён минимальный налог 1% от доходов.", color = Color(0xFF9A6A20), style = MaterialTheme.typography.labelSmall)
                        if (index == automaticPeriods.lastIndex) {
                            Divider(color = BorderSoft)
                            Text("Оплаты авансов УСН", color = Ink, fontWeight = FontWeight.Bold)
                            Text("Зарегистрированные платежи отображаются здесь и учитываются в расчёте.", color = Muted, style = MaterialTheme.typography.bodySmall)
                            if (usnPaymentOperations.isEmpty()) {
                                Text("Платежей пока нет. Добавьте расходную операцию с категорией «Аванс УСН» или «Налог УСН».", color = Muted, style = MaterialTheme.typography.bodySmall)
                            } else {
                                usnPaymentOperations.forEach { payment ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Text("${payment.date} · ${formatMoney(payment.amountKopecks)} ₽", color = Ink, fontWeight = FontWeight.SemiBold)
                                            Text(payment.description, color = Muted, style = MaterialTheme.typography.bodySmall)
                                        }
                                        TextButton(onClick = { onEditTaxPayment(payment) }) { Text("Изменить") }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            calendarEvents.filter { it.title.startsWith("Дополнительный взнос") }.forEach { event ->
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft)) {
                        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(event.title, color = Ink, fontWeight = FontWeight.Bold)
                            Text(event.date.format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.yyyy")), color = Green, fontWeight = FontWeight.SemiBold)
                            Text(event.description, color = Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            item {
                OutlinedButton(
                    onClick = {
                        val payer = loadIpRequisites(context)
                        runCatching {
                            EnpPaymentOrder(
                                payerName = payer.fullName,
                                payerInn = payer.inn,
                                amount = latest!!.taxStillDue,
                                paymentDate = LocalDate.now(),
                                taxPeriodTitle = "Налог УСН за ${profile.taxYear}",
                                payerBankName = payer.bankName,
                                payerBik = payer.bik,
                                payerAccount = payer.settlementAccount,
                                payerCorrespondentAccount = payer.correspondentAccount
                            )
                        }.onSuccess { order ->
                            if (order.amount.kopecks <= 0L) paymentMessage = "По текущему расчёту нет суммы к оплате."
                            else {
                                pendingEnpPaymentOrder = order
                                enpPaymentOrderLauncher.launch("ЕНП-${profile.taxYear}.pdf")
                            }
                        }.onFailure { paymentMessage = it.message ?: "Заполните ФИО и ИНН в разделе «Реквизиты ИП»." }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                ) { Text("Сформировать платёжное поручение ЕНП · PDF") }
            }
            item {
                Text("Реквизиты ЕНП встроены по публикациям ФНС 2026 года. Для оплаты откройте свой банк и перенесите реквизиты из поручения. Прямое списание из ФИНИП и автоматическое подтверждение банка пока не подключены; QR-код не генерируется без поддерживаемого банковского формата.",
                    color = Muted, style = MaterialTheme.typography.bodySmall)
            }
            if (paymentMessage.isNotBlank()) item { Text(paymentMessage, color = Muted, style = MaterialTheme.typography.bodySmall) }
            item { Text("Расчёт автоматически обновляется после добавления операций и подтверждения расходов в КУДиР. Платежи УСН и страховые взносы учитываются по операциям с категориями «Аванс УСН», «Налог УСН» и «Страховые взносы». Перед оплатой сверяйте ЕНС ФНС.", color = Muted, style = MaterialTheme.typography.bodySmall) }
        }
        item { SectionTitle("Источники и ограничения расчёта") }
        item {
            val selectedRule = com.finar.app.domain.UsnTaxRuleCatalog.find(profile)
            val regionalRates = com.finar.app.domain.RegionalUsnRateReference.find(profile.region, profile.taxYear)
            val incomeRates = regionalRates?.incomeRates?.takeIf { it.isNotEmpty() }?.joinToString("%, ", postfix = "%") ?: "в сводке нет отдельной пониженной ставки"
            val expenseRates = regionalRates?.incomeMinusExpensesRates?.takeIf { it.isNotEmpty() }?.joinToString("%, ", postfix = "%") ?: "в сводке нет отдельной пониженной ставки"
            InfoCard(
                "УСН · " + profile.region,
                if (selectedRule != null) "Ставка, используемая в расчёте: " + selectedRule.ratePercent.toPlainString() + "%. " +
                    (if (profile.region.equals("Тюменская область", ignoreCase = true)) "Региональная ставка подтверждена ФНС. " else "Применена базовая ставка НК РФ; неподтверждённые региональные льготы не применены. ") +
                    "Возможные льготные варианты: «Доходы» — " + incomeRates + "; «Доходы минус расходы» — " + expenseRates +
                    ". Право на льготу зависит от категории ИП, ОКВЭД и дополнительных условий регионального закона."
                else if (regionalRates != null) "Справочные варианты на " + profile.taxYear + " год: «Доходы» — " + incomeRates + "; «Доходы минус расходы» — " + expenseRates + ". Выбор льготной ставки зависит от категории ИП, ОКВЭД и дополнительных условий закона. Пока право не подтверждено, автоматический расчёт не использует эти варианты."
                else "Для региона и года пока нет записи в справочнике. Льготную ставку автоматически не подставляем.",
                "Справочник регионов"
            ) {}
        }
        item { InfoCard("НДС на УСН", "Порог освобождения в 2026 году — 20 млн ₽. При превышении требуется отдельный расчёт НДС.", "Проверить") {} }
        item { Text("Автоматический расчёт УСН и страховых взносов включается только для региона и налогового года, по которым в ФИНИП добавлены проверенные правила. НДС после превышения порога, налоги и взносы с выплат работникам, имущество и транспорт требуют отдельных исходных данных и модулей; они не должны подменяться приблизительными суммами.", color = Muted, style = MaterialTheme.typography.bodySmall) }
    }
    val storedAccruals = remember(accrualLedgerRevision) { loadTaxAccruals(context) }
    val storedAccrualPayments = remember(accrualLedgerRevision) { loadTaxAccrualPayments(context) }
    val openedPeriod = selectedTaxPeriodIndex?.let { index -> automaticPeriods?.getOrNull(index) }
    if (openedPeriod != null) {
        AlertDialog(
            onDismissRequest = { selectedTaxPeriodIndex = null },
            title = { Text("Начисление · ${openedPeriod.periodLabel}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Период закрыт: ${openedPeriod.periodEnd.format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.yyyy"))}", color = Muted)
                    Text("Налоговая база: ${formatMoney(openedPeriod.cumulativeIncome.kopecks)} ₽ доходов", color = Ink)
                    if (profile.usnObject == UsnObject.INCOME_MINUS_EXPENSES)
                        Text("Принятые расходы: ${formatMoney(openedPeriod.cumulativeEligibleExpenses.kopecks)} ₽", color = Ink)
                    Text("Налог после допустимого уменьшения: ${formatMoney(openedPeriod.taxAfterContributions.kopecks)} ₽", color = Ink)
                    Text("Ранее учтено авансов: ${formatMoney(openedPeriod.advancesAlreadyPaid.kopecks)} ₽", color = Muted)
                    Text("К доплате по расчёту: ${formatMoney(openedPeriod.taxStillDue.kopecks)} ₽", color = Green, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleLarge)
                    Text("Фактическую задолженность и распределение ЕНП проверьте в личном кабинете ФНС: приложение пока не получает статусы ЕНС автоматически.", color = Muted, style = MaterialTheme.typography.bodySmall)
                    val periodIndex = selectedTaxPeriodIndex ?: 0
                    val accrualId = "${profile.taxYear}-usn-${periodIndex + 1}"
                    val existingAccrual = storedAccruals.firstOrNull { it.id == accrualId }
                    val currentAccrual = existingAccrual ?: TaxAccrual(
                        id = accrualId,
                        taxYear = profile.taxYear,
                        periodCode = "Q${periodIndex + 1}",
                        title = "Аванс УСН · ${openedPeriod.periodLabel}",
                        kind = if (periodIndex == 3) TaxAccrualKind.USN_ANNUAL else TaxAccrualKind.USN_ADVANCE,
                        amount = openedPeriod.taxStillDue,
                        dueDate = usnAccrualDueDate(profile.taxYear, periodIndex)
                    )
                    val balance = TaxAccrualLedger.balance(currentAccrual, storedAccrualPayments)
                    Text("Учтено в ФИНИП: ${formatMoney(balance.confirmedPaid.kopecks)} ₽", color = Muted)
                    Text("Остаток по карточке: ${formatMoney(balance.remaining.kopecks)} ₽", color = Green, fontWeight = FontWeight.SemiBold)
                    Text("Статус: " + when (balance.status) {
                        com.finar.app.domain.TaxAccrualStatus.UNPAID -> "Не оплачено"
                        com.finar.app.domain.TaxAccrualStatus.PARTIALLY_PAID -> "Частично оплачено"
                        com.finar.app.domain.TaxAccrualStatus.PAID -> "Отмечено оплаченным"
                    }, color = Ink, fontWeight = FontWeight.SemiBold)
                    balance.payments.forEach { payment ->
                        Text("${payment.paidAt} · ${formatMoney(payment.amount.kopecks)} ₽ · подтверждено пользователем",
                            color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    if (usnPaymentOperations.isNotEmpty()) {
                        Divider(color = BorderSoft)
                        Text("Зарегистрированные платежи УСН", fontWeight = FontWeight.Bold, color = Ink)
                        usnPaymentOperations.take(5).forEach { payment ->
                            Text("${payment.date} · ${formatMoney(payment.amountKopecks)} ₽ · ${payment.description}", color = Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    val payer = loadIpRequisites(context)
                    runCatching {
                        EnpPaymentOrder(
                            payerName = payer.fullName,
                            payerInn = payer.inn,
                            amount = openedPeriod.taxStillDue,
                            paymentDate = LocalDate.now(),
                            taxPeriodTitle = "${openedPeriod.periodLabel} · ${profile.taxYear}",
                            payerBankName = payer.bankName,
                            payerBik = payer.bik,
                            payerAccount = payer.settlementAccount,
                            payerCorrespondentAccount = payer.correspondentAccount
                        )
                    }.onSuccess { order ->
                        if (order.amount.kopecks <= 0L) paymentMessage = "По этому периоду сумма к оплате равна нулю."
                        else {
                            pendingEnpPaymentOrder = order
                            enpPaymentOrderLauncher.launch("ЕНП-${profile.taxYear}-${selectedTaxPeriodIndex?.plus(1)}.pdf")
                        }
                        selectedTaxPeriodIndex = null
                    }.onFailure { paymentMessage = it.message ?: "Заполните ФИО и ИНН в разделе «Реквизиты ИП»." }
                }) { Text("Сформировать платёжное поручение") }
            },
            dismissButton = {
                Row {
                    TextButton(onClick = {
                        val index = selectedTaxPeriodIndex ?: 0
                        paymentEntryAccrualId = "${profile.taxYear}-usn-${index + 1}"
                        paymentEntryAmount = ""
                        paymentEntryError = ""
                        showPaymentEntry = true
                    }) { Text("Зарегистрировать оплату") }
                    TextButton(onClick = { selectedTaxPeriodIndex = null }) { Text("Закрыть") }
                }
            }
        )
    }
    if (showPaymentEntry && openedPeriod != null) {
        AlertDialog(
            onDismissRequest = { showPaymentEntry = false },
            title = { Text("Подтвердить оплату") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Внеси сумму из банковской квитанции или выписки. ФИНИП сохранит её как подтверждённую тобой оплату, но не будет выдавать её за автоматическую сверку с ЕНС.", color = Muted)
                    OutlinedTextField(
                        value = paymentEntryAmount,
                        onValueChange = { paymentEntryAmount = it.filter { ch -> ch.isDigit() || ch == ',' || ch == '.' } },
                        label = { Text("Оплачено, ₽") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    if (paymentEntryError.isNotBlank()) Text(paymentEntryError, color = MaterialTheme.colorScheme.error)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    runCatching {
                        val accrualId = paymentEntryAccrualId ?: error("Не выбран период")
                        val index = selectedTaxPeriodIndex ?: error("Не выбран период")
                        val accrual = storedAccruals.firstOrNull { it.id == accrualId } ?: TaxAccrual(
                            id = accrualId,
                            taxYear = profile.taxYear,
                            periodCode = "Q${index + 1}",
                            title = "Аванс УСН · ${openedPeriod.periodLabel}",
                            kind = if (index == 3) TaxAccrualKind.USN_ANNUAL else TaxAccrualKind.USN_ADVANCE,
                            amount = openedPeriod.taxStillDue,
                            dueDate = usnAccrualDueDate(profile.taxYear, index)
                        )
                        val amount = MoneyAmount.parseRubles(paymentEntryAmount)
                        val payment = TaxAccrualPayment(
                            id = java.util.UUID.randomUUID().toString(),
                            accrualId = accrual.id,
                            amount = amount,
                            paidAt = LocalDate.now(),
                            confirmation = TaxPaymentConfirmation.USER_CONFIRMED
                        )
                        val updatedPayments = TaxAccrualLedger.registerPayment(accrual, storedAccrualPayments, payment)
                        val updatedAccruals = if (storedAccruals.any { it.id == accrual.id }) storedAccruals
                            else storedAccruals + accrual
                        saveTaxAccrualLedger(context, updatedAccruals, updatedPayments)
                        accrualLedgerRevision++
                        paymentMessage = "Оплата сохранена в истории этого периода. Проверь распределение ЕНП в личном кабинете ФНС."
                        showPaymentEntry = false
                    }.onFailure { paymentEntryError = it.message ?: "Не удалось зарегистрировать оплату" }
                }) { Text("Сохранить оплату") }
            },
            dismissButton = { TextButton(onClick = { showPaymentEntry = false }) { Text("Отмена") } }
        )
    }
}

private fun usnAccrualDueDate(taxYear: Int, periodIndex: Int): LocalDate = when (periodIndex) {
    0 -> LocalDate.of(taxYear, 4, 28)
    1 -> LocalDate.of(taxYear, 7, 28)
    2 -> LocalDate.of(taxYear, 10, 28)
    else -> LocalDate.of(taxYear + 1, 4, 28)
}

private const val TAX_ACCRUALS_KEY = "tax_accruals_v1"
private const val TAX_ACCRUAL_PAYMENTS_KEY = "tax_accrual_payments_v1"

private fun loadTaxAccruals(context: Context): List<TaxAccrual> {
    val raw = securePreferences(context).getString(TAX_ACCRUALS_KEY, null) ?: return emptyList()
    val array = JSONArray(raw)
    return (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        TaxAccrual(
            id = item.getString("id"),
            taxYear = item.getInt("taxYear"),
            periodCode = item.getString("periodCode"),
            title = item.getString("title"),
            kind = TaxAccrualKind.valueOf(item.getString("kind")),
            amount = MoneyAmount.fromKopecks(item.getLong("amountKopecks")),
            dueDate = LocalDate.parse(item.getString("dueDate"))
        )
    }
}

private fun loadTaxAccrualPayments(context: Context): List<TaxAccrualPayment> {
    val raw = securePreferences(context).getString(TAX_ACCRUAL_PAYMENTS_KEY, null) ?: return emptyList()
    val array = JSONArray(raw)
    return (0 until array.length()).map { index ->
        val item = array.getJSONObject(index)
        TaxAccrualPayment(
            id = item.getString("id"),
            accrualId = item.getString("accrualId"),
            amount = MoneyAmount.fromKopecks(item.getLong("amountKopecks")),
            paidAt = LocalDate.parse(item.getString("paidAt")),
            confirmation = TaxPaymentConfirmation.valueOf(item.getString("confirmation")),
            externalDocumentId = item.optString("externalDocumentId").takeIf { it.isNotBlank() }
        )
    }
}

private fun saveTaxAccrualLedger(
    context: Context,
    accruals: List<TaxAccrual>,
    payments: List<TaxAccrualPayment>
) {
    val accrualArray = JSONArray().apply {
        accruals.forEach { accrual ->
            put(JSONObject().apply {
                put("id", accrual.id); put("taxYear", accrual.taxYear)
                put("periodCode", accrual.periodCode); put("title", accrual.title)
                put("kind", accrual.kind.name); put("amountKopecks", accrual.amount.kopecks)
                put("dueDate", accrual.dueDate.toString())
            })
        }
    }
    val paymentArray = JSONArray().apply {
        payments.forEach { payment ->
            put(JSONObject().apply {
                put("id", payment.id); put("accrualId", payment.accrualId)
                put("amountKopecks", payment.amount.kopecks); put("paidAt", payment.paidAt.toString())
                put("confirmation", payment.confirmation.name)
                put("externalDocumentId", payment.externalDocumentId ?: "")
            })
        }
    }
    check(securePreferences(context).edit()
        .putString(TAX_ACCRUALS_KEY, accrualArray.toString())
        .putString(TAX_ACCRUAL_PAYMENTS_KEY, paymentArray.toString())
        .commit()) { "Не удалось сохранить историю налоговых оплат" }
}

private fun writeEnpPaymentOrderPdf(context: Context, uri: android.net.Uri, order: EnpPaymentOrder) {
    val output = context.contentResolver.openOutputStream(uri)
        ?: error("Не удалось открыть файл для записи")
    val document = android.graphics.pdf.PdfDocument()
    try {
        val page = document.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, 1).create())
        val canvas = page.canvas
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.BLACK
            textSize = 10f
        }
        val bold = android.graphics.Paint(paint).apply { typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD) }
        var y = 42f
        fun line(label: String, value: String, strong: Boolean = false) {
            canvas.drawText(label, 36f, y, if (strong) bold else paint)
            y += 16f
            value.chunked(88).forEach { part ->
                canvas.drawText(part, 36f, y, if (strong) bold else paint)
                y += 14f
            }
            y += 4f
        }
        canvas.drawText("ПЛАТЁЖНОЕ ПОРУЧЕНИЕ · ЕДИНЫЙ НАЛОГОВЫЙ ПЛАТЁЖ", 36f, y, bold)
        y += 26f
        line("Статус документа", "Подготовлено ФИНИП для самостоятельного заполнения/оплаты в банке. Не является подтверждением исполнения.")
        line("Дата и сумма", "${order.paymentDate} · ${order.amount.toDecimalRubles().toPlainString()} RUB", true)
        line("Плательщик (поле 8)", if (order.payerName.trim().endsWith("(ИП)")) order.payerName else "${order.payerName.trim()} (ИП)", true)
        line("ИНН плательщика", order.payerInn)
        if (order.payerBankName.isNotBlank()) {
            line("Банк плательщика", order.payerBankName)
            line("БИК плательщика", order.payerBik)
            line("Расчётный счёт плательщика", order.payerAccount)
            if (order.payerCorrespondentAccount.isNotBlank()) line("Корреспондентский счёт плательщика", order.payerCorrespondentAccount)
        } else {
            line("Банковские реквизиты плательщика", "Не заполнены в разделе «Реквизиты ИП»; добавьте их для платёжного поручения с расчётного счёта.")
        }
        line("КПП плательщика (поле 102)", order.recipient.payerKpp)
        y += 8f
        line("Банк получателя", order.recipient.bankName)
        line("БИК (поле 14)", order.recipient.bik)
        line("Счёт банка получателя (поле 15)", order.recipient.bankAccount)
        line("Получатель (поле 16)", order.recipient.name)
        line("ИНН / КПП получателя", "${order.recipient.inn} / ${order.recipient.kpp}")
        line("Казначейский счёт (поле 17)", order.recipient.treasuryAccount)
        line("КБК (поле 104)", order.recipient.kbk)
        line("ОКТМО (поле 105)", order.recipient.oktmo)
        line("Статус плательщика (поле 101)", order.recipient.payerStatus)
        line("Основание / период / документ / дата (поля 106–109)", "0 / 0 / 0 / 0")
        line("Назначение платежа (поле 24)", order.recipient.paymentPurpose, true)
        line("Расчётное назначение в ФИНИП", order.taxPeriodTitle)
        y += 12f
        line("Источник реквизитов", order.recipient.sourceVersion)
        line("Важно", "ЕНП зачисляется на единый налоговый счёт. ФНС распределяет деньги по установленной очередности, а не по названию квартала в этом документе.")
        line("Перед оплатой", "Сверьте ИНН плательщика, сумму и актуальное сальдо ЕНС. С 01.04.2026 поле 102 для ЕНП заполняется значением 0.")
        canvas.drawText("ФИНИП · внутренний подготовительный документ, не официальный банковский бланк", 36f, 810f, paint)
        document.finishPage(page)
        document.writeTo(output)
    } finally {
        output.close()
        document.close()
    }
}

private fun loadTaxProfile(context: Context): TaxProfile = try {
    val raw = securePreferences(context).getString(TAX_PROFILE_KEY, null)
    if (raw.isNullOrBlank()) TaxProfile() else JSONObject(raw).let { obj ->
        TaxProfile(
            usnObject = runCatching { UsnObject.valueOf(obj.optString("usnObject", "INCOME")) }.getOrDefault(UsnObject.INCOME),
            region = obj.optString("region", "Тюменская область"),
            municipality = obj.optString("municipality", ""),
            primaryOkved = obj.optString("primaryOkved", ""),
            registrationDate = obj.optString("registrationDate", ""),
            employeesCount = obj.optInt("employeesCount", 0),
            taxYear = obj.optInt("taxYear", 2026)
        )
    }
} catch (error: Exception) { throw IllegalStateException("Не удалось прочитать налоговый профиль", error) }

private fun saveTaxProfile(context: Context, profile: TaxProfile) {
    profile.validate()
    val json = JSONObject().apply {
        put("usnObject", profile.usnObject.name); put("region", profile.region);
        put("municipality", profile.municipality); put("primaryOkved", profile.primaryOkved);
        put("registrationDate", profile.registrationDate); put("employeesCount", profile.employeesCount);
        put("taxYear", profile.taxYear)
    }
    check(securePreferences(context).edit().putString(TAX_PROFILE_KEY, json.toString()).commit()) { "Не удалось сохранить налоговый профиль" }
}
private data class MonthlyFinance(val label: String, val income: Long, val expense: Long)

@Composable
private fun MonthlyFinanceChart(entries: List<StoredOperation>) {
    val today = remember { LocalDate.now() }
    val formatter = remember { java.time.format.DateTimeFormatter.ofPattern("LLL", java.util.Locale("ru")) }
    val months = remember(entries, today) {
        (5 downTo 0).map { offset ->
            val month = today.withDayOfMonth(1).minusMonths(offset.toLong())
            val monthEntries = entries.filter { entry ->
                runCatching { LocalDate.parse(entry.date).withDayOfMonth(1) == month }.getOrDefault(false)
            }
            MonthlyFinance(
                label = month.format(formatter).replaceFirstChar { it.uppercase(java.util.Locale("ru")) },
                income = monthEntries.filter { it.direction == LedgerDirection.INCOME }.sumOf { it.amountKopecks }.coerceAtLeast(0L),
                expense = monthEntries.filter { it.direction == LedgerDirection.EXPENSE }.sumOf { it.amountKopecks }.coerceAtLeast(0L)
            )
        }
    }
    val maxValue = (months.maxOfOrNull { maxOf(it.income, it.expense) } ?: 0L).coerceAtLeast(1L)
    val progress by animateFloatAsState(1f, animationSpec = tween(850), label = "monthly_bars")
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(22.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text("Динамика за 6 месяцев", color = Ink, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                Text("Сравнение поступлений и расходов по месяцам", color = Muted, style = MaterialTheme.typography.bodySmall)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.size(9.dp).background(Green, RoundedCornerShape(50)))
                    Text("Доходы", color = Muted, style = MaterialTheme.typography.labelSmall)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.size(9.dp).background(Color(0xFFE49A78), RoundedCornerShape(50)))
                    Text("Расходы", color = Muted, style = MaterialTheme.typography.labelSmall)
                }
            }
            Row(
                Modifier.fillMaxWidth().height(142.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = androidx.compose.ui.Alignment.Bottom
            ) {
                months.forEach { month ->
                    Column(
                        Modifier.weight(1f).fillMaxHeight(),
                        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Bottom
                    ) {
                        Row(
                            Modifier.weight(1f).fillMaxWidth(),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = androidx.compose.ui.Alignment.Bottom
                        ) {
                            val incomeHeight = (month.income.toDouble() / maxValue.toDouble()).toFloat().coerceIn(0f, 1f) * progress
                            val expenseHeight = (month.expense.toDouble() / maxValue.toDouble()).toFloat().coerceIn(0f, 1f) * progress
                            Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = androidx.compose.ui.Alignment.BottomCenter) {
                                Box(Modifier.fillMaxWidth(0.72f).fillMaxHeight(incomeHeight.coerceAtLeast(if (month.income > 0) 0.035f else 0f)).background(Green, RoundedCornerShape(topStart = 5.dp, topEnd = 5.dp)))
                            }
                            Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = androidx.compose.ui.Alignment.BottomCenter) {
                                Box(Modifier.fillMaxWidth(0.72f).fillMaxHeight(expenseHeight.coerceAtLeast(if (month.expense > 0) 0.035f else 0f)).background(Color(0xFFE49A78), RoundedCornerShape(topStart = 5.dp, topEnd = 5.dp)))
                            }
                        }
                        Spacer(Modifier.height(7.dp))
                        Text(month.label, color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                    }
                }
            }
            if (months.all { it.income == 0L && it.expense == 0L }) {
                Text("Пока нет операций за последние шесть месяцев. График заполнится автоматически.", color = Muted, style = MaterialTheme.typography.bodySmall)
            } else {
                val periodIncome = months.sumOf { it.income }
                val periodExpense = months.sumOf { it.expense }
                Text("За период: доходы ${formatMoney(periodIncome)} ₽ · расходы ${formatMoney(periodExpense)} ₽", color = Ink, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun FinancialDistributionChart(incomeKopecks: Long, expenseKopecks: Long) {
    val total = (incomeKopecks.coerceAtLeast(0L) + expenseKopecks.coerceAtLeast(0L)).coerceAtLeast(0L)
    val incomeTarget = if (total == 0L) 0f else incomeKopecks.coerceAtLeast(0L).toFloat() / total.toFloat()
    val incomeSweep by animateFloatAsState(
        targetValue = incomeTarget * 360f,
        animationSpec = tween(durationMillis = 950),
        label = "income_distribution"
    )
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(22.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text("Структура движения денег", color = Ink, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                Text("Соотношение всех внесённых доходов и расходов", color = Muted, style = MaterialTheme.typography.bodySmall)
            }
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(18.dp)
            ) {
                Box(Modifier.size(124.dp), contentAlignment = androidx.compose.ui.Alignment.Center) {
                    Canvas(Modifier.fillMaxSize()) {
                        val stroke = Stroke(width = 17.dp.toPx())
                        drawArc(
                            color = Color(0xFFEAF0EF),
                            startAngle = -90f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = stroke
                        )
                        if (total > 0L) {
                            drawArc(
                                color = Green,
                                startAngle = -90f,
                                sweepAngle = incomeSweep,
                                useCenter = false,
                                style = stroke
                            )
                            drawArc(
                                color = Color(0xFFE49A78),
                                startAngle = -90f + incomeSweep,
                                sweepAngle = 360f - incomeSweep,
                                useCenter = false,
                                style = stroke
                            )
                        }
                    }
                    Column(horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally) {
                        Text(if (total == 0L) "—" else "${(incomeTarget * 100).toInt()}%", color = Ink, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleLarge)
                        Text("доходы", color = Muted, style = MaterialTheme.typography.labelSmall)
                    }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(11.dp)) {
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.size(9.dp).background(Green, RoundedCornerShape(50)))
                        Column(Modifier.weight(1f)) {
                            Text("Доходы", color = Muted, style = MaterialTheme.typography.labelSmall)
                            Text("${formatMoney(incomeKopecks)} ₽", color = Ink, fontWeight = FontWeight.Bold)
                        }
                    }
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.size(9.dp).background(Color(0xFFE49A78), RoundedCornerShape(50)))
                        Column(Modifier.weight(1f)) {
                            Text("Расходы", color = Muted, style = MaterialTheme.typography.labelSmall)
                            Text("${formatMoney(expenseKopecks)} ₽", color = Ink, fontWeight = FontWeight.Bold)
                        }
                    }
                    Text(
                        if (total == 0L) "Добавьте операции, чтобы увидеть аналитику."
                        else "Данные рассчитаны по операциям, сохранённым в приложении.",
                        color = Muted,
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }
        }
    }
}

@Composable private fun Metric(title: String, value: String, color: Color, modifier: Modifier) {
    Card(
        modifier, colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(18.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(title, color = Muted, style = MaterialTheme.typography.labelMedium)
            Text(value, color = color, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleLarge, maxLines = 1)
        }
    }
}
@Composable private fun SectionTitle(value: String) {
    Text(value, color = Ink, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
}
@Composable private fun EmptyState(title: String, description: String) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, color = Ink, fontWeight = FontWeight.Bold)
            Text(description, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
        }
    }
}
@Composable private fun OperationCard(entry: StoredOperation, counterpartyName: String? = null, accountName: String? = null,
    isReversed: Boolean = false, onReverse: () -> Unit = {}, onEdit: () -> Unit = {}) {
    var confirmReverse by remember(entry.id) { mutableStateOf(false) }
    var showHistory by remember(entry.id) { mutableStateOf(false) }
    val positive = entry.direction == LedgerDirection.INCOME
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp), border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE6ECEF))) {
        Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(entry.description, color = Ink, fontWeight = FontWeight.SemiBold)
                Text(entry.date + " · " + entry.category, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                if (counterpartyName != null) Text("Контрагент: " + counterpartyName, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                if (accountName != null) Text("Счёт: " + accountName, color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                if (entry.source == LedgerSource.BANK_IMPORT) Text("Импортировано из банковской выписки", color = Color(0xFF168568), style = MaterialTheme.typography.labelSmall)
        if (entry.editCount > 0) {
                    Text("Изменено ${entry.editCount} раз · ${entry.updatedAt?.take(10) ?: ""}", color = Color(0xFF65758B), style = MaterialTheme.typography.labelSmall)
                    TextButton(onClick = { showHistory = !showHistory }, contentPadding = PaddingValues(0.dp)) { Text(if (showHistory) "Скрыть историю" else "История изменений") }
                    if (showHistory) entry.editHistory.takeLast(5).asReversed().forEach { change ->
                        Text("Было: $change", color = Color(0xFF65758B), style = MaterialTheme.typography.labelSmall)
                    }
                }
                if (entry.reversalOfId != null) Text("Сторнирующая запись", color = Color(0xFFB85A45), style = MaterialTheme.typography.labelSmall)
                else if (isReversed) Text("Операция сторнирована", color = Color(0xFF65758B), style = MaterialTheme.typography.labelSmall)
                else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onEdit, contentPadding = PaddingValues(0.dp)) { Text("Изменить") }
                    TextButton(onClick = { confirmReverse = true }, contentPadding = PaddingValues(0.dp)) { Text("Сторнировать") }
                }
            }
            Text((if(positive) "+" else "−") + formatMoney(entry.amountKopecks) + " ₽", color = if(positive) Green else Color(0xFFB85A45), fontWeight = FontWeight.Bold)
        }
    }
    if (confirmReverse) {
        AlertDialog(
            onDismissRequest = { confirmReverse = false },
            title = { Text("Сторнировать операцию?") },
            text = { Text("Будет создана отдельная обратная запись. Исходная операция останется в истории.") },
            confirmButton = { TextButton(onClick = { onReverse(); confirmReverse = false }) { Text("Подтвердить") } },
            dismissButton = { TextButton(onClick = { confirmReverse = false }) { Text("Отмена") } }
        )
    }
}
@Composable
private fun EditOperationDialog(
    entry: StoredOperation,
    onDismiss: () -> Unit,
    onSave: (String, String, String) -> Unit
) {
    var description by remember(entry.id) { mutableStateOf(entry.description) }
    var amount by remember(entry.id) { mutableStateOf(BigDecimal.valueOf(entry.amountKopecks, 2).toPlainString()) }
    var category by remember(entry.id) { mutableStateOf(entry.category) }
    var error by remember(entry.id) { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Изменить операцию") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Дата и тип операции остаются неизменными.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF65758B))
                OutlinedTextField(description, { description = it }, label = { Text("Назначение") }, singleLine = true)
                OutlinedTextField(amount, { amount = it.filter { ch -> ch.isDigit() || ch == '.' || ch == ',' }; error = "" }, label = { Text("Сумма, ₽") }, singleLine = true)
                OutlinedTextField(category, { category = it }, label = { Text("Категория") }, singleLine = true)
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
            }
        },
        confirmButton = {
            TextButton(onClick = {
                try {
                    require(description.isNotBlank()) { "Укажите назначение операции" }
                    MoneyAmount.parseRubles(amount)
                    onSave(description, amount, category)
                } catch (e: Exception) { error = e.message ?: "Проверьте сумму" }
            }) { Text("Сохранить") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Отмена") } }
    )
}

@Composable
private fun QuickActionHero(title: String, subtitle: String, symbol: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth()
            .background(Brush.linearGradient(listOf(Color(0xFF123D45), Color(0xFF168568))), RoundedCornerShape(20.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 18.dp, vertical = 17.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
    ) {
        Surface(color = Color(0x33FFFFFF), shape = RoundedCornerShape(14.dp), modifier = Modifier.size(48.dp)) {
            Box(contentAlignment = androidx.compose.ui.Alignment.Center) {
                Text(symbol, color = Color.White, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            }
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, color = Color.White, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
            Text(subtitle, color = Color(0xFFD9F1E8), style = MaterialTheme.typography.bodySmall)
        }
        Text("›", color = Color.White, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Light)
    }
}

@Composable
private fun QuickActionTile(title: String, subtitle: String, symbol: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Card(
        modifier = modifier.clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(18.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Surface(color = AccentSoft, shape = RoundedCornerShape(12.dp), modifier = Modifier.size(38.dp)) {
                Box(contentAlignment = androidx.compose.ui.Alignment.Center) {
                    Text(symbol, color = Green, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                }
            }
            Text(title, color = Ink, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, maxLines = 2)
            Text(subtitle, color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 2)
        }
    }
}

@Composable
private fun InfoCard(title: String, description: String, action: String, onClick: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(18.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, BorderSoft),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 15.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
            ) {
                Surface(color = AccentSoft, shape = RoundedCornerShape(12.dp), modifier = Modifier.size(42.dp)) {
                    Box(contentAlignment = androidx.compose.ui.Alignment.Center) {
                        Text(title.take(1).uppercase(), color = Green, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                    }
                }
                Text(
                    title,
                    modifier = Modifier.weight(1f),
                    color = Ink,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleMedium
                )
            }
            Text(
                description,
                modifier = Modifier.fillMaxWidth(),
                color = Muted,
                style = MaterialTheme.typography.bodySmall
            )
            if (action.isNotBlank()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    Text(action, color = Green, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}


@Composable
private fun WorkActsScreen(
    acts: List<WorkAct>,
    onAdd: (WorkAct) -> Unit,
    onSign: (String) -> Unit,
    onCancel: (String) -> Unit
) {
    var number by remember(acts.size) { mutableStateOf(nextDocumentNumber(acts.map { it.number })) }
    var customer by remember { mutableStateOf("") }
    var inn by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("Все") }
    var error by remember { mutableStateOf("") }
    val visible = acts.filter { act ->
        val query = search.trim()
        val matchesQuery = query.isBlank() || listOf(act.number, act.customerName, act.customerInn.orEmpty(), act.description)
            .any { it.contains(query, ignoreCase = true) }
        val matchesFilter = when (filter) {
            "Черновики" -> act.status == WorkActStatus.DRAFT
            "Подписаны" -> act.status == WorkActStatus.SIGNED
            "Отменены" -> act.status == WorkActStatus.CANCELLED
            else -> true
        }
        matchesQuery && matchesFilter
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SectionTitle("Акты выполненных работ") }
        item { Text("Создавайте записи об оказанных услугах и выполненных работах. Отметка «подписан» ведёт реестр, но не является электронной подписью.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
        item { OutlinedTextField(number, { number = it.filter(Char::isDigit); error = "" }, label = { Text("Номер акта") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(customer, { customer = it; error = "" }, label = { Text("Заказчик") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(inn, { inn = it.filter(Char::isDigit).take(12); error = "" }, label = { Text("ИНН заказчика (необязательно)") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item { OutlinedTextField(description, { description = it; error = "" }, label = { Text("Что выполнено") }, modifier = Modifier.fillMaxWidth(), minLines = 2) }
        item { OutlinedTextField(amount, { amount = it; error = "" }, label = { Text("Сумма, ₽") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
        item {
            Button(onClick = {
                runCatching {
                    val act = WorkAct(
                        id = java.util.UUID.randomUUID().toString(),
                        number = number.trim(),
                        actDate = LocalDate.now(),
                        customerName = customer.trim(),
                        customerInn = inn.trim().takeIf { it.isNotBlank() },
                        description = description.trim(),
                        amount = MoneyAmount.parseRubles(amount)
                    )
                    act.validate()
                    require(acts.none { it.number.equals(act.number, ignoreCase = true) }) { "Акт с таким номером уже есть" }
                    act
                }.onSuccess { act ->
                    onAdd(act)
                    number = nextDocumentNumber(acts.map { it.number })
                    customer = ""; inn = ""; description = ""; amount = ""; error = "Черновик акта сохранён"
                }.onFailure { error = it.message ?: "Проверьте заполнение полей" }
            }, modifier = Modifier.fillMaxWidth()) { Text("Сохранить черновик акта") }
        }
        if (error.isNotBlank()) item { Text(error, color = if (error == "Черновик акта сохранён") Green else MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        item { SectionTitle("Реестр актов · " + acts.size) }
        if (acts.isNotEmpty()) {
            item { OutlinedTextField(search, { search = it }, label = { Text("Поиск по номеру, заказчику или ИНН") }, modifier = Modifier.fillMaxWidth(), singleLine = true) }
            item { LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Все", "Черновики", "Подписаны", "Отменены").forEach { value ->
                    item { FilterChip(selected = filter == value, onClick = { filter = value }, label = { Text(value) }) }
                }
            } }
        }
        if (acts.isEmpty()) item { EmptyState("Актов пока нет", "Создайте первый черновик выше.") }
        else if (visible.isEmpty()) item { EmptyState("Акты не найдены", "Измените запрос или фильтр.") }
        items(visible.sortedByDescending { it.actDate }, key = { it.id }) { act ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Акт №" + act.number, color = Ink, fontWeight = FontWeight.SemiBold)
                        Text(when (act.status) {
                            WorkActStatus.DRAFT -> "Черновик"
                            WorkActStatus.SIGNED -> "Отмечен подписанным"
                            WorkActStatus.CANCELLED -> "Отменён"
                        }, color = when (act.status) {
                            WorkActStatus.DRAFT -> Color(0xFF9A6700)
                            WorkActStatus.SIGNED -> Green
                            WorkActStatus.CANCELLED -> MaterialTheme.colorScheme.error
                        }, style = MaterialTheme.typography.labelSmall)
                    }
                    Text(act.customerName + (act.customerInn?.let { " · ИНН " + it } ?: ""), color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall)
                    Text(act.description, color = Ink)
                    Text(act.amount.toDecimalRubles().toPlainString() + " ₽ · " + act.actDate, color = Ink, fontWeight = FontWeight.SemiBold)
                    if (act.status == WorkActStatus.DRAFT) Row {
                        TextButton(onClick = { onSign(act.id) }) { Text("Отметить подписанным") }
                        TextButton(onClick = { onCancel(act.id) }) { Text("Отменить") }
                    } else if (act.status == WorkActStatus.SIGNED) {
                        TextButton(onClick = { onCancel(act.id) }) { Text("Отменить акт") }
                    }
                }
            }
        }
        item { Text("Это внутренний реестр. Печатный юридически проверенный шаблон акта, ЭДО и электронная подпись — отдельные задачи.", color = Color(0xFF65758B), style = MaterialTheme.typography.bodySmall) }
    }
}
