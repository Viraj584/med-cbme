package com.medcbme.rules;

import com.medcbme.model.Dtos.AttendanceEvaluationResult;
import com.medcbme.model.Dtos.ExamEvaluationResult;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NmcCbmeRulesServiceTest {

    private final NmcCbmeRulesService rulesService = new NmcCbmeRulesService();

    @Test
    void examFailsWhenCombinedIsAbove50ButPracticalIsBelow40() {
        ExamEvaluationResult result = rulesService.evaluateExamPass(
                "UNIVERSITY", 72.0, 100.0, 38.0, 100.0
        );

        assertFalse(result.passed());
        assertEquals("FAIL", result.status());
        assertEquals(55.0, result.combinedPercent());
        assertEquals(72.0, result.theoryPercent());
        assertEquals(38.0, result.practicalPercent());
        assertTrue(result.reasons().stream().anyMatch(r -> r.contains("40.0%")));
    }

    @Test
    void examFailsWhenCombinedIsAbove50ButTheoryIsBelow40() {
        ExamEvaluationResult result = rulesService.evaluateExamPass(
                "INTERNAL", 39.0, 100.0, 75.0, 100.0
        );

        assertFalse(result.passed());
        assertEquals("FAIL", result.status());
        assertEquals(57.0, result.combinedPercent());
        assertEquals(39.0, result.theoryPercent());
    }

    @Test
    void examPassesAtExact50CombinedAnd40ComponentBoundary() {
        ExamEvaluationResult result = rulesService.evaluateExamPass(
                "UNIVERSITY", 40.0, 100.0, 60.0, 100.0
        );

        assertTrue(result.passed());
        assertEquals("PASS", result.status());
        assertEquals(50.0, result.combinedPercent());
        assertEquals(40.0, result.theoryPercent());
        assertEquals(60.0, result.practicalPercent());
    }

    @Test
    void examFailsWhenBothComponentsAbove40ButCombinedBelow50() {
        ExamEvaluationResult result = rulesService.evaluateExamPass(
                "INTERNAL", 45.0, 100.0, 48.0, 100.0
        );

        assertFalse(result.passed());
        assertEquals("FAIL", result.status());
        assertEquals(46.5, result.combinedPercent());
    }

    @Test
    void nextStep1Requires50PercentThreshold() {
        ExamEvaluationResult pass = rulesService.evaluateExamPass(
                "NEXT_STEP1", 50.0, 100.0, 0.0, 0.0
        );
        ExamEvaluationResult fail = rulesService.evaluateExamPass(
                "NEXT_STEP1", 49.5, 100.0, 0.0, 0.0
        );

        assertTrue(pass.passed());
        assertEquals("PASS", pass.status());
        assertFalse(fail.passed());
        assertEquals("FAIL", fail.status());
    }

    @Test
    void aetcomBelow75BlocksAllPhaseExams() {
        AttendanceEvaluationResult aetcom72 = rulesService.evaluateAttendanceGate(
                "AETCOM", 72, 100, true
        );

        assertEquals("REMEDIAL_REQUIRED", aetcom72.status());
        assertFalse(aetcom72.eligibleForExam());
        assertTrue(aetcom72.blocksAllExams());
        assertFalse(aetcom72.parentNoticeRequired());

        AttendanceEvaluationResult aetcom75 = rulesService.evaluateAttendanceGate(
                "AETCOM", 75, 100, true
        );
        assertEquals("ELIGIBLE", aetcom75.status());
        assertTrue(aetcom75.eligibleForExam());
        assertFalse(aetcom75.blocksAllExams());
    }

    @Test
    void attendanceBelow60TriggersDetentionAndParentNotice() {
        AttendanceEvaluationResult theory58 = rulesService.evaluateAttendanceGate(
                "THEORY", 58, 100, true
        );

        assertEquals("DETAINED", theory58.status());
        assertFalse(theory58.eligibleForExam());
        assertTrue(theory58.parentNoticeRequired());
        assertFalse(theory58.blocksAllExams());

        AttendanceEvaluationResult aetcom55 = rulesService.evaluateAttendanceGate(
                "AETCOM", 55, 100, true
        );
        assertEquals("DETAINED", aetcom55.status());
        assertTrue(aetcom55.parentNoticeRequired());
        assertTrue(aetcom55.blocksAllExams());
    }

    @Test
    void practicalClinicalAndFapRequire80PercentAndElectivesRequireLogbook() {
        AttendanceEvaluationResult practical78 = rulesService.evaluateAttendanceGate(
                "PRACTICAL", 78, 100, true
        );
        AttendanceEvaluationResult fap80 = rulesService.evaluateAttendanceGate(
                "FAP", 80, 100, true
        );
        AttendanceEvaluationResult electivesNoLogbook = rulesService.evaluateAttendanceGate(
                "ELECTIVES", 82, 100, false
        );
        AttendanceEvaluationResult electivesVerified = rulesService.evaluateAttendanceGate(
                "ELECTIVES", 75, 100, true
        );

        assertEquals("REMEDIAL_REQUIRED", practical78.status());
        assertFalse(practical78.eligibleForExam());

        assertEquals("ELIGIBLE", fap80.status());
        assertTrue(fap80.eligibleForExam());

        assertEquals("LOGBOOK_PENDING", electivesNoLogbook.status());
        assertFalse(electivesNoLogbook.eligibleForExam());

        assertEquals("ELIGIBLE", electivesVerified.status());
        assertTrue(electivesVerified.eligibleForExam());
    }

    @Test
    void invalidInputsThrowIllegalArgumentException() {
        assertThrows(IllegalArgumentException.class,
                () -> rulesService.evaluateExamPass("UNKNOWN", 50, 100, 50, 100));
        assertThrows(IllegalArgumentException.class,
                () -> rulesService.evaluateAttendanceGate("UNKNOWN", 75, 100, true));
        assertThrows(IllegalArgumentException.class,
                () -> rulesService.evaluateAttendanceGate("THEORY", 105, 100, true));
    }
}
