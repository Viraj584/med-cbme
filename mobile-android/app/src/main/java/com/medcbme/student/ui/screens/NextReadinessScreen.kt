package com.medcbme.student.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.medcbme.student.data.model.NextPaperReadinessDto
import com.medcbme.student.ui.theme.ClinicalColors
import com.medcbme.student.ui.viewmodel.StudentUiState
import java.util.Locale

@Composable
fun NextReadinessScreen(
    uiState: StudentUiState,
    modifier: Modifier = Modifier,
) {
    val profile = uiState.profile
    val papers = uiState.nextPapers

    val problemSolving = profile?.problemSolvingPercent ?: 65.0
    val comprehension = profile?.comprehensionPercent ?: 25.0
    val recall = profile?.recallPercent ?: 10.0

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            val score = profile?.nextReadinessScore ?: 0.0
            val band = profile?.nextReadinessBand ?: "UNKNOWN"
            val bandColor = when (band) {
                "READY" -> ClinicalColors.EligibleEmerald
                "BORDERLINE" -> ClinicalColors.RemedialAmber
                else -> ClinicalColors.DetainedCrimson
            }
            val bandBg = when (band) {
                "READY" -> ClinicalColors.EligibleBg
                "BORDERLINE" -> ClinicalColors.RemedialBg
                else -> ClinicalColors.DetainedBg
            }

            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text(
                                text = "NExT Step 1 Readiness",
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = "Independent >= 50.0% pass required per paper",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Surface(color = bandBg, shape = MaterialTheme.shapes.small) {
                            Text(
                                text = band,
                                style = MaterialTheme.typography.labelMedium,
                                color = bandColor,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            )
                        }
                    }

                    Text(
                        text = String.format(Locale.US, "%.1f%%", score),
                        style = MaterialTheme.typography.headlineSmall,
                        color = bandColor,
                        fontWeight = FontWeight.Bold,
                    )

                    LinearProgressIndicator(
                        progress = { (score.toFloat() / 100f).coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(10.dp),
                        color = bandColor,
                        trackColor = MaterialTheme.colorScheme.surfaceVariant,
                        strokeCap = StrokeCap.Round,
                    )

                    if (profile?.aetcomGatePassed == false) {
                        Text(
                            text = "Readiness capped because AETCOM gatekeeper (< 75%) blocks all phase exams.",
                            style = MaterialTheme.typography.labelMedium,
                            color = ClinicalColors.DetainedCrimson,
                        )
                    }
                }
            }
        }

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
                    Text(
                        text = "NExT Cognitive Domain Alignment",
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Text(
                        text = "NMC NExT blueprint distribution: 60–70% clinical problem-solving, 20–30% comprehension, 5–15% recall.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )

                    CognitiveBarRow(
                        label = "Problem-Solving (Clinical Reasoning)",
                        targetRange = "Target 60–70%",
                        percent = problemSolving,
                        inRange = problemSolving in 60.0..70.0,
                        barColor = ClinicalColors.TealPrimary,
                    )
                    CognitiveBarRow(
                        label = "Comprehension & Pathophysiology",
                        targetRange = "Target 20–30%",
                        percent = comprehension,
                        inRange = comprehension in 20.0..30.0,
                        barColor = ClinicalColors.SlateSecondary,
                    )
                    CognitiveBarRow(
                        label = "Factual Recall",
                        targetRange = "Target 5–15%",
                        percent = recall,
                        inRange = recall in 5.0..15.0,
                        barColor = ClinicalColors.IndigoTertiary,
                    )
                }
            }
        }

        item {
            Text(
                text = "NExT Step 1 — 6-Paper Breakdown",
                style = MaterialTheme.typography.titleMedium,
            )
        }

        if (papers.isEmpty()) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                ) {
                    Text(
                        text = "No NExT Step 1 mock/paper marks synced yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        } else {
            items(papers, key = { "${it.paper}:${it.subject}" }) { paper ->
                NextPaperCard(paper = paper)
            }
        }
    }
}

@Composable
private fun CognitiveBarRow(
    label: String,
    targetRange: String,
    percent: Double,
    inRange: Boolean,
    barColor: Color,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
            )
            Text(
                text = "${String.format(Locale.US, "%.0f%%", percent)} ($targetRange)",
                style = MaterialTheme.typography.labelMedium,
                color = if (inRange) ClinicalColors.EligibleEmerald else ClinicalColors.RemedialAmber,
                fontWeight = FontWeight.SemiBold,
            )
        }
        LinearProgressIndicator(
            progress = { (percent.toFloat() / 100f).coerceIn(0f, 1f) },
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp),
            color = barColor,
            trackColor = MaterialTheme.colorScheme.surfaceVariant,
            strokeCap = StrokeCap.Round,
        )
    }
}

@Composable
private fun NextPaperCard(paper: NextPaperReadinessDto) {
    val passed = paper.passed && paper.scorePercent >= 50.0
    val accent = if (passed) ClinicalColors.EligibleEmerald else ClinicalColors.DetainedCrimson
    val bg = if (passed) ClinicalColors.EligibleBg else ClinicalColors.DetainedBg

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
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (paper.paper.isNotBlank()) "${paper.paper} — ${paper.subject}" else paper.subject,
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Text(
                        text = paper.examType,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Surface(color = bg, shape = MaterialTheme.shapes.small) {
                    Text(
                        text = if (passed) {
                            "${String.format(Locale.US, "%.1f%%", paper.scorePercent)} PASS"
                        } else {
                            "${String.format(Locale.US, "%.1f%%", paper.scorePercent)} < 50%"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = accent,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
            }

            LinearProgressIndicator(
                progress = { (paper.scorePercent.toFloat() / 100f).coerceIn(0f, 1f) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(7.dp),
                color = accent,
                trackColor = MaterialTheme.colorScheme.surfaceVariant,
                strokeCap = StrokeCap.Round,
            )
        }
    }
}
