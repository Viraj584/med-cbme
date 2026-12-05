package com.medcbme.rules;

import com.medcbme.model.Dtos.AttendanceEvaluationResult;
import com.medcbme.model.Dtos.ExamEvaluationResult;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Enforces NMC CBME 2024-2026 & NExT Step 1/Step 2 exam passing and attendance gatekeeper rules.
 */
@Service
public class NmcCbmeRulesService {

    private static final double CBME_COMBINED_MIN_PERCENT = 50.0;
    private static final double CBME_COMPONENT_MIN_PERCENT = 40.0;
    private static final double NEXT_STEP1_MIN_PERCENT = 50.0;
    private static final double DETENTION_THRESHOLD_PERCENT = 60.0;

    private static final Set<String> VALID_EXAM_TYPES = Set.of(
            "INTERNAL", "UNIVERSITY", "NEXT_STEP1", "NEXT_MOCK"
    );

    private static final Map<String, Double> ATTENDANCE_THRESHOLDS = Map.of(
            "THEORY", 75.0,
            "PRACTICAL", 80.0,
            "CLINICAL", 80.0,
            "FOUNDATION", 75.0,
            "AETCOM", 75.0,
            "FAP", 80.0,
            "ELECTIVES", 75.0
    );

    public ExamEvaluationResult evaluateExamPass(
            String examType,
            double theoryMarks,
            double theoryMax,
            double practicalMarks,
            double practicalMax
    ) {
        String normalizedType = normalize(examType);
        if (!VALID_EXAM_TYPES.contains(normalizedType)) {
            throw new IllegalArgumentException("Unsupported examType: " + examType);
        }
        if (theoryMax <= 0 || theoryMarks < 0 || practicalMarks < 0 || practicalMax < 0) {
            throw new IllegalArgumentException("Exam marks must be non-negative and theoryMax must be positive");
        }
        if (theoryMarks > theoryMax || (practicalMax > 0 && practicalMarks > practicalMax)) {
            throw new IllegalArgumentException("Obtained marks cannot exceed maximum marks");
        }

        double theoryPercent = (theoryMarks / theoryMax) * 100.0;
        double practicalPercent = practicalMax > 0 ? (practicalMarks / practicalMax) * 100.0 : 0.0;
        double totalMax = theoryMax + (practicalMax > 0 ? practicalMax : 0.0);
        double totalObtained = theoryMarks + (practicalMax > 0 ? practicalMarks : 0.0);
        double combinedPercent = totalMax > 0 ? (totalObtained / totalMax) * 100.0 : 0.0;

        List<String> reasons = new ArrayList<>();
        boolean passed;
        double requiredComponentPercent;

        if ("NEXT_STEP1".equals(normalizedType)) {
            requiredComponentPercent = NEXT_STEP1_MIN_PERCENT;
            double effectivePercent = practicalMax > 0 ? combinedPercent : theoryPercent;
            passed = effectivePercent >= NEXT_STEP1_MIN_PERCENT;
            if (!passed) {
                reasons.add(String.format(Locale.ROOT,
                        "NExT Step 1 score %.2f%% is below required %.1f%% minimum",
                        effectivePercent, NEXT_STEP1_MIN_PERCENT));
            } else {
                reasons.add("Meets NMC NExT Step 1 >= 50.0% requirement");
            }
        } else {
            requiredComponentPercent = CBME_COMPONENT_MIN_PERCENT;
            boolean combinedOk = combinedPercent >= CBME_COMBINED_MIN_PERCENT;
            boolean theoryOk = theoryPercent >= CBME_COMPONENT_MIN_PERCENT;
            boolean practicalOk = practicalPercent >= CBME_COMPONENT_MIN_PERCENT;
            passed = combinedOk && theoryOk && practicalOk;

            if (!combinedOk) {
                reasons.add(String.format(Locale.ROOT,
                        "Combined score %.2f%% is below NMC 50.0%% minimum", combinedPercent));
            }
            if (!theoryOk) {
                reasons.add(String.format(Locale.ROOT,
                        "Theory score %.2f%% is below NMC 40.0%% separate passing minimum", theoryPercent));
            }
            if (!practicalOk) {
                reasons.add(String.format(Locale.ROOT,
                        "Practical/Clinical score %.2f%% is below NMC 40.0%% separate passing minimum", practicalPercent));
            }
            if (passed) {
                reasons.add("Meets NMC CBME 50% combined and 40% separate theory/practical passing criteria");
            }
        }

        return new ExamEvaluationResult(
                normalizedType,
                passed,
                passed ? "PASS" : "FAIL",
                round2(theoryPercent),
                round2(practicalPercent),
                round2(combinedPercent),
                CBME_COMBINED_MIN_PERCENT,
                requiredComponentPercent,
                List.copyOf(reasons)
        );
    }

