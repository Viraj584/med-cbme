package com.medcbme.student.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class LoginRequest(
    val email: String,
    val password: String,
)

@Serializable
data class RefreshTokenRequest(
    @SerialName("refresh_token") val refreshToken: String,
)

@Serializable
data class AuthTokenResponse(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String? = null,
    @SerialName("token_type") val tokenType: String = "Bearer",
    @SerialName("expires_in") val expiresIn: Long = 3600L,
    val user: UserProfileDto? = null,
)

@Serializable
data class UserProfileDto(
    val id: String,
    val email: String,
    @SerialName("full_name") val fullName: String,
    val role: String,
    @SerialName("roll_number") val rollNumber: String? = null,
    val phase: String? = null,
    @SerialName("primary_branch_code") val primaryBranchCode: String? = null,
    @SerialName("ed25519_public_key") val ed25519PublicKey: String? = null,
    @SerialName("is_active") val isActive: Boolean = true,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class AttendanceGateDto(
    val id: String = "",
    val component: String,
    @SerialName("branch_code") val branchCode: String = "ALL",
    @SerialName("attended_sessions") val attendedSessions: Int,
    @SerialName("total_sessions") val totalSessions: Int,
    @SerialName("attended_percent") val attendedPercent: Double,
    @SerialName("logbook_verified") val logbookVerified: Boolean = true,
    val status: String,
    @SerialName("required_percent") val requiredPercent: Double,
    @SerialName("blocks_all_exams") val blocksAllExams: Boolean = false,
    @SerialName("parent_notice_required") val parentNoticeRequired: Boolean = false,
    val reason: String = "",
    @SerialName("faculty_ed25519_sig") val facultyEd25519Sig: String? = null,
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class ExamMarkDto(
    val id: String = "",
    @SerialName("branch_code") val branchCode: String,
    @SerialName("subject_name") val subjectName: String,
    @SerialName("exam_type") val examType: String,
    @SerialName("theory_marks") val theoryMarks: Double,
    @SerialName("theory_max") val theoryMax: Double = 100.0,
    @SerialName("practical_marks") val practicalMarks: Double = 0.0,
    @SerialName("practical_max") val practicalMax: Double = 100.0,
    @SerialName("theory_percent") val theoryPercent: Double = 0.0,
    @SerialName("practical_percent") val practicalPercent: Double = 0.0,
    @SerialName("combined_percent") val combinedPercent: Double = 0.0,
    val passed: Boolean = false,
    val status: String = "",
    @SerialName("failure_reasons") val failureReasons: List<String> = emptyList(),
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class EligibilitySummaryDto(
    @SerialName("overall_eligible") val overallEligible: Boolean,
    @SerialName("overall_status") val overallStatus: String,
    @SerialName("aetcom_gate_passed") val aetcomGatePassed: Boolean,
    @SerialName("blocked_reasons") val blockedReasons: List<String> = emptyList(),
    @SerialName("detention_alerts") val detentionAlerts: List<String> = emptyList(),
    @SerialName("remedial_items") val remedialItems: List<String> = emptyList(),
    @SerialName("failed_exams") val failedExams: List<String> = emptyList(),
    @SerialName("next_readiness_score") val nextReadinessScore: Double,
    @SerialName("next_readiness_band") val nextReadinessBand: String,
)

@Serializable
data class NextPaperReadinessDto(
    val paper: String = "",
    val subject: String,
    @SerialName("exam_type") val examType: String = "NEXT_STEP1",
    @SerialName("score_percent") val scorePercent: Double,
    val passed: Boolean,
)

@Serializable
data class CognitiveDistributionDto(
    @SerialName("problem_solving_percent") val problemSolvingPercent: Double = 65.0,
    @SerialName("comprehension_percent") val comprehensionPercent: Double = 25.0,
    @SerialName("recall_percent") val recallPercent: Double = 10.0,
)

@Serializable
data class NextReadinessDto(
    val score: Double,
    val band: String,
    @SerialName("aetcom_gate_passed") val aetcomGatePassed: Boolean,
    @SerialName("overall_eligible") val overallEligible: Boolean,
    @SerialName("next_papers") val nextPapers: List<NextPaperReadinessDto> = emptyList(),
    @SerialName("cognitive_distribution") val cognitiveDistribution: CognitiveDistributionDto =
        CognitiveDistributionDto(),
)

@Serializable
data class StudentAcademicDto(
    @SerialName("exam_marks") val examMarks: List<ExamMarkDto> = emptyList(),
    val attendance: List<AttendanceGateDto> = emptyList(),
    @SerialName("eligibility_summary") val eligibilitySummary: EligibilitySummaryDto,
    @SerialName("next_readiness") val nextReadiness: NextReadinessDto,
)

@Serializable
data class LogbookSubmitRequest(
    @SerialName("client_entry_id") val clientEntryId: String,
    @SerialName("case_code") val caseCode: String,
    @SerialName("branch_code") val branchCode: String,
    @SerialName("entry_type") val entryType: String,
    val title: String,
    @SerialName("patient_summary") val patientSummary: String,
    @SerialName("clinical_findings") val clinicalFindings: String,
    @SerialName("aetcom_reflection") val aetcomReflection: String = "",
    @SerialName("recorded_at") val recordedAt: String,
)

@Serializable
data class LogbookEntryDto(
    val id: String,
    @SerialName("client_entry_id") val clientEntryId: String? = null,
    @SerialName("submission_id") val submissionId: String,
    @SerialName("case_code") val caseCode: String,
    @SerialName("branch_code") val branchCode: String,
    @SerialName("entry_type") val entryType: String = "CLINICAL",
    val title: String,
    @SerialName("patient_summary") val patientSummary: String = "",
    @SerialName("clinical_findings") val clinicalFindings: String = "",
    @SerialName("aetcom_reflection") val aetcomReflection: String = "",
    @SerialName("payload_sha256") val payloadSha256: String,
    val verdict: String,
    val score: Double,
    @SerialName("faculty_name") val facultyName: String? = null,
    @SerialName("faculty_public_key") val facultyPublicKey: String? = null,
    @SerialName("faculty_ed25519_sig") val facultyEd25519Sig: String? = null,
    @SerialName("reviewed_at") val reviewedAt: String? = null,
    @SerialName("recorded_at") val recordedAt: String = "",
)

@Serializable
data class StudentDashboardDto(
    val profile: UserProfileDto,
    val academic: StudentAcademicDto,
    val accomplishments: List<LogbookEntryDto> = emptyList(),
    @SerialName("faculty_public_keys") val facultyPublicKeys: Map<String, String> = emptyMap(),
)
