package com.emaihl.kutuphane

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Book
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            EmaihlNativeApp()
        }
    }
}

private enum class NativeRole {
    ADMIN,
    STUDENT,
}

private enum class NativeTab(
    val title: String,
    val icon: ImageVector,
) {
    HOME("Ana", Icons.Outlined.Home),
    BOOKS("Kitaplar", Icons.Outlined.Book),
    STUDENTS("Öğrenciler", Icons.Outlined.People),
    LOANS("Ödünç", Icons.Outlined.SwapHoriz),
    NOTIFICATIONS("Bildirim", Icons.Outlined.Notifications),
    PROFILE("Profil", Icons.Outlined.Person),
}

private data class DashboardMetric(
    val title: String,
    val value: String,
    val accent: Color,
)

private data class NativeBook(
    val title: String,
    val author: String,
    val status: String,
    val emoji: String,
)

private data class NativeStudent(
    val name: String,
    val grade: String,
    val role: String,
)

private data class NativeLoan(
    val bookTitle: String,
    val borrower: String,
    val dueDate: String,
    val status: String,
)

private data class NativeNotification(
    val title: String,
    val body: String,
)

private val appDarkScheme = darkColorScheme(
    primary = Color(0xFF10B981),
    secondary = Color(0xFF34D399),
    tertiary = Color(0xFF2DD4BF),
    background = Color(0xFF020617),
    surface = Color(0xFF0F172A),
    surfaceVariant = Color(0xFF111827),
    onPrimary = Color.White,
    onBackground = Color(0xFFF8FAFC),
    onSurface = Color(0xFFF8FAFC),
)

@Composable
private fun EmaihlNativeApp() {
    MaterialTheme(
        colorScheme = appDarkScheme,
        typography = MaterialTheme.typography,
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.background,
        ) {
            var selectedRole by remember { mutableStateOf(NativeRole.STUDENT) }
            var selectedTab by remember { mutableStateOf(NativeTab.HOME) }

            NativeHomeScreen(
                selectedRole = selectedRole,
                selectedTab = selectedTab,
                onRoleChange = { selectedRole = it },
                onTabChange = { selectedTab = it },
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NativeHomeScreen(
    selectedRole: NativeRole,
    selectedTab: NativeTab,
    onRoleChange: (NativeRole) -> Unit,
    onTabChange: (NativeTab) -> Unit,
) {
    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = "EMAİHL Kütüphane",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Black,
                        )
                        Text(
                            text = "Native Android MVP",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar(
                modifier = Modifier.navigationBarsPadding(),
                containerColor = MaterialTheme.colorScheme.surface,
            ) {
                NativeTab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = selectedTab == tab,
                        onClick = { onTabChange(tab) },
                        icon = {
                            androidx.compose.material3.Icon(
                                imageVector = tab.icon,
                                contentDescription = tab.title,
                            )
                        },
                        label = { Text(tab.title) },
                    )
                }
            }
        },
        containerColor = MaterialTheme.colorScheme.background,
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                RoleSwitcher(
                    selectedRole = selectedRole,
                    onRoleChange = onRoleChange,
                )
            }

            item {
                StatusHero(selectedRole = selectedRole)
            }

            when (selectedTab) {
                NativeTab.HOME -> {
                    item {
                        MetricsSection(selectedRole = selectedRole)
                    }
                    item {
                        SectionTitle("Bugünkü duyuru")
                    }
                    item {
                        AnnouncementCard()
                    }
                }

                NativeTab.BOOKS -> {
                    item { SectionTitle("Kitaplar") }
                    items(sampleBooks) { book ->
                        BookRow(book = book)
                    }
                }

                NativeTab.STUDENTS -> {
                    item { SectionTitle(if (selectedRole == NativeRole.ADMIN) "Öğrenciler" else "Takip ettiklerin") }
                    items(sampleStudents) { student ->
                        StudentRow(student = student)
                    }
                }

                NativeTab.LOANS -> {
                    item { SectionTitle("Ödünç hareketleri") }
                    items(sampleLoans) { loan ->
                        LoanRow(loan = loan)
                    }
                }

                NativeTab.NOTIFICATIONS -> {
                    item { SectionTitle("Bildirim merkezi") }
                    items(sampleNotifications) { notification ->
                        NotificationRow(notification = notification)
                    }
                }

                NativeTab.PROFILE -> {
                    item { SectionTitle("Profil ve cihaz") }
                    item {
                        ProfileCard(selectedRole = selectedRole)
                    }
                    item {
                        FeatureFlagsCard()
                    }
                }
            }

            item {
                Spacer(modifier = Modifier.height(12.dp))
            }
        }
    }
}

