package com.medcbme.student.ui.viewmodel

import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.WorkManager
import com.google.crypto.tink.subtle.Ed25519Sign
import com.medcbme.student.data.local.AttendanceGateDao
import com.medcbme.student.data.local.AttendanceGateEntity
import com.medcbme.student.data.local.LogbookDao
import com.medcbme.student.data.local.LogbookEntryEntity
import com.medcbme.student.data.local.StudentProfileDao
import com.medcbme.student.data.local.StudentProfileEntity
import com.medcbme.student.data.model.LoginRequest
import com.medcbme.student.data.model.NextPaperReadinessDto
import com.medcbme.student.data.model.StudentDashboardDto
import com.medcbme.student.data.remote.MedCbmeApi
import com.medcbme.student.data.security.Ed25519Verifier
import com.medcbme.student.data.security.TokenStore
import com.medcbme.student.data.sync.LogbookSyncWorker
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.security.MessageDigest
import java.time.Instant
import java.util.UUID
import javax.inject.Inject

data class LogbookEntryUi(
    val entity: LogbookEntryEntity,
    val signatureStatus: Ed25519Verifier.VerificationStatus,
)

data class StudentUiState(
    val isAuthenticated: Boolean = false,
    val isRefreshing: Boolean = false,
    val isLoggingIn: Boolean = false,
    val isSubmittingLogbook: Boolean = false,
    val profile: StudentProfileEntity? = null,
    val attendanceGates: List<AttendanceGateEntity> = emptyList(),
    val logbookEntries: List<LogbookEntryUi> = emptyList(),
    val pendingSyncCount: Int = 0,
    val nextPapers: List<NextPaperReadinessDto> = emptyList(),
    val selectedEntryFilter: String = "ALL",
    val errorMessage: String? = null,
    val statusMessage: String? = null,
)

private data class TransientState(
    val isRefreshing: Boolean = false,
    val isLoggingIn: Boolean = false,
    val isSubmittingLogbook: Boolean = false,
    val selectedEntryFilter: String = "ALL",
    val errorMessage: String? = null,
    val statusMessage: String? = null,
    val demoSessionActive: Boolean = false,
)

