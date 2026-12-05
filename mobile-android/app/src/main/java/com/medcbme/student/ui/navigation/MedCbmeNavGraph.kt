package com.medcbme.student.ui.navigation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.medcbme.student.ui.screens.AttendanceGatesScreen
import com.medcbme.student.ui.screens.LogbookScreen
import com.medcbme.student.ui.screens.NextReadinessScreen
import com.medcbme.student.ui.screens.ProfileScreen
import com.medcbme.student.ui.theme.ClinicalColors
import com.medcbme.student.ui.viewmodel.StudentUiState
import com.medcbme.student.ui.viewmodel.StudentViewModel

private enum class StudentTab(
    val route: String,
    val label: String,
    val icon: ImageVector,
) {
    PROFILE("profile", "Profile", Icons.Outlined.Person),
    GATES("gates", "Gates", Icons.Outlined.VerifiedUser),
    LOGBOOK("logbook", "Logbook", Icons.Outlined.MenuBook),
    NEXT("next", "NExT", Icons.Outlined.Assessment),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MedCbmeNavGraph(
    viewModel: StudentViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(uiState.errorMessage, uiState.statusMessage) {
        val message = uiState.errorMessage ?: uiState.statusMessage
        if (!message.isNullOrBlank()) {
            snackbarHostState.showSnackbar(message)
            viewModel.dismissMessage()
        }
    }

    if (!uiState.isAuthenticated) {
        StudentLoginScreen(
            uiState = uiState,
            snackbarHostState = snackbarHostState,
            onLogin = viewModel::login,
            onLoadDemo = viewModel::loadOfflineDemoData,
        )
        return
    }

    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "MedCBME Student",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = uiState.profile?.phase ?: "NMC CBME Competency Portal",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surface,
                ),
                actions = {
                    if (uiState.pendingSyncCount > 0) {
                        Surface(
                            color = ClinicalColors.RemedialBg,
                            shape = MaterialTheme.shapes.small,
                            modifier = Modifier.padding(end = 4.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.CloudOff,
                                    contentDescription = "Pending sync",
                                    tint = ClinicalColors.RemedialAmber,
                                    modifier = Modifier.size(14.dp),
                                )
                                Spacer(Modifier.width(4.dp))
                                Text(
                                    text = "${uiState.pendingSyncCount} queued",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = ClinicalColors.RemedialAmber,
                                )
                            }
                        }
                    }
                    IconButton(
                        onClick = {
                            viewModel.triggerManualSync()
                            viewModel.refreshDashboard()
                        },
                        enabled = !uiState.isRefreshing,
                    ) {
                        if (uiState.isRefreshing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Outlined.Sync,
                                contentDescription = "Sync dashboard",
                            )
                        }
                    }
                    IconButton(onClick = viewModel::logout) {
                        Icon(
                            imageVector = Icons.Outlined.Logout,
                            contentDescription = "Sign out",
                        )
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                StudentTab.entries.forEach { tab ->
                    val selected = currentRoute == tab.route
                    NavigationBarItem(
                        selected = selected,
                        onClick = {
                            navController.navigate(tab.route) {
                                popUpTo(navController.graph.findStartDestination().id) {
                                    saveState = true
                                }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = {
                            if (tab == StudentTab.LOGBOOK && uiState.pendingSyncCount > 0) {
                                BadgedBox(
                                    badge = {
                                        Badge { Text("${uiState.pendingSyncCount}") }
                                    },
                                ) {
                                    Icon(tab.icon, contentDescription = tab.label)
                                }
                            } else {
                                Icon(tab.icon, contentDescription = tab.label)
                            }
                        },
                        label = { Text(tab.label) },
                    )
                }
            }
        },
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = StudentTab.PROFILE.route,
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            composable(StudentTab.PROFILE.route) {
                ProfileScreen(uiState = uiState)
            }
            composable(StudentTab.GATES.route) {
                AttendanceGatesScreen(uiState = uiState)
            }
            composable(StudentTab.LOGBOOK.route) {
                LogbookScreen(
                    uiState = uiState,
                    onFilterSelected = viewModel::setEntryFilter,
                    onAddEntry = viewModel::addBedsideLogbookEntry,
                    onSyncNow = viewModel::triggerManualSync,
                )
            }
            composable(StudentTab.NEXT.route) {
                NextReadinessScreen(uiState = uiState)
            }
        }
    }
}

@Composable
private fun StudentLoginScreen(
    uiState: StudentUiState,
    snackbarHostState: SnackbarHostState,
    onLogin: (String, String) -> Unit,
    onLoadDemo: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf("aarav.sharma@medcbme.edu.in") }
    var password by rememberSaveable { mutableStateOf("") }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(20.dp),
            contentAlignment = Alignment.Center,
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = "MedCBME Student",
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(
                        text = "NMC CBME 2024–2026 Offline Clinical Logbook, 75%/80% Attendance Gates & NExT Step 1 Tracker",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(4.dp))
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("College Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        onClick = { onLogin(email, password) },
                        enabled = !uiState.isLoggingIn && email.isNotBlank() && password.isNotBlank(),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (uiState.isLoggingIn) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary,
                            )
                            Spacer(Modifier.width(8.dp))
                        }
                        Text("Sign In")
                    }
                    OutlinedButton(
                        onClick = onLoadDemo,
                        enabled = !uiState.isLoggingIn,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Preview Offline NMC Student")
                    }
                }
            }
        }
    }
}
