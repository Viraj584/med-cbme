"""Tests for NMC CBME 50%/40% passing criteria and 75%/80% AETCOM attendance gates."""

import pytest

from app.rules.nmc_cbme import (
    evaluate_attendance_gate,
    evaluate_exam_pass,
    summarize_student_eligibility,
)


def test_exam_pass_50_combined_40_separate():
    # Exact boundary: 40% theory + 60% practical => 50% combined => PASS
    res = evaluate_exam_pass(40, 100, 60, 100, "UNIVERSITY")
    assert res["passed"] is True
    assert res["combined_percent"] == 50.0

    # Combined >= 50% (51.5%), but practical < 40% => FAIL
    fail_prac = evaluate_exam_pass(65, 100, 38, 100, "UNIVERSITY")
    assert fail_prac["passed"] is False
    assert fail_prac["status"] == "FAIL"
    assert any("Practical" in r for r in fail_prac["failure_reasons"])

    # Combined >= 50% (54.5%), but theory < 40% => FAIL
    fail_theory = evaluate_exam_pass(39, 100, 70, 100, "INTERNAL")
    assert fail_theory["passed"] is False
    assert any("Theory" in r for r in fail_theory["failure_reasons"])

    # Both >= 40% (45% and 45%), but combined < 50% => FAIL
    fail_comb = evaluate_exam_pass(45, 100, 45, 100, "UNIVERSITY")
    assert fail_comb["passed"] is False
    assert any("Combined" in r for r in fail_comb["failure_reasons"])


def test_next_step1_50_percent_gate():
    assert evaluate_exam_pass(99, 200, 0, 0, "NEXT_STEP1")["passed"] is False
    assert evaluate_exam_pass(100, 200, 0, 0, "NEXT_STEP1")["passed"] is True


def test_attendance_gates_and_aetcom_gatekeeper():
    assert evaluate_attendance_gate("THEORY", 75.0)["status"] == "ELIGIBLE"
    remedial = evaluate_attendance_gate("THEORY", 74.0)
    assert remedial["status"] == "REMEDIAL_REQUIRED"
    assert remedial["blocks_all_exams"] is False
    assert remedial["parent_notice_required"] is False

    assert evaluate_attendance_gate("PRACTICAL", 80.0)["status"] == "ELIGIBLE"
    assert evaluate_attendance_gate("PRACTICAL", 78.0)["status"] == "REMEDIAL_REQUIRED"
    assert evaluate_attendance_gate("FAP", 79.0)["status"] == "REMEDIAL_REQUIRED"

    # AETCOM < 75% blocks ALL exams
    aetcom_rem = evaluate_attendance_gate("AETCOM", 70.0)
    assert aetcom_rem["status"] == "REMEDIAL_REQUIRED"
    assert aetcom_rem["blocks_all_exams"] is True
    assert aetcom_rem["parent_notice_required"] is False

    # < 60% => DETAINED + parent notice required
    aetcom_det = evaluate_attendance_gate("AETCOM", 54.0)
    assert aetcom_det["status"] == "DETAINED"
    assert aetcom_det["blocks_all_exams"] is True
    assert aetcom_det["parent_notice_required"] is True

    # Electives require logbook verification
    assert evaluate_attendance_gate("ELECTIVES", 82.0, logbook_verified=False)["status"] == "REMEDIAL_REQUIRED"
    assert evaluate_attendance_gate("ELECTIVES", 82.0, logbook_verified=True)["status"] == "ELIGIBLE"


def test_summarize_student_eligibility():
    eligible_summary = summarize_student_eligibility(
        attendance_records=[
            {"component": "THEORY", "attended_percent": 88.0, "logbook_verified": True},
            {"component": "PRACTICAL", "attended_percent": 90.0, "logbook_verified": True},
            {"component": "AETCOM", "attended_percent": 92.0, "logbook_verified": True},
        ],
        exam_marks=[
            {"subject_name": "OBGYN", "exam_type": "UNIVERSITY", "theory_marks": 78, "theory_max": 100, "practical_marks": 82, "practical_max": 100},
        ],
    )
    assert eligible_summary["overall_eligible"] is True
    assert eligible_summary["overall_status"] == "ELIGIBLE"
    assert eligible_summary["aetcom_gate_passed"] is True
    assert eligible_summary["next_readiness_band"] == "READY"

    detained_summary = summarize_student_eligibility(
        attendance_records=[
            {"component": "THEORY", "attended_percent": 68.0, "logbook_verified": True},
            {"component": "AETCOM", "attended_percent": 54.0, "logbook_verified": False},
        ],
        exam_marks=[
            {"subject_name": "Medicine", "exam_type": "INTERNAL", "theory_marks": 48, "theory_max": 100, "practical_marks": 34, "practical_max": 100},
        ],
    )
    assert detained_summary["overall_eligible"] is False
    assert detained_summary["overall_status"] == "DETAINED"
    assert detained_summary["aetcom_gate_passed"] is False
    assert len(detained_summary["detention_alerts"]) >= 1
    assert len(detained_summary["failed_exams"]) == 1

    with pytest.raises(ValueError):
        evaluate_attendance_gate("UNKNOWN", 80.0)