@HiltViewModel
class StudentViewModel @Inject constructor(
    private val api: MedCbmeApi,
    private val tokenStore: TokenStore,
    private val ed25519Verifier: Ed25519Verifier,
    private val profileDao: StudentProfileDao,
    private val attendanceGateDao: AttendanceGateDao,
    private val logbookDao: LogbookDao,
    private val workManager: WorkManager,
    private val json: Json,
) : ViewModel() {

    private val transient = MutableStateFlow(TransientState())

    val uiState: StateFlow<StudentUiState> = combine(
        tokenStore.accessTokenFlow,
        profileDao.observeProfile(),
        attendanceGateDao.observeAllGates(),
        logbookDao.observeAllEntries(),
        logbookDao.observePendingCount(),
        transient,
    ) { values ->
        val accessToken = values[0] as String?
        val profile = values[1] as StudentProfileEntity?
        @Suppress("UNCHECKED_CAST")
        val gates = values[2] as List<AttendanceGateEntity>
        @Suppress("UNCHECKED_CAST")
        val entries = values[3] as List<LogbookEntryEntity>
        val pendingCount = values[4] as Int
        val ui = values[5] as TransientState

        val fallbackPubKey = runCatching { tokenStore.getCollegeEd25519PublicKey() }.getOrNull()
        val verifiedEntries = entries.map { entry ->
            val pubKey = entry.facultyPublicKey ?: fallbackPubKey
            val sigStatus = ed25519Verifier.verifySignOff(
                submissionId = entry.submissionId,
                payloadSha256 = entry.payloadSha256,
                verdict = entry.verdict,
                score = entry.score,
                reviewedAt = entry.reviewedAt,
                signatureEncoded = entry.facultyEd25519Sig,
                publicKeyEncoded = pubKey,
            )
            LogbookEntryUi(entity = entry, signatureStatus = sigStatus)
        }

        val papers = profile?.nextPapersJson?.let { raw ->
            runCatching { json.decodeFromString<List<NextPaperReadinessDto>>(raw) }
                .getOrDefault(emptyList())
        }.orEmpty()

        StudentUiState(
            isAuthenticated = !accessToken.isNullOrBlank() || (ui.demoSessionActive && profile != null),
            isRefreshing = ui.isRefreshing,
            isLoggingIn = ui.isLoggingIn,
            isSubmittingLogbook = ui.isSubmittingLogbook,
            profile = profile,
            attendanceGates = gates,
            logbookEntries = verifiedEntries,
            pendingSyncCount = pendingCount,
            nextPapers = papers,
            selectedEntryFilter = ui.selectedEntryFilter,
            errorMessage = ui.errorMessage,
            statusMessage = ui.statusMessage,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = StudentUiState(),
    )

    init {
        viewModelScope.launch {
            if (!tokenStore.getAccessToken().isNullOrBlank()) {
                refreshDashboard()
            }
        }
    }

    fun login(email: String, password: String) {
        viewModelScope.launch {
            transient.update { it.copy(isLoggingIn = true, errorMessage = null, statusMessage = null) }
            try {
                val auth = api.login(LoginRequest(email = email.trim(), password = password))
                tokenStore.saveTokens(auth.accessToken, auth.refreshToken)
                auth.user?.ed25519PublicKey?.let { tokenStore.saveCollegeEd25519PublicKey(it) }
                transient.update { it.copy(isLoggingIn = false, demoSessionActive = false) }
                refreshDashboard()
            } catch (ex: Exception) {
                transient.update {
                    it.copy(
                        isLoggingIn = false,
                        errorMessage = ex.message ?: "Unable to authenticate with MedCBME gateway",
                    )
                }
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            tokenStore.clear()
            profileDao.clear()
            attendanceGateDao.clear()
            logbookDao.clear()
            transient.value = TransientState()
        }
    }

    fun refreshDashboard() {
        viewModelScope.launch {
            transient.update { it.copy(isRefreshing = true, errorMessage = null) }
            try {
                val response = api.getDashboard()
                if (response.isSuccessful) {
                    response.body()?.let { dto -> persistDashboard(dto) }
                    transient.update {
                        it.copy(
                            isRefreshing = false,
                            statusMessage = "Synced with MedCBME clinical core",
                        )
                    }
                } else {
                    transient.update {
                        it.copy(
                            isRefreshing = false,
                            errorMessage = "Dashboard sync returned HTTP ${response.code()}",
                        )
                    }
                }
            } catch (ex: Exception) {
                transient.update {
                    it.copy(
                        isRefreshing = false,
                        errorMessage = "Offline mode — showing cached Room data (${ex.javaClass.simpleName})",
                    )
                }
            }
        }
    }

    fun addBedsideLogbookEntry(
        caseCode: String,
        branchCode: String,
        entryType: String,
        title: String,
        patientSummary: String,
        clinicalFindings: String,
        aetcomReflection: String,
    ) {
        viewModelScope.launch {
            transient.update { it.copy(isSubmittingLogbook = true, errorMessage = null) }
            val nowIso = Instant.now().toString()
            val localId = UUID.randomUUID().toString()
            val payloadDigest = sha256Hex("$localId|$caseCode|$branchCode|$patientSummary|$clinicalFindings")

            val entity = LogbookEntryEntity(
                localId = localId,
                caseCode = caseCode.trim().uppercase(),
                branchCode = branchCode.trim().lowercase(),
                entryType = entryType,
                title = title.trim(),
                patientSummary = patientSummary.trim(),
                clinicalFindings = clinicalFindings.trim(),
                aetcomReflection = aetcomReflection.trim(),
                payloadSha256 = payloadDigest,
                verdict = "PENDING",
                score = 0.0,
                recordedAt = nowIso,
                syncStatus = LogbookSyncWorker.SYNC_STATUS_PENDING,
                updatedAtEpochMs = System.currentTimeMillis(),
            )
            logbookDao.upsert(entity)
            LogbookSyncWorker.enqueueOneTime(workManager)

            transient.update {
                it.copy(
                    isSubmittingLogbook = false,
                    statusMessage = "Saved to Room logbook — WorkManager sync queued",
                )
            }
        }
    }

    fun triggerManualSync() {
        LogbookSyncWorker.enqueueOneTime(workManager)
        transient.update { it.copy(statusMessage = "WorkManager background sync scheduled") }
    }

    fun setEntryFilter(filter: String) {
        transient.update { it.copy(selectedEntryFilter = filter) }
    }

    fun dismissMessage() {
        transient.update { it.copy(errorMessage = null, statusMessage = null) }
    }

    /**
     * Populates Room with realistic NMC CBME Phase III Part 2 data and a cryptographically valid
     * Ed25519 sign-off generated on-device so offline workflows can be verified without a server.
     */
    fun loadOfflineDemoData() {
        viewModelScope.launch {
            withContext(Dispatchers.Default) {
                val keyPair = Ed25519Sign.KeyPair.newKeyPair()
                val pubKeyB64 = Base64.encodeToString(keyPair.publicKey, Base64.NO_WRAP)
                val signer = Ed25519Sign(keyPair.privateKey)
                tokenStore.saveCollegeEd25519PublicKey(pubKeyB64)

                val papers = listOf(
                    NextPaperReadinessDto("Paper 1", "Medicine & Allied", "NEXT_STEP1", 74.5, true),
                    NextPaperReadinessDto("Paper 2", "Paediatrics", "NEXT_STEP1", 68.0, true),
                    NextPaperReadinessDto("Paper 3", "Surgery & Neurosurgery", "NEXT_STEP1", 63.0, true),
                    NextPaperReadinessDto("Paper 4", "Otorhinolaryngology (ENT)", "NEXT_STEP1", 71.0, true),
                    NextPaperReadinessDto("Paper 5", "Obstetrics & Gynaecology", "NEXT_STEP1", 76.0, true),
                    NextPaperReadinessDto("Paper 6", "Ophthalmology", "NEXT_STEP1", 48.0, false),
                )

                profileDao.upsertProfile(
                    StudentProfileEntity(
                        id = "demo-student-001",
                        email = "aarav.sharma@medcbme.edu.in",
                        fullName = "Aarav Sharma",
                        role = "STUDENT",
                        rollNumber = "MBBS-2022-041",
                        phase = "Phase III Part 2",
                        primaryBranchCode = "medicine",
                        overallEligible = false,
                        overallStatus = "REMEDIAL_REQUIRED",
                        aetcomGatePassed = true,
                        nextReadinessScore = 68.4,
                        nextReadinessBand = "BORDERLINE",
                        nextPapersJson = json.encodeToString(papers),
                        problemSolvingPercent = 66.0,
                        comprehensionPercent = 24.0,
                        recallPercent = 10.0,
                        lastSyncedEpochMs = System.currentTimeMillis(),
                    ),
                )

                val gates = listOf(
                    AttendanceGateEntity(
                        gateKey = "AETCOM:ALL",
                        component = "AETCOM",
                        branchCode = "ALL",
                        attendedSessions = 22,
                        totalSessions = 26,
                        attendedPercent = 84.6,
                        requiredPercent = 75.0,
                        logbookVerified = true,
                        status = "ELIGIBLE",
                        blocksAllExams = false,
                        parentNoticeRequired = false,
                        reason = "AETCOM gatekeeper satisfied (84.6% >= 75%)",
                        updatedAt = "2026-12-04T10:00:00Z",
                    ),
                    AttendanceGateEntity(
                        gateKey = "THEORY:ALL",
                        component = "THEORY",
                        branchCode = "ALL",
                        attendedSessions = 114,
                        totalSessions = 140,
                        attendedPercent = 81.4,
                        requiredPercent = 75.0,
                        logbookVerified = true,
                        status = "ELIGIBLE",
                        blocksAllExams = false,
                        parentNoticeRequired = false,
                        reason = "Meets 75% NMC theory threshold",
                        updatedAt = "2026-12-04T10:00:00Z",
                    ),
                    AttendanceGateEntity(
                        gateKey = "CLINICAL:medicine",
                        component = "CLINICAL",
                        branchCode = "medicine",
                        attendedSessions = 86,
                        totalSessions = 100,
                        attendedPercent = 86.0,
                        requiredPercent = 80.0,
                        logbookVerified = true,
                        status = "ELIGIBLE",
                        blocksAllExams = false,
                        parentNoticeRequired = false,
                        reason = "Ward posting attendance verified",
                        updatedAt = "2026-12-04T10:00:00Z",
                    ),
                    AttendanceGateEntity(
                        gateKey = "FAP:community",
                        component = "FAP",
                        branchCode = "community",
                        attendedSessions = 14,
                        totalSessions = 20,
                        attendedPercent = 70.0,
                        requiredPercent = 80.0,
                        logbookVerified = true,
                        status = "REMEDIAL_REQUIRED",
                        blocksAllExams = false,
                        parentNoticeRequired = false,
                        reason = "FAP household visits at 70.0% (requires >= 80.0% — remedial posting scheduled)",
                        updatedAt = "2026-12-04T10:00:00Z",
                    ),
                    AttendanceGateEntity(
                        gateKey = "ELECTIVES:ophthalmology",
                        component = "ELECTIVES",
                        branchCode = "ophthalmology",
                        attendedSessions = 11,
                        totalSessions = 20,
                        attendedPercent = 55.0,
                        requiredPercent = 75.0,
                        logbookVerified = false,
                        status = "DETAINED",
                        blocksAllExams = false,
                        parentNoticeRequired = true,
                        reason = "Electives below 60% (55.0%) — detention & parent notice issued",
                        updatedAt = "2026-12-04T10:00:00Z",
                    ),
                )
                attendanceGateDao.replaceAll(gates)

                val subId1 = "sub-obg-9012"
                val hash1 = sha256Hex("eclampsia-mgso4-case-9012")
                val reviewedAt1 = "2026-12-03T16:20:00Z"
                val sig1 = Base64.encodeToString(
                    signer.sign(
                        ed25519Verifier.canonicalPayload(subId1, hash1, "COMPETENT", 88.5, reviewedAt1)
                            .toByteArray(Charsets.UTF_8),
                    ),
                    Base64.NO_WRAP,
                )

                val subId2 = "sub-neuro-4410"
                val hash2 = sha256Hex("edh-gcs-trauma-4410")
                val reviewedAt2 = "2026-12-01T11:45:00Z"
                val sig2 = Base64.encodeToString(
                    signer.sign(
                        ed25519Verifier.canonicalPayload(subId2, hash2, "COMPETENT", 82.0, reviewedAt2)
                            .toByteArray(Charsets.UTF_8),
                    ),
                    Base64.NO_WRAP,
                )

                logbookDao.upsertAll(
                    listOf(
                        LogbookEntryEntity(
                            localId = "demo-log-1",
                            remoteId = "rem-1",
                            submissionId = subId1,
                            caseCode = "OBG-304",
                            branchCode = "obgyn",
                            entryType = "CLINICAL",
                            title = "Severe Pre-eclampsia with Imminent Eclampsia",
                            patientSummary = "26yo G1P0 at 35w4d with BP 172/114 mmHg, headache, blurred vision",
                            clinicalFindings = "3+ proteinuria, brisk DTRs; Pritchard MgSO4 loading + labetalol IV initiated",
                            aetcomReflection = "Counseled spouse and mother-in-law on magnesium monitoring and fetal safety.",
                            payloadSha256 = hash1,
                            verdict = "COMPETENT",
                            score = 88.5,
                            facultyName = "Dr. Meenakshi Nair (Prof. OBGYN)",
                            facultyPublicKey = pubKeyB64,
                            facultyEd25519Sig = sig1,
                            reviewedAt = reviewedAt1,
                            recordedAt = "2026-12-03T14:10:00Z",
                            syncStatus = LogbookSyncWorker.SYNC_STATUS_SYNCED,
                            updatedAtEpochMs = System.currentTimeMillis() - 10_000L,
                        ),
                        LogbookEntryEntity(
                            localId = "demo-log-2",
                            remoteId = "rem-2",
                            submissionId = subId2,
                            caseCode = "NEU-212",
                            branchCode = "neurosurgery",
                            entryType = "CLINICAL",
                            title = "Acute Extradural Haematoma (Lucid Interval)",
                            patientSummary = "31yo RTA rider with brief LOC followed by lucid interval and drop in GCS",
                            clinicalFindings = "GCS E2V3M5 (10/15), left dilated pupil; urgent NCCT & craniotomy prep",
                            aetcomReflection = "Delivered structured trauma prognosis update to anxious family members.",
                            payloadSha256 = hash2,
                            verdict = "COMPETENT",
                            score = 82.0,
                            facultyName = "Dr. Rajesh Kulkarni (Neurosurgery)",
                            facultyPublicKey = pubKeyB64,
                            facultyEd25519Sig = sig2,
                            reviewedAt = reviewedAt2,
                            recordedAt = "2026-12-01T09:30:00Z",
                            syncStatus = LogbookSyncWorker.SYNC_STATUS_SYNCED,
                            updatedAtEpochMs = System.currentTimeMillis() - 50_000L,
                        ),
                        LogbookEntryEntity(
                            localId = "demo-log-3",
                            caseCode = "FAP-108",
                            branchCode = "medicine",
                            entryType = "FAP",
                            title = "FAP Household #3: Uncontrolled Type 2 DM & Foot Ulcer",
                            patientSummary = "58yo farmer in adopted village; random capillary glucose 312 mg/dL",
                            clinicalFindings = "Monofilament sensory loss bilaterally; referred to CHC for podiatry & insulin titration",
                            aetcomReflection = "Explained footwear hygiene and dietary glycemic swaps in local language.",
                            payloadSha256 = sha256Hex("fap-visit-3"),
                            verdict = "PENDING",
                            score = 0.0,
                            recordedAt = Instant.now().toString(),
                            syncStatus = LogbookSyncWorker.SYNC_STATUS_PENDING,
                            updatedAtEpochMs = System.currentTimeMillis(),
                        ),
                    ),
                )
            }
            transient.update {
                it.copy(
                    demoSessionActive = true,
                    errorMessage = null,
                    statusMessage = "Loaded offline NMC CBME demo profile with Ed25519 sign-offs",
                )
            }
        }
    }

    private suspend fun persistDashboard(dto: StudentDashboardDto) {
        dto.profile.ed25519PublicKey?.let { tokenStore.saveCollegeEd25519PublicKey(it) }
        dto.facultyPublicKeys.values.firstOrNull()?.let { tokenStore.saveCollegeEd25519PublicKey(it) }

        val elig = dto.academic.eligibilitySummary
        val nr = dto.academic.nextReadiness
        val cog = nr.cognitiveDistribution

        profileDao.upsertProfile(
            StudentProfileEntity(
                id = dto.profile.id,
                email = dto.profile.email,
                fullName = dto.profile.fullName,
                role = dto.profile.role,
                rollNumber = dto.profile.rollNumber,
                phase = dto.profile.phase,
                primaryBranchCode = dto.profile.primaryBranchCode,
                overallEligible = elig.overallEligible,
                overallStatus = elig.overallStatus,
                aetcomGatePassed = elig.aetcomGatePassed,
                nextReadinessScore = nr.score,
                nextReadinessBand = nr.band,
                nextPapersJson = json.encodeToString(nr.nextPapers),
                problemSolvingPercent = cog.problemSolvingPercent,
                comprehensionPercent = cog.comprehensionPercent,
                recallPercent = cog.recallPercent,
                lastSyncedEpochMs = System.currentTimeMillis(),
            ),
        )

        val gateEntities = dto.academic.attendance.map { gate ->
            AttendanceGateEntity(
                gateKey = "${gate.component}:${gate.branchCode}",
                component = gate.component,
                branchCode = gate.branchCode,
                attendedSessions = gate.attendedSessions,
                totalSessions = gate.totalSessions,
                attendedPercent = gate.attendedPercent,
                requiredPercent = gate.requiredPercent,
                logbookVerified = gate.logbookVerified,
                status = gate.status,
                blocksAllExams = gate.blocksAllExams,
                parentNoticeRequired = gate.parentNoticeRequired,
                reason = gate.reason,
                facultyEd25519Sig = gate.facultyEd25519Sig,
                updatedAt = gate.updatedAt,
            )
        }
        attendanceGateDao.replaceAll(gateEntities)

        val logEntities = dto.accomplishments.map { item ->
            LogbookEntryEntity(
                localId = item.clientEntryId ?: item.id,
                remoteId = item.id,
                submissionId = item.submissionId,
                caseCode = item.caseCode,
                branchCode = item.branchCode,
                entryType = item.entryType,
                title = item.title,
                patientSummary = item.patientSummary,
                clinicalFindings = item.clinicalFindings,
                aetcomReflection = item.aetcomReflection,
                payloadSha256 = item.payloadSha256,
                verdict = item.verdict,
                score = item.score,
                facultyName = item.facultyName,
                facultyPublicKey = item.facultyPublicKey,
                facultyEd25519Sig = item.facultyEd25519Sig,
                reviewedAt = item.reviewedAt,
                recordedAt = item.recordedAt,
                syncStatus = LogbookSyncWorker.SYNC_STATUS_SYNCED,
                updatedAtEpochMs = System.currentTimeMillis(),
            )
        }
        logbookDao.upsertAll(logEntities)
    }

    private fun sha256Hex(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }
}
