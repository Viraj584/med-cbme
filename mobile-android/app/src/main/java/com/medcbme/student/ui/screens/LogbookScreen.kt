package com.medcbme.student.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CloudDone
import androidx.compose.material.icons.outlined.CloudQueue
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.medcbme.student.data.sync.LogbookSyncWorker
import com.medcbme.student.ui.theme.ClinicalColors
import com.medcbme.student.ui.viewmodel.LogbookEntryUi
import com.medcbme.student.ui.viewmodel.StudentUiState

private val NMC_BRANCHES = listOf(
    "medicine",
    "obgyn",
    "paediatrics",
    "neurosurgery",
    "ent",
    "ophthalmology",
    "orthopaedics",
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LogbookScreen(
    uiState: StudentUiState,
    onFilterSelected: (String) -> Unit,
    onAddEntry: (
        caseCode: String,
        branchCode: String,
        entryType: String,
        title: String,
        patientSummary: String,
        clinicalFindings: String,
        aetcomReflection: String,
    ) -> Unit,
    onSyncNow: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var showAddSheet by remember { mutableStateOf(false) }

    val filteredEntries = remember(uiState.logbookEntries, uiState.selectedEntryFilter) {
        when (uiState.selectedEntryFilter) {
            "CLINICAL" -> uiState.logbookEntries.filter { it.entity.entryType == "CLINICAL" }
            "FAP" -> uiState.logbookEntries.filter { it.entity.entryType == "FAP" }
            else -> uiState.logbookEntries
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 88.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (uiState.pendingSyncCount > 0) {
                item {
                    Surface(
                        color = ClinicalColors.RemedialBg,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${uiState.pendingSyncCount} offline entry queued",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = ClinicalColors.RemedialAmber,
                                )
                                Text(
                                    text = "Stored in Room SQLite; WorkManager uploads automatically when ward connectivity returns.",
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            }
                            TextButton(onClick = onSyncNow) {
                                Text("Sync Now")
                            }
                        }
                    }
                }
            }

            item {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf("ALL" to "All Cases", "CLINICAL" to "Bedside Clinical", "FAP" to "Family Adoption (FAP)").forEach { (key, label) ->
                        FilterChip(
                            selected = uiState.selectedEntryFilter == key,
                            onClick = { onFilterSelected(key) },
                            label = { Text(label) },
                        )
                    }
                }
            }

            if (filteredEntries.isEmpty()) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                    ) {
                        Text(
                            text = "No logbook cases in this view. Tap + to record an offline bedside or FAP encounter.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(16.dp),
                        )
                    }
                }
            } else {
                items(filteredEntries, key = { it.entity.localId }) { item ->
                    LogbookEntryCard(item = item)
                }
            }
        }

        FloatingActionButton(
            onClick = { showAddSheet = true },
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(16.dp),
        ) {
            Icon(Icons.Outlined.Add, contentDescription = "Add bedside or FAP case")
        }
    }

    if (showAddSheet) {
        ModalBottomSheet(onDismissRequest = { showAddSheet = false }) {
            AddBedsideCaseSheet(
                isSubmitting = uiState.isSubmittingLogbook,
                onDismiss = { showAddSheet = false },
                onSubmit = { caseCode, branchCode, entryType, title, summary, findings, aetcom ->
                    onAddEntry(caseCode, branchCode, entryType, title, summary, findings, aetcom)
                    showAddSheet = false
                },
            )
        }
    }
}

@Composable
private fun LogbookEntryCard(item: LogbookEntryUi) {
    val entry = item.entity
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Surface(
                        color = MaterialTheme.colorScheme.secondaryContainer,
                        shape = MaterialTheme.shapes.small,
                    ) {
                        Text(
                            text = entry.entryType,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        )
                    }
                    Text(
                        text = "${entry.caseCode} • ${entry.branchCode.uppercase()}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.align(Alignment.CenterVertically),
                    )
                }
                WorkManagerSyncBadge(syncStatus = entry.syncStatus)
            }

            Text(
                text = entry.title,
                style = MaterialTheme.typography.titleMedium,
            )

            Text(
                text = entry.patientSummary,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            Text(
                text = "Findings: ${entry.clinicalFindings}",
                style = MaterialTheme.typography.bodyMedium,
            )

            if (entry.aetcomReflection.isNotBlank()) {
                Text(
                    text = "AETCOM: ${entry.aetcomReflection}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = entry.syncError ?: "Recorded ${entry.recordedAt.take(10)}",
                    style = MaterialTheme.typography.labelMedium,
                    color = if (entry.syncError != null) ClinicalColors.DetainedCrimson else MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Ed25519Badge(status = item.signatureStatus)
            }
        }
    }
}