@Composable
private fun RoleSwitcher(
    selectedRole: NativeRole,
    onRoleChange: (NativeRole) -> Unit,
) {
    Card(
        shape = RoundedCornerShape(28.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FilterChip(
                selected = selectedRole == NativeRole.STUDENT,
                onClick = { onRoleChange(NativeRole.STUDENT) },
                label = { Text("Öğrenci görünümü") },
                leadingIcon = {
                    androidx.compose.material3.Icon(
                        imageVector = Icons.Outlined.Person,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.16f),
                    selectedLabelColor = MaterialTheme.colorScheme.onSurface,
                ),
            )
            FilterChip(
                selected = selectedRole == NativeRole.ADMIN,
                onClick = { onRoleChange(NativeRole.ADMIN) },
                label = { Text("Yönetici görünümü") },
                leadingIcon = {
                    androidx.compose.material3.Icon(
                        imageVector = Icons.Outlined.AdminPanelSettings,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.16f),
                    selectedLabelColor = MaterialTheme.colorScheme.onSurface,
                ),
            )
        }
    }
}

@Composable
private fun StatusHero(selectedRole: NativeRole) {
    Card(
        shape = RoundedCornerShape(32.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    brush = androidx.compose.ui.graphics.Brush.linearGradient(
                        colors = listOf(Color(0xFF0F172A), Color(0xFF111827), Color(0xFF052E2B)),
                    ),
                )
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            AssistChip(
                onClick = {},
                label = { Text("Doğrudan Native Android") },
                colors = AssistChipDefaults.assistChipColors(
                    containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f),
                    labelColor = MaterialTheme.colorScheme.onSurface,
                ),
            )
            Text(
                text = if (selectedRole == NativeRole.ADMIN) {
                    "Yönetici paneli artık WebView değil, gerçek Android ekranlarıyla açılıyor."
                } else {
                    "Öğrenci deneyimi artık doğrudan native bileşenlerle hazırlanıyor."
                },
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = "Bu ilk native iskelet sürümü. Sonraki adımda gerçek API, giriş, kitap işlemleri, bildirimler ve biyometrik akış doğrudan Android katmanına taşınacak.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.82f),
            )
        }
    }
}

@Composable
private fun MetricsSection(selectedRole: NativeRole) {
    val metrics = if (selectedRole == NativeRole.ADMIN) {
        listOf(
            DashboardMetric("Toplam kitap", "1.284", Color(0xFF38BDF8)),
            DashboardMetric("Aktif öğrenci", "412", Color(0xFF10B981)),
            DashboardMetric("Bekleyen rapor", "8", Color(0xFFF59E0B)),
        )
    } else {
        listOf(
            DashboardMetric("Okuduğun kitap", "14", Color(0xFF38BDF8)),
            DashboardMetric("Kaydedilen gönderi", "9", Color(0xFFEC4899)),
            DashboardMetric("Yeni bildirim", "3", Color(0xFF10B981)),
        )
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle("Özet")
        metrics.forEach { metric ->
            MetricCard(metric = metric)
        }
    }
}

@Composable
private fun MetricCard(metric: DashboardMetric) {
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(14.dp)
                    .clip(RoundedCornerShape(99.dp))
                    .background(metric.accent),
            )
            Spacer(modifier = Modifier.width(12.dp))
            Column {
                Text(
                    text = metric.title,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.74f),
                )
                Text(
                    text = metric.value,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Black,
                )
            }
        }
    }
}

@Composable
private fun AnnouncementCard() {
    Card(
        shape = RoundedCornerShape(28.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                androidx.compose.material3.Icon(
                    imageVector = Icons.Outlined.Campaign,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text(
                    text = "Yeni kitaplar geldi",
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleMedium,
                )
            }
            Text(
                text = "Roman, bilim ve sanat kategorilerinde yeni eserler eklendi. Native sürümde bu duyuru alanı doğrudan API'den beslenecek.",
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.82f),
            )
        }
    }
}

