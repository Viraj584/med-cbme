package com.medcbme.student.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.GppBad
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.medcbme.student.data.security.Ed25519Verifier
import com.medcbme.student.ui.theme.ClinicalColors
import com.medcbme.student.ui.viewmodel.LogbookEntryUi
import com.medcbme.student.ui.viewmodel.StudentUiState
import java.util.Locale

@Composable
fun ProfileScreen(
    uiState: StudentUiState,
    modifier: Modifier = Modifier,
) {
    val profile = uiState.profile
    val timelineItems = uiState.logbookEntries

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(52.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.primaryContainer),
                            contentAlignment = Alignment.Center,
                        ) {
                            val initials = (profile?.fullName ?: "MS")
                                .split(" ")
                                .filter { it.isNotBlank() }
                                .take(2)
                                .joinToString("") { it.first().uppercase() }
                            Text(
                                text = initials.ifBlank { "MS" },
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = profile?.fullName ?: "Student Profile Not Synced",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                text = profile?.email ?: "Tap sync in top bar",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ProfileMetaChip(
                            icon = Icons.Outlined.Badge,
                            label = profile?.rollNumber ?: "Roll N/A",
                            modifier = Modifier.weight(1f),
                        )
                        ProfileMetaChip(
                            icon = Icons.Outlined.School,
                            label = profile?.phase ?: "Phase N/A",
                            modifier = Modifier.weight(1f),
                        )
                    }

                    val statusColor = when (profile?.overallStatus) {
                        "ELIGIBLE" -> ClinicalColors.EligibleEmerald
                        "DETAINED", "BLOCKED_BY_AETCOM" -> ClinicalColors.DetainedCrimson
                        else -> ClinicalColors.RemedialAmber
                    }
                    val statusBg = when (profile?.overallStatus) {
                        "ELIGIBLE" -> ClinicalColors.EligibleBg
                        "DETAINED", "BLOCKED_BY_AETCOM" -> ClinicalColors.DetainedBg
                        else -> ClinicalColors.RemedialBg
                    }

                    Surface(
                        color = statusBg,
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column {
                                Text(
                                    text = "NMC Exam Eligibility: ${profile?.overallStatus ?: "UNKNOWN"}",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = statusColor,
                                )
                                Text(
                                    text = if (profile?.aetcomGatePassed == true) {
                                        "AETCOM gatekeeper passed (>= 75%)"
                                    } else {
                                        "AETCOM gatekeeper blocked — blocks ALL phase exams"
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurface,
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Verified Accomplishment Timeline",
                    style = MaterialTheme.typography.titleMedium,
                )
                Text(
                    text = "${timelineItems.count { it.signatureStatus is Ed25519Verifier.VerificationStatus.Verified }} verified",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }

        if (timelineItems.isEmpty()) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                ) {
                    Text(
                        text = "No clinical or FAP accomplishments recorded yet. Add a bedside case in the Logbook tab.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        } else {
            items(timelineItems, key = { it.entity.localId }) { item ->
                AccomplishmentTimelineCard(item = item)
            }
        }
    }
}

@Composable
private fun ProfileMetaChip(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    modifier: Modifier = Modifier,
) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = MaterialTheme.shapes.small,
        modifier = modifier,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun AccomplishmentTimelineCard(item: LogbookEntryUi) {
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
                Text(
                    text = "${entry.caseCode} • ${entry.branchCode.uppercase()}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold,
                )
                Ed25519Badge(status = item.signatureStatus)
            }

            Text(
                text = entry.title,
                style = MaterialTheme.typography.titleMedium,
            )

            if (entry.facultyName != null) {
                Text(
                    text = "Signed off by ${entry.facultyName} • ${entry.verdict} (${String.format(Locale.US, "%.1f", entry.score)}%)",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Text(
                    text = "Status: ${entry.verdict} • Recorded ${entry.recordedAt.take(10)}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            if (entry.payloadSha256.isNotBlank()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Lock,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(13.dp),
                    )
                    Text(
                        text = "SHA-256: ${entry.payloadSha256.take(16)}...",
                        style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
fun Ed25519Badge(status: Ed25519Verifier.VerificationStatus) {
    val (bg, fg, icon, text) = when (status) {
        Ed25519Verifier.VerificationStatus.Verified -> Quad(
            ClinicalColors.EligibleBg,
            ClinicalColors.EligibleEmerald,
            Icons.Outlined.Verified,
            "Ed25519 Verified",
        )
        Ed25519Verifier.VerificationStatus.Unverified -> Quad(
            ClinicalColors.RemedialBg,
            ClinicalColors.RemedialAmber,
            Icons.Outlined.HourglassTop,
            "Awaiting Sign-Off",
        )
        is Ed25519Verifier.VerificationStatus.Invalid -> Quad(
            ClinicalColors.DetainedBg,
            ClinicalColors.DetainedCrimson,
            Icons.Outlined.GppBad,
            "Invalid Sig",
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
                contentDescription = text,
                tint = fg,
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = text,
                style = MaterialTheme.typography.labelMedium,
                color = fg,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
