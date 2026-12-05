package com.medcbme.student.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object ClinicalColors {
    val TealPrimary = Color(0xFF0F766E)
    val TealContainer = Color(0xFFCCFBF1)
    val OnTealContainer = Color(0xFF042F2E)

    val SlateSecondary = Color(0xFF0369A1)
    val SlateContainer = Color(0xFFE0F2FE)
    val OnSlateContainer = Color(0xFF082F49)

    val IndigoTertiary = Color(0xFF4338CA)
    val IndigoContainer = Color(0xFFE0E7FF)

    val SurfaceLight = Color(0xFFF8FAFC)
    val CardLight = Color(0xFFFFFFFF)
    val OutlineLight = Color(0xFFE2E8F0)
    val TextPrimaryLight = Color(0xFF0F172A)
    val TextMutedLight = Color(0xFF475569)

    val EligibleEmerald = Color(0xFF059669)
    val EligibleBg = Color(0xFFD1FAE5)
    val RemedialAmber = Color(0xFFD97706)
    val RemedialBg = Color(0xFFFEF3C7)
    val DetainedCrimson = Color(0xFFDC2626)
    val DetainedBg = Color(0xFFFEE2E2)
}

private val LightClinicalColorScheme = lightColorScheme(
    primary = ClinicalColors.TealPrimary,
    onPrimary = Color.White,
    primaryContainer = ClinicalColors.TealContainer,
    onPrimaryContainer = ClinicalColors.OnTealContainer,
    secondary = ClinicalColors.SlateSecondary,
    onSecondary = Color.White,
    secondaryContainer = ClinicalColors.SlateContainer,
    onSecondaryContainer = ClinicalColors.OnSlateContainer,
    tertiary = ClinicalColors.IndigoTertiary,
    onTertiary = Color.White,
    tertiaryContainer = ClinicalColors.IndigoContainer,
    background = ClinicalColors.SurfaceLight,
    onBackground = ClinicalColors.TextPrimaryLight,
    surface = ClinicalColors.CardLight,
    onSurface = ClinicalColors.TextPrimaryLight,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = ClinicalColors.TextMutedLight,
    outline = ClinicalColors.OutlineLight,
    error = ClinicalColors.DetainedCrimson,
    errorContainer = ClinicalColors.DetainedBg,
    onErrorContainer = Color(0xFF7F1D1D),
)

private val DarkClinicalColorScheme = darkColorScheme(
    primary = Color(0xFF2DD4BF),
    onPrimary = Color(0xFF042F2E),
    primaryContainer = Color(0xFF115E59),
    onPrimaryContainer = Color(0xFFCCFBF1),
    secondary = Color(0xFF38BDF8),
    onSecondary = Color(0xFF082F49),
    secondaryContainer = Color(0xFF075985),
    onSecondaryContainer = Color(0xFFE0F2FE),
    tertiary = Color(0xFF818CF8),
    background = Color(0xFF0F172A),
    onBackground = Color(0xFFF8FAFC),
    surface = Color(0xFF1E293B),
    onSurface = Color(0xFFF8FAFC),
    surfaceVariant = Color(0xFF334155),
    onSurfaceVariant = Color(0xFFCBD5E1),
    outline = Color(0xFF475569),
    error = Color(0xFFF87171),
    errorContainer = Color(0xFF7F1D1D),
    onErrorContainer = Color(0xFFFEE2E2),
)

private val ClinicalTypography = Typography(
    headlineSmall = TextStyle(
        fontSize = 22.sp,
        lineHeight = 28.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.2).sp,
    ),
    titleMedium = TextStyle(
        fontSize = 16.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.Normal,
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        lineHeight = 16.sp,
        fontWeight = FontWeight.Medium,
    ),
)

private val ClinicalShapes = Shapes(
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(20.dp),
)

@Composable
fun MedCbmeTheme(
    darkTheme: Boolean = false,
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkClinicalColorScheme else LightClinicalColorScheme,
        typography = ClinicalTypography,
        shapes = ClinicalShapes,
        content = content,
    )
}
