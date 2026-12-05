package com.medcbme.student.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "logbook_entries")
data class LogbookEntryEntity(
    @PrimaryKey val localId: String,
    val remoteId: String? = null,
    val submissionId: String? = null,
    val caseCode: String,
    val branchCode: String,
    val entryType: String, // "CLINICAL" or "FAP"
    val title: String,
    val patientSummary: String,
    val clinicalFindings: String,
    val aetcomReflection: String = "",
    val payloadSha256: String = "",
    val verdict: String = "PENDING",
    val score: Double = 0.0,
    val facultyName: String? = null,
    val facultyPublicKey: String? = null,
    val facultyEd25519Sig: String? = null,
    val reviewedAt: String? = null,
    val recordedAt: String,
    val syncStatus: String, // "PENDING_SYNC", "SYNCING", "SYNCED", "FAILED"
    val syncError: String? = null,
    val updatedAtEpochMs: Long,
)

@Entity(tableName = "attendance_gates")
data class AttendanceGateEntity(
    @PrimaryKey val gateKey: String, // "$component:$branchCode"
    val component: String,
    val branchCode: String,
    val attendedSessions: Int,
    val totalSessions: Int,
    val attendedPercent: Double,
    val requiredPercent: Double,
    val logbookVerified: Boolean,
    val status: String, // "ELIGIBLE", "REMEDIAL_REQUIRED", "DETAINED", "BLOCKED"
    val blocksAllExams: Boolean,
    val parentNoticeRequired: Boolean,
    val reason: String,
    val facultyEd25519Sig: String? = null,
    val updatedAt: String,
)

@Entity(tableName = "student_profile")
data class StudentProfileEntity(
    @PrimaryKey val id: String,
    val email: String,
    val fullName: String,
    val role: String,
    val rollNumber: String? = null,
    val phase: String? = null,
    val primaryBranchCode: String? = null,
    val overallEligible: Boolean = true,
    val overallStatus: String = "ELIGIBLE",
    val aetcomGatePassed: Boolean = true,
    val nextReadinessScore: Double = 0.0,
    val nextReadinessBand: String = "BORDERLINE",
    val nextPapersJson: String = "[]",
    val problemSolvingPercent: Double = 65.0,
    val comprehensionPercent: Double = 25.0,
    val recallPercent: Double = 10.0,
    val lastSyncedEpochMs: Long = 0L,
)