@Composable
private fun BookRow(book: NativeBook) {
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(text = book.emoji, style = MaterialTheme.typography.headlineMedium)
            Spacer(modifier = Modifier.width(14.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(text = book.title, fontWeight = FontWeight.Bold)
                Text(
                    text = book.author,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                )
            }
            AssistChip(
                onClick = {},
                label = { Text(book.status) },
                colors = AssistChipDefaults.assistChipColors(
                    containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                ),
            )
        }
    }
}

@Composable
private fun StudentRow(student: NativeStudent) {
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(text = student.name, fontWeight = FontWeight.Bold)
            Text(
                text = "${student.grade} • ${student.role}",
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.72f),
            )
        }
    }
}

@Composable
private fun LoanRow(loan: NativeLoan) {
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(text = loan.bookTitle, fontWeight = FontWeight.Bold)
            Text(
                text = "Alan: ${loan.borrower}",
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.78f),
            )
            Text(
                text = "Teslim: ${loan.dueDate} • ${loan.status}",
                color = MaterialTheme.colorScheme.primary,
            )
        }
    }
}

@Composable
private fun NotificationRow(notification: NativeNotification) {
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(text = notification.title, fontWeight = FontWeight.Bold)
            Text(
                text = notification.body,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f),
            )
        }
    }
}

@Composable
private fun ProfileCard(selectedRole: NativeRole) {
    Card(
        shape = RoundedCornerShape(28.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                text = if (selectedRole == NativeRole.ADMIN) "Yönetici hesabı" else "Öğrenci hesabı",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
            Text(text = "Biyometrik oturum, push ayarları ve kamera/mikrofon izinleri bu profilden yönetilecek.")
            Text(
                text = "Durum: Native taşıma aşaması aktif",
                color = MaterialTheme.colorScheme.primary,
            )
        }
    }
}

@Composable
private fun FeatureFlagsCard() {
    Card(
        shape = RoundedCornerShape(28.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = "Sıradaki native özellikler",
                fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.titleMedium,
            )
            Text("• Gerçek giriş akışı")
            Text("• API tabanlı kitap/öğrenci/ödünç listeleri")
            Text("• Android bildirim kanalları ve FCM")
            Text("• BiometricPrompt ile gerçek parmak izi / yüz tanıma")
            Text("• Kamera ve mikrofon izinlerinin native yönetimi")
        }
    }
}

@Composable
private fun SectionTitle(title: String) {
    Text(
        text = title,
        style = MaterialTheme.typography.titleLarge,
        fontWeight = FontWeight.Black,
        modifier = Modifier.padding(horizontal = 4.dp),
    )
}

private val sampleBooks = listOf(
    NativeBook("Kürk Mantolu Madonna", "Sabahattin Ali", "Ödünçte", "📕"),
    NativeBook("Sefiller", "Victor Hugo", "Rafta", "📘"),
    NativeBook("Saatleri Ayarlama Enstitüsü", "Ahmet Hamdi Tanpınar", "Rafta", "📚"),
)

private val sampleStudents = listOf(
    NativeStudent("Ahmet Yılmaz", "10-A", "Öğrenci"),
    NativeStudent("Elif Kaya", "11-B", "Öğrenci"),
    NativeStudent("Ayşe Demir", "Öğretmen", "Danışman"),
)

private val sampleLoans = listOf(
    NativeLoan("Kürk Mantolu Madonna", "Ahmet Yılmaz", "28 Nisan 2026", "Aktif"),
    NativeLoan("Sefiller", "Elif Kaya", "30 Nisan 2026", "Gecikmeye yakın"),
)

private val sampleNotifications = listOf(
    NativeNotification("Yeni mesaj", "Elif sana yeni bir mesaj gönderdi."),
    NativeNotification("Duyuru", "Kütüphaneye bu hafta 50 yeni eser eklendi."),
    NativeNotification("Biyometrik giriş", "Bu cihaz için native biyometrik destek hazırlanıyor."),
)