@Composable
private fun WorkManagerSyncBadge(syncStatus: String) {
    val (bg, fg, icon, label) = when (syncStatus) {
        LogbookSyncWorker.SYNC_STATUS_SYNCED -> SyncVisual(
            ClinicalColors.EligibleBg,
            ClinicalColors.EligibleEmerald,
            Icons.Outlined.CloudDone,
            "Synced",
        )
        LogbookSyncWorker.SYNC_STATUS_SYNCING -> SyncVisual(
            ClinicalColors.SlateContainer,
            ClinicalColors.SlateSecondary,
            Icons.Outlined.Sync,
            "Syncing",
        )
        LogbookSyncWorker.SYNC_STATUS_FAILED -> SyncVisual(
            ClinicalColors.DetainedBg,
            ClinicalColors.DetainedCrimson,
            Icons.Outlined.ErrorOutline,
            "Retry Queued",
        )
        else -> SyncVisual(
            ClinicalColors.RemedialBg,
            ClinicalColors.RemedialAmber,
            Icons.Outlined.CloudQueue,
            "Queued Offline",
        )
    }

    Surface(color = bg, shape = MaterialTheme.shapes.small) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = fg,
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = fg,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

private data class SyncVisual(
    val bg: androidx.compose.ui.graphics.Color,
    val fg: androidx.compose.ui.graphics.Color,
    val icon: androidx.compose.ui.graphics.vector.ImageVector,
    val label: String,
)

@Composable
private fun AddBedsideCaseSheet(
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (
        caseCode: String,
        branchCode: String,
        entryType: String,
        title: String,
        patientSummary: String,
        clinicalFindings: String,
        aetcomReflection: String,
    ) -> Unit,
) {
    var entryType by rememberSaveable { mutableStateOf("CLINICAL") }
    var branchCode by rememberSaveable { mutableStateOf("medicine") }
    var caseCode by rememberSaveable { mutableStateOf("MED-204") }
    var title by rememberSaveable { mutableStateOf("") }
    var patientSummary by rememberSaveable { mutableStateOf("") }
    var clinicalFindings by rememberSaveable { mutableStateOf("") }
    var aetcomReflection by rememberSaveable { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "Add Offline Bedside / FAP Case",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
        )
        Text(
            text = "Saved locally in Room immediately and synced by WorkManager when connectivity returns.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("CLINICAL" to "Bedside Clinical", "FAP" to "Family Adoption (FAP)").forEach { (type, label) ->
                FilterChip(
                    selected = entryType == type,
                    onClick = { entryType = type },
                    label = { Text(label) },
                )
            }
        }

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            NMC_BRANCHES.forEach { branch ->
                FilterChip(
                    selected = branchCode == branch,
                    onClick = { branchCode = branch },
                    label = { Text(branch.uppercase()) },
                )
            }
        }

        OutlinedTextField(
            value = caseCode,
            onValueChange = { caseCode = it },
            label = { Text("Case / Competency Code (e.g. MED-204, FAP-109)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Clinical Case Title") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = patientSummary,
            onValueChange = { patientSummary = it },
            label = { Text("Patient Vignette & Vitals") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = clinicalFindings,
            onValueChange = { clinicalFindings = it },
            label = { Text("Examination Findings & Management Plan") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = aetcomReflection,
            onValueChange = { aetcomReflection = it },
            label = { Text("AETCOM Communication Reflection (optional)") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth(),
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedButton(
                onClick = onDismiss,
                modifier = Modifier.weight(1f),
            ) {
                Text("Cancel")
            }
            Button(
                onClick = {
                    onSubmit(
                        caseCode,
                        branchCode,
                        entryType,
                        title,
                        patientSummary,
                        clinicalFindings,
                        aetcomReflection,
                    )
                },
                enabled = !isSubmitting &&
                    caseCode.isNotBlank() &&
                    title.isNotBlank() &&
                    patientSummary.isNotBlank() &&
                    clinicalFindings.isNotBlank(),
                modifier = Modifier.weight(1f),
            ) {
                Text("Queue Offline")
            }
        }
        Spacer(Modifier.height(20.dp))
    }
}
