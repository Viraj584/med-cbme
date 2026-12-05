package com.medcbme.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medcbme.config.RedisCacheConfig;
import com.medcbme.model.Dtos.AttendanceEvaluationResult;
import com.medcbme.model.Dtos.AuditLogEntry;
import com.medcbme.model.Dtos.CohortStudentAlert;
import com.medcbme.model.Dtos.CohortSummaryResponse;
import com.medcbme.model.Dtos.ComponentComplianceMetric;
import com.medcbme.model.Dtos.ExamEvaluationResult;
import com.medcbme.model.Dtos.UpsertAttendanceRequest;
import com.medcbme.model.Dtos.UpsertAttendanceResponse;
import com.medcbme.model.Dtos.UpsertMarksRequest;
import com.medcbme.model.Dtos.UpsertMarksResponse;
import com.medcbme.rules.NmcCbmeRulesService;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class AdminCohortService {

    private final JdbcTemplate jdbcTemplate;
    private final NmcCbmeRulesService rulesService;
    private final ObjectMapper objectMapper;

    public AdminCohortService(
            JdbcTemplate jdbcTemplate,
            NmcCbmeRulesService rulesService,
            ObjectMapper objectMapper
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.rulesService = rulesService;
        this.objectMapper = objectMapper;
    }

    @Cacheable(value = RedisCacheConfig.COHORT_SUMMARY_CACHE, key = "#phase ?: 'ALL'")
    public CohortSummaryResponse getCohortSummary(String phase) {
        String normalizedPhase = normalizeOptionalPhase(phase);
        boolean filterByPhase = normalizedPhase != null;

        Long totalStudents = filterByPhase
                ? jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE role = 'STUDENT' AND is_active = TRUE AND phase = ?",
                Long.class,
                normalizedPhase)
                : jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE role = 'STUDENT' AND is_active = TRUE",
                Long.class);

        String marksSql = filterByPhase
                ? """
                  SELECT em.exam_type, em.theory_marks, em.theory_max, em.practical_marks, em.practical_max
                  FROM exam_marks em
                  JOIN users u ON u.id = em.student_id
                  WHERE u.role = 'STUDENT' AND u.is_active = TRUE AND u.phase = ?
                  """
                : """
                  SELECT em.exam_type, em.theory_marks, em.theory_max, em.practical_marks, em.practical_max
                  FROM exam_marks em
                  JOIN users u ON u.id = em.student_id
                  WHERE u.role = 'STUDENT' AND u.is_active = TRUE
                  """;

        List<ExamEvaluationResult> examResults = filterByPhase
                ? jdbcTemplate.query(marksSql, (rs, rowNum) -> rulesService.evaluateExamPass(
                        rs.getString("exam_type"),
                        rs.getDouble("theory_marks"),
                        rs.getDouble("theory_max"),
                        rs.getDouble("practical_marks"),
                        rs.getDouble("practical_max")
                ), normalizedPhase)
                : jdbcTemplate.query(marksSql, (rs, rowNum) -> rulesService.evaluateExamPass(
                        rs.getString("exam_type"),
                        rs.getDouble("theory_marks"),
                        rs.getDouble("theory_max"),
                        rs.getDouble("practical_marks"),
                        rs.getDouble("practical_max")
                ));

        long passedExams = examResults.stream().filter(ExamEvaluationResult::passed).count();
        long failedExams = examResults.size() - passedExams;

        String attendanceSql = filterByPhase
                ? """
                  SELECT u.id AS student_id, u.full_name, u.roll_number, u.phase,
                         ar.component, ar.attended_sessions, ar.total_sessions, ar.logbook_verified
                  FROM attendance_records ar
                  JOIN users u ON u.id = ar.student_id
                  WHERE u.role = 'STUDENT' AND u.is_active = TRUE AND u.phase = ?
                  ORDER BY ar.attended_percent ASC, u.full_name ASC
                  """
                : """
                  SELECT u.id AS student_id, u.full_name, u.roll_number, u.phase,
                         ar.component, ar.attended_sessions, ar.total_sessions, ar.logbook_verified
                  FROM attendance_records ar
                  JOIN users u ON u.id = ar.student_id
                  WHERE u.role = 'STUDENT' AND u.is_active = TRUE
                  ORDER BY ar.attended_percent ASC, u.full_name ASC
                  """;

        List<AttendanceRow> attendanceRows = filterByPhase
                ? jdbcTemplate.query(attendanceSql, (rs, rowNum) -> new AttendanceRow(
                        rs.getString("student_id"),
                        rs.getString("full_name"),
                        rs.getString("roll_number"),
                        rs.getString("phase"),
                        rs.getString("component"),
                        rs.getInt("attended_sessions"),
                        rs.getInt("total_sessions"),
                        rs.getBoolean("logbook_verified")
                ), normalizedPhase)
                : jdbcTemplate.query(attendanceSql, (rs, rowNum) -> new AttendanceRow(
                        rs.getString("student_id"),
                        rs.getString("full_name"),
                        rs.getString("roll_number"),
                        rs.getString("phase"),
                        rs.getString("component"),
                        rs.getInt("attended_sessions"),
                        rs.getInt("total_sessions"),
                        rs.getBoolean("logbook_verified")
                ));

        Map<String, ComponentAccumulator> componentStats = new LinkedHashMap<>();
        Set<String> detainedStudentIds = new HashSet<>();
        Set<String> aetcomBlockedStudentIds = new HashSet<>();
        List<CohortStudentAlert> alerts = new ArrayList<>();

        for (AttendanceRow row : attendanceRows) {
            AttendanceEvaluationResult eval = rulesService.evaluateAttendanceGate(
                    row.component(),
                    row.attendedSessions(),
                    row.totalSessions(),
                    row.logbookVerified()
            );

            ComponentAccumulator acc = componentStats.computeIfAbsent(
                    eval.component(), k -> new ComponentAccumulator());
            acc.record(eval);

            if ("DETAINED".equals(eval.status())) {
                detainedStudentIds.add(row.studentId());
            }
            if (eval.blocksAllExams()) {
                aetcomBlockedStudentIds.add(row.studentId());
            }
            if (!eval.eligibleForExam()) {
                alerts.add(new CohortStudentAlert(
                        row.studentId(),
                        row.fullName(),
                        row.rollNumber(),
                        row.phase(),
                        eval.component(),
                        eval.attendedPercent(),
                        eval.status(),
                        eval.blocksAllExams(),
                        eval.parentNoticeRequired()
                ));
            }
        }

        List<ComponentComplianceMetric> complianceMetrics = componentStats.entrySet().stream()
                .map(entry -> entry.getValue().toMetric(entry.getKey()))
                .toList();

        return new CohortSummaryResponse(
                normalizedPhase != null ? normalizedPhase : "ALL",
                totalStudents != null ? totalStudents : 0L,
                examResults.size(),
                passedExams,
                failedExams,
                detainedStudentIds.size(),
                aetcomBlockedStudentIds.size(),
                complianceMetrics,
                List.copyOf(alerts),
                Instant.now()
        );
    }

    @Transactional
    @CacheEvict(value = RedisCacheConfig.COHORT_SUMMARY_CACHE, allEntries = true)
    public UpsertMarksResponse upsertStudentMarks(
            String studentId,
            UpsertMarksRequest request,
            String actorId,
            String actorEmail,
            String ipAddress
    ) {
        UUID studentUuid = parseUuidOrBadRequest(studentId);
        ExamEvaluationResult evaluation;
        try {
            evaluation = rulesService.evaluateExamPass(
                    request.examType(),
                    request.theoryMarks(),
                    request.theoryMax(),
                    request.practicalMarks(),
                    request.practicalMax()
            );
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage(), ex);
        }

        ensureStudentExists(studentUuid);

        String branchCode = request.branchCode().trim().toLowerCase(Locale.ROOT);
        String subjectName = request.subjectName().trim();

        jdbcTemplate.update(
                """
                INSERT INTO exam_marks (
                    student_id, branch_code, subject_name, exam_type,
                    theory_marks, theory_max, practical_marks, practical_max, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ON CONFLICT (student_id, branch_code, exam_type) DO UPDATE SET
                    subject_name = EXCLUDED.subject_name,
                    theory_marks = EXCLUDED.theory_marks,
                    theory_max = EXCLUDED.theory_max,
                    practical_marks = EXCLUDED.practical_marks,
                    practical_max = EXCLUDED.practical_max,
                    updated_at = NOW()
                """,
                studentUuid,
                branchCode,
                subjectName,
                evaluation.examType(),
                request.theoryMarks(),
                request.theoryMax(),
                request.practicalMarks(),
                request.practicalMax()
        );

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("branch_code", branchCode);
        auditDetails.put("subject_name", subjectName);
        auditDetails.put("exam_type", evaluation.examType());
        auditDetails.put("combined_percent", evaluation.combinedPercent());
        auditDetails.put("passed", evaluation.passed());
        auditDetails.put("status", evaluation.status());

        writeAuditLog(
                actorId,
                actorEmail,
                "UPSERT_EXAM_MARKS",
                "EXAM_MARKS",
                studentUuid.toString(),
                auditDetails,
                ipAddress
        );

        return new UpsertMarksResponse(
                studentUuid.toString(),
                branchCode,
                evaluation.examType(),
                evaluation,
                Instant.now()
        );
    }

    @Transactional
    @CacheEvict(value = RedisCacheConfig.COHORT_SUMMARY_CACHE, allEntries = true)
    public UpsertAttendanceResponse upsertStudentAttendance(
            String studentId,
            UpsertAttendanceRequest request,
            String actorId,
            String actorEmail,
            String ipAddress
    ) {
        UUID studentUuid = parseUuidOrBadRequest(studentId);
        AttendanceEvaluationResult evaluation;
        try {
            evaluation = rulesService.evaluateAttendanceGate(
                    request.component(),
                    request.attendedSessions(),
                    request.totalSessions(),
                    request.logbookVerified()
            );
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage(), ex);
        }

        ensureStudentExists(studentUuid);

        String branchCode = (request.branchCode() == null || request.branchCode().isBlank())
                ? "ALL"
                : request.branchCode().trim().toLowerCase(Locale.ROOT);

        jdbcTemplate.update(
                """
                INSERT INTO attendance_records (
                    student_id, component, branch_code,
                    attended_sessions, total_sessions, attended_percent,
                    logbook_verified, faculty_ed25519_sig, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ON CONFLICT (student_id, component, branch_code) DO UPDATE SET
                    attended_sessions = EXCLUDED.attended_sessions,
                    total_sessions = EXCLUDED.total_sessions,
                    attended_percent = EXCLUDED.attended_percent,
                    logbook_verified = EXCLUDED.logbook_verified,
                    faculty_ed25519_sig = EXCLUDED.faculty_ed25519_sig,
                    updated_at = NOW()
                """,
                studentUuid,
                evaluation.component(),
                branchCode,
                request.attendedSessions(),
                request.totalSessions(),
                evaluation.attendedPercent(),
                request.logbookVerified(),
                request.facultyEd25519Sig()
        );

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("component", evaluation.component());
        auditDetails.put("branch_code", branchCode);
        auditDetails.put("attended_percent", evaluation.attendedPercent());
        auditDetails.put("status", evaluation.status());
        auditDetails.put("blocks_all_exams", evaluation.blocksAllExams());
        auditDetails.put("parent_notice_required", evaluation.parentNoticeRequired());

        writeAuditLog(
                actorId,
                actorEmail,
                "UPSERT_ATTENDANCE",
                "ATTENDANCE",
                studentUuid.toString(),
                auditDetails,
                ipAddress
        );

        return new UpsertAttendanceResponse(
                studentUuid.toString(),
                evaluation.component(),
                branchCode,
                evaluation,
                Instant.now()
        );
    }

    public List<AuditLogEntry> getRecentAuditLogs(int limit) {
        int clampedLimit = Math.max(1, Math.min(limit, 200));
        return jdbcTemplate.query(
                """
                SELECT id, actor_id::text AS actor_id, actor_email, action,
                       target_type, target_id, details::text AS details_json,
                       ip_address, created_at
                FROM audit_logs
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (rs, rowNum) -> {
                    Timestamp ts = rs.getTimestamp("created_at");
                    return new AuditLogEntry(
                            rs.getLong("id"),
                            rs.getString("actor_id"),
                            rs.getString("actor_email"),
                            rs.getString("action"),
                            rs.getString("target_type"),
                            rs.getString("target_id"),
                            rs.getString("details_json"),
                            rs.getString("ip_address"),
                            ts != null ? ts.toInstant() : Instant.now()
                    );
                },
                clampedLimit
        );
    }

    private void ensureStudentExists(UUID studentUuid) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE id = ?",
                Integer.class,
                studentUuid
        );
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Student not found: " + studentUuid);
        }
    }

    private void writeAuditLog(
            String actorId,
            String actorEmail,
            String action,
            String targetType,
            String targetId,
            Map<String, Object> details,
            String ipAddress
    ) {
        UUID actorUuid = tryParseUuid(actorId);
        String detailsJson;
        try {
            detailsJson = objectMapper.writeValueAsString(details);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize audit details", ex);
        }

        jdbcTemplate.update(
                """
                INSERT INTO audit_logs (
                    actor_id, actor_email, action, target_type, target_id, details, ip_address
                ) VALUES (
                    (SELECT id FROM users WHERE id = ?), ?, ?, ?, ?, CAST(? AS jsonb), ?
                )
                """,
                actorUuid,
                actorEmail,
                action,
                targetType,
                targetId,
                detailsJson,
                ipAddress
        );
    }

    private static UUID parseUuidOrBadRequest(String rawId) {
        try {
            return UUID.fromString(rawId);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid UUID: " + rawId, ex);
        }
    }

    private static UUID tryParseUuid(String rawId) {
        if (rawId == null || rawId.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(rawId);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static String normalizeOptionalPhase(String phase) {
        if (phase == null || phase.isBlank() || "ALL".equalsIgnoreCase(phase.trim())) {
            return null;
        }
        return phase.trim();
    }

    private record AttendanceRow(
            String studentId,
            String fullName,
            String rollNumber,
            String phase,
            String component,
            int attendedSessions,
            int totalSessions,
            boolean logbookVerified
    ) {
    }

    private static final class ComponentAccumulator {
        private long totalRecords;
        private long eligibleCount;
        private long remedialCount;
        private long detainedCount;
        private double percentSum;

        void record(AttendanceEvaluationResult eval) {
            totalRecords++;
            percentSum += eval.attendedPercent();
            switch (eval.status()) {
                case "ELIGIBLE" -> eligibleCount++;
                case "DETAINED" -> detainedCount++;
                default -> remedialCount++;
            }
        }

        ComponentComplianceMetric toMetric(String component) {
            double avg = totalRecords > 0
                    ? Math.round((percentSum / totalRecords) * 100.0) / 100.0
                    : 0.0;
            return new ComponentComplianceMetric(
                    component,
                    totalRecords,
                    eligibleCount,
                    remedialCount,
                    detainedCount,
                    avg
            );
        }
    }
}
