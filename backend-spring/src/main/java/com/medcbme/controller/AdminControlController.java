package com.medcbme.controller;

import com.medcbme.model.Dtos.AttendanceEvaluationResult;
import com.medcbme.model.Dtos.AuditLogEntry;
import com.medcbme.model.Dtos.CohortSummaryResponse;
import com.medcbme.model.Dtos.ExamEvaluationResult;
import com.medcbme.model.Dtos.RulesPreviewRequest;
import com.medcbme.model.Dtos.RulesPreviewResponse;
import com.medcbme.model.Dtos.UpsertAttendanceRequest;
import com.medcbme.model.Dtos.UpsertAttendanceResponse;
import com.medcbme.model.Dtos.UpsertMarksRequest;
import com.medcbme.model.Dtos.UpsertMarksResponse;
import com.medcbme.rules.NmcCbmeRulesService;
import com.medcbme.security.JwtService.JwtUserPrincipal;
import com.medcbme.service.AdminCohortService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/v1/spring/admin")
@PreAuthorize("hasAnyRole('DEAN_ADMIN', 'HOD', 'FACULTY', 'FACULTY_ADMIN')")
public class AdminControlController {

    private final AdminCohortService cohortService;
    private final NmcCbmeRulesService rulesService;

    public AdminControlController(
            AdminCohortService cohortService,
            NmcCbmeRulesService rulesService
    ) {
        this.cohortService = cohortService;
        this.rulesService = rulesService;
    }

    @GetMapping("/cohort")
    public CohortSummaryResponse getCohortSummary(@RequestParam(required = false) String phase) {
        String normalizedPhase = (phase == null || phase.isBlank()) ? null : phase.trim();
        return cohortService.getCohortSummary(normalizedPhase);
    }

    @PostMapping("/students/{id}/marks")
    public UpsertMarksResponse upsertStudentMarks(
            @PathVariable String id,
            @Valid @RequestBody UpsertMarksRequest request,
            Authentication authentication,
            HttpServletRequest httpRequest
    ) {
        ActorInfo actor = extractActor(authentication);
        return cohortService.upsertStudentMarks(
                id,
                request,
                actor.actorId(),
                actor.actorEmail(),
                extractClientIp(httpRequest)
        );
    }

    @PostMapping("/students/{id}/attendance")
    public UpsertAttendanceResponse upsertStudentAttendance(
            @PathVariable String id,
            @Valid @RequestBody UpsertAttendanceRequest request,
            Authentication authentication,
            HttpServletRequest httpRequest
    ) {
        ActorInfo actor = extractActor(authentication);
        return cohortService.upsertStudentAttendance(
                id,
                request,
                actor.actorId(),
                actor.actorEmail(),
                extractClientIp(httpRequest)
        );
    }

    @GetMapping("/audit")
    public List<AuditLogEntry> getAuditLogs(@RequestParam(defaultValue = "50") int limit) {
        return cohortService.getRecentAuditLogs(limit);
    }

    @PostMapping("/rules/preview")
    public RulesPreviewResponse previewRules(@Valid @RequestBody RulesPreviewRequest request) {
        if (request.exam() == null && request.attendance() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Provide at least one of 'exam' or 'attendance' payloads to preview NMC CBME rules"
            );
        }

        try {
            ExamEvaluationResult examResult = request.exam() != null
                    ? rulesService.evaluateExamPass(
                    request.exam().examType(),
                    request.exam().theoryMarks(),
                    request.exam().theoryMax(),
                    request.exam().practicalMarks(),
                    request.exam().practicalMax())
                    : null;

            AttendanceEvaluationResult attendanceResult = request.attendance() != null
                    ? rulesService.evaluateAttendanceGate(
                    request.attendance().component(),
                    request.attendance().attendedSessions(),
                    request.attendance().totalSessions(),
                    request.attendance().logbookVerified())
                    : null;

            return new RulesPreviewResponse(examResult, attendanceResult);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage(), ex);
        }
    }

    private static ActorInfo extractActor(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof JwtUserPrincipal principal) {
            return new ActorInfo(principal.userId(), principal.email());
        }
        String name = authentication != null ? authentication.getName() : "system";
        return new ActorInfo(null, name);
    }

    private static String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private record ActorInfo(String actorId, String actorEmail) {
    }
}