    public AttendanceEvaluationResult evaluateAttendanceGate(
            String component,
            int attendedSessions,
            int totalSessions,
            boolean logbookVerified
    ) {
        String normalizedComponent = normalize(component);
        Double requiredPercent = ATTENDANCE_THRESHOLDS.get(normalizedComponent);
        if (requiredPercent == null) {
            throw new IllegalArgumentException("Unsupported attendance component: " + component);
        }
        if (totalSessions <= 0 || attendedSessions < 0 || attendedSessions > totalSessions) {
            throw new IllegalArgumentException("Invalid attendance session counts");
        }

        double attendedPercent = (attendedSessions * 100.0) / totalSessions;
        boolean isAetcom = "AETCOM".equals(normalizedComponent);
        boolean isElectives = "ELECTIVES".equals(normalizedComponent);

        String status;
        boolean eligibleForExam;
        boolean parentNoticeRequired;
        String message;

        if (attendedPercent < DETENTION_THRESHOLD_PERCENT) {
            status = "DETAINED";
            eligibleForExam = false;
            parentNoticeRequired = true;
            message = isAetcom
                    ? String.format(Locale.ROOT,
                    "DETAINED: AETCOM attendance %.2f%% (<60%%) blocks ALL phase examinations; parent notice required",
                    attendedPercent)
                    : String.format(Locale.ROOT,
                    "DETAINED: %s attendance %.2f%% is below 60%%; parent notice required",
                    normalizedComponent, attendedPercent);
        } else if (attendedPercent < requiredPercent) {
            status = "REMEDIAL_REQUIRED";
            eligibleForExam = false;
            parentNoticeRequired = false;
            message = isAetcom
                    ? String.format(Locale.ROOT,
                    "REMEDIAL REQUIRED: AETCOM attendance %.2f%% is below strict 75%% gatekeeper and blocks ALL phase exams",
                    attendedPercent)
                    : String.format(Locale.ROOT,
                    "REMEDIAL REQUIRED: %s attendance %.2f%% is below required %.1f%% gate",
                    normalizedComponent, attendedPercent, requiredPercent);
        } else if (isElectives && !logbookVerified) {
            status = "LOGBOOK_PENDING";
            eligibleForExam = false;
            parentNoticeRequired = false;
            message = "ELECTIVES attendance meets 75% threshold, but verified logbook is required for eligibility";
        } else {
            status = "ELIGIBLE";
            eligibleForExam = true;
            parentNoticeRequired = false;
            message = String.format(Locale.ROOT,
                    "ELIGIBLE: %s attendance %.2f%% meets NMC %.1f%% requirement",
                    normalizedComponent, attendedPercent, requiredPercent);
        }

        boolean blocksAllExams = isAetcom && !eligibleForExam;

        return new AttendanceEvaluationResult(
                normalizedComponent,
                round2(attendedPercent),
                requiredPercent,
                status,
                eligibleForExam,
                blocksAllExams,
                parentNoticeRequired,
                logbookVerified,
                message
        );
    }

    private static String normalize(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Value must not be blank");
        }
        return value.trim().toUpperCase(Locale.ROOT);
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
