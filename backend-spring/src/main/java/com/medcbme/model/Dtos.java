package com.medcbme.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

import java.time.Instant;
import java.util.List;

public final class Dtos {

    private Dtos() {
    }

    public record HealthResponse(
            String status,
            String service,
            String version,
            Instant timestamp
    ) {
    }

    public record ExamEvaluationRequest(
            @NotBlank String examType,
            @Min(0) double theoryMarks,
            @Positive double theoryMax,
            @Min(0) double practicalMarks,
            @Min(0) double practicalMax
    ) {
    }

    public record ExamEvaluationResult(
            String examType,
            boolean passed,
            String status,
            double theoryPercent,
            double practicalPercent,
            double combinedPercent,
            double requiredCombinedPercent,
            double requiredComponentPercent,
            List<String> reasons
    ) {
    }

    public record AttendanceEvaluationRequest(
            @NotBlank String component,
            @Min(0) int attendedSessions,
            @Positive int totalSessions,
            boolean logbookVerified
    ) {
    }

    public record AttendanceEvaluationResult(
            String component,
            double attendedPercent,
            double requiredPercent,
            String status,
            boolean eligibleForExam,
            boolean blocksAllExams,
            boolean parentNoticeRequired,
            boolean logbookVerified,
            String message
    ) {
    }

    public record RulesPreviewRequest(
            @Valid ExamEvaluationRequest exam,
            @Valid AttendanceEvaluationRequest attendance
    ) {
    }

    public record RulesPreviewResponse(
            ExamEvaluationResult examResult,
            AttendanceEvaluationResult attendanceResult
    ) {
    }

    public record UpsertMarksRequest(
            @NotBlank String branchCode,
            @NotBlank String subjectName,
            @NotBlank String examType,
            @Min(0) double theoryMarks,
            @Positive double theoryMax,
            @Min(0) double practicalMarks,
            @Min(0) double practicalMax
    ) {
    }

    public record UpsertMarksResponse(
            String studentId,
            String branchCode,
            String examType,
            ExamEvaluationResult evaluation,
            Instant updatedAt
    ) {
    }

    public record UpsertAttendanceRequest(
            @NotBlank String component,
            String branchCode,
            @Min(0) int attendedSessions,
            @Positive int totalSessions,
            boolean logbookVerified,
            String facultyEd25519Sig
    ) {
    }

    public record UpsertAttendanceResponse(
            String studentId,
            String component,
            String branchCode,
            AttendanceEvaluationResult evaluation,
            Instant updatedAt
    ) {
    }

    public record CohortStudentAlert(
            String studentId,
            String fullName,
            String rollNumber,
            String phase,
            String component,
            double attendedPercent,
            String gateStatus,
            boolean blocksAllExams,
            boolean parentNoticeRequired
    ) {
    }

    public record ComponentComplianceMetric(
            String component,
            long totalRecords,
            long eligibleCount,
            long remedialCount,
            long detainedCount,
            double averagePercent
    ) {
    }

    public record CohortSummaryResponse(
            String phase,
            long totalStudents,
            long totalMarksEvaluated,
            long passedExams,
            long failedExams,
            long detainedStudents,
            long aetcomBlockedStudents,
            List<ComponentComplianceMetric> componentCompliance,
            List<CohortStudentAlert> alerts,
            Instant generatedAt
    ) {
    }

    public record AuditLogEntry(
            long id,
            String actorId,
            String actorEmail,
            String action,
            String targetType,
            String targetId,
            String detailsJson,
            String ipAddress,
            Instant createdAt
    ) {
    }
}
