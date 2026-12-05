package com.medcbme.student.ui.screens

import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ReportProblem
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.medcbme.student.data.local.AttendanceGateEntity
import com.medcbme.student.ui.theme.ClinicalColors
import com.medcbme.student.ui.viewmodel.StudentUiState
import java.util.Locale

@Composable
fun AttendanceGatesScreen(
    uiState: StudentUiState,
    modifier: Modifier = Modifier,
) {
    val gates = uiState.attendanceGates
    val detentionAlerts = gates.filter { it.status == "DETAINED" || it.blocksAllExams }
    val remedialAlerts = gates.filter { it.status == "REMEDIAL_REQUIRED" }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (detentionAlerts.isNotEmpty()) {
            item {
                AlertBannerCard(
                    title = "Detention / Gatekeeper Block",
                    alerts = detentionAlerts.map { gate ->
                        buildString {
                            append("${gate.component}: ${gate.reason}")
                            if (gate.parentNoticeRequired) {
                                append(" (Parent notice required < 60%)")
                            }
                        }
                    },
                    background = ClinicalColors.DetainedBg,
                    foreground = ClinicalColors.DetainedCrimson,
                    icon = Icons.Outlined.ReportProblem,
                )
            }
        }

        if (remedialAlerts.isNotEmpty()) {
            item {
                AlertBannerCard(
                    title = "Remedial Attendance Required (60%–74.9%)",
                    alerts = remedialAlerts.map { "${it.component} (${it.branchCode}): ${it.reason}" },
                    background = ClinicalColors.RemedialBg,
                    foreground = ClinicalColors.RemedialAmber,
                    icon = Icons.Outlined.WarningAmber,
                )
            }
        }

        item {
            Text(
                text = "NMC CBME 75% / 80% Attendance Gates",
                style = MaterialTheme.typography.titleMedium,
            )
            Text(
                text = "Theory, Foundation, AETCOM & Electives require >= 75%. Clinical, Practical & FAP require >= 80%.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        if (gates.isEmpty()) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                ) {
                    Text(
                        text = "No attendance gate records synced yet. Tap sync to fetch NMC attendance status.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        } else {
            items(gates, key = { it.gateKey }) { gate ->
                AttendanceGateCard(gate = gate)
            }
        }
    }
}

@Composable
private fun AlertBannerCard(
    title: String,
    alerts: List<String>,
    background: Color,
    foreground: Color,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
) {
    Surface(
        color = background,
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = title,
                    tint = foreground,
                    modifier = Modifier.size(20.dp),
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = foreground,
                    fontWeight = FontWeight.Bold,
                )
            }
            alerts.forEach { message ->
                Text(
                    text = "• $message",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
            }
        }
    }
}

@Composable
private fun AttendanceGateCard(gate: AttendanceGateEntity) {
    val ringColor = when (gate.status) {
        "ELIGIBLE" -> ClinicalColors.EligibleEmerald
        "DETAINED", "BLOCKED" -> ClinicalColors.DetainedCrimson
        else -> ClinicalColors.RemedialAmber
    }
    val trackColor = MaterialTheme.colorScheme.surfaceVariant
    val thresholdColor = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.45f)

    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(
                modifier = Modifier.size(82.dp),
                contentAlignment = Alignment.Center,
            ) {
                Canvas(modifier = Modifier.size(82.dp)) {
                    val strokeWidth = 9.dp.toPx()
                    drawArc(
                        color = trackColor,
                        startAngle = -90f,
                        sweepAngle = 360f,
                        useCenter = false,
                        style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
                    )

                    val thresholdAngle = (gate.requiredPercent.toFloat().coerceIn(0f, 100f) / 100f) * 360f
                    drawArc(
                        color = thresholdColor,
                        startAngle = -90f + thresholdAngle - 2f,
                        sweepAngle = 4f,
                        useCenter = false,
                        style = Stroke(width = strokeWidth + 3.dp.toPx(), cap = StrokeCap.Butt),
                    )

                    val sweep = (gate.attendedPercent.toFloat().coerceIn(0f, 100f) / 100f) * 360f
                    drawArc(
                        color = ringColor,
                        startAngle = -90f,
                        sweepAngle = sweep,
                        useCenter = false,
                        style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
                    )
                }

                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = String.format(Locale.US, "%.0f%%", gate.attendedPercent),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = ringColor,
                    )
                    Text(
                        text = "req ${gate.requiredPercent.toInt()}%",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = componentDisplayName(gate.component),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    if (gate.component == "AETCOM") {
                        Surface(
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Shield,
                                    contentDescription = "Gatekeeper",
                                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.size(12.dp),
                                )
                                Text(
                                    text = "Gatekeeper",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                            }
                        }
                    }
                }

                Text(
                    text = "${gate.attendedSessions} / ${gate.totalSessions} sessions • ${gate.branchCode.uppercase()}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                Text(
                    text = gate.reason,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )

                if (gate.component == "ELECTIVES" || gate.component == "FAP") {
                    Text(
                        text = if (gate.logbookVerified) "Logbook verified" else "Logbook verification pending",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (gate.logbookVerified) ClinicalColors.EligibleEmerald else ClinicalColors.RemedialAmber,
                    )
                }
                Spacer(Modifier.height(1.dp))
            }
        }
    }
}

private fun componentDisplayName(component: String): String = when (component.uppercase()) {
    "THEORY" -> "Theory Lectures"
    "CLINICAL" -> "Clinical Postings"
    "PRACTICAL" -> "Practical / Labs"
    "AETCOM" -> "AETCOM Module"
    "FAP" -> "Family Adoption (FAP)"
    "ELECTIVES" -> "Electives"
    "FOUNDATION" -> "Foundation Course"
    else -> component
}
