"""Shared router helpers for audit logging, decryption, academic evaluation, and serialization."""

from typing import Any

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import (
    AttendanceRecord,
    AuditLog,
    DiagnosisSubmission,
    ExamMark,
    User,
)
from app.rules.nmc_cbme import (
    evaluate_attendance_gate,
    evaluate_exam_pass,
    summarize_student_eligibility,
)
from app.schemas import (
    AttendanceRecordOut,
    EligibilitySummaryOut,
    EvaluationOut,
    ExamMarkOut,
    StudentAcademicResponse,
    StudentPerformanceRow,
    SubmissionDetail,
    SubmissionSummary,
)
from app.security.crypto import decrypt_json, decrypt_text


def client_ip(request: Request | None) -> str | None:
    """Extract client IP address safely from FastAPI request."""
    if request is None:
        return None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return request.client.host[:64] if request.client else None


def write_audit_log(
    db: Session,
    *,
    actor: User | None,
    action: str,
    target_type: str,
    target_id: str | int,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
    actor_email: str | None = None,
) -> AuditLog:
    """Append an immutable entry to the audit_logs table."""
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else actor_email,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        details_json=details or {},
        ip_address=ip_address,
    )
    db.add(entry)
    db.flush()
    return entry


def build_evaluation_out(db: Session, sub: DiagnosisSubmission) -> EvaluationOut | None:
    """Convert EvaluationResult ORM model into API schema, decrypting faculty notes if present."""
    ev = sub.evaluation
    if ev is None:
        return None

    faculty_notes: str | None = None
    if ev.faculty_notes_enc:
        faculty_notes = decrypt_text(ev.faculty_notes_enc, aad=f"faculty_note:{sub.id}")

    reviewer_name: str | None = None
    if ev.reviewed_by_id:
        reviewer = db.get(User, ev.reviewed_by_id)
        reviewer_name = reviewer.full_name if reviewer else None

    effective_verdict = ev.faculty_verdict or ev.verdict
    effective_score = ev.faculty_score if ev.faculty_score is not None else ev.ml_score

    return EvaluationOut(
        ml_score=ev.ml_score,
        verdict=ev.verdict,
        confidence=ev.confidence,
        rubric_breakdown=ev.rubric_breakdown_json,
        missed_red_flags=ev.missed_red_flags_json,
        cognitive_scores=ev.cognitive_scores_json,
        feedback=ev.feedback_json,
        latency_ms=ev.latency_ms,
        model_version=ev.model_version,
        faculty_verdict=ev.faculty_verdict,
        faculty_score=ev.faculty_score,
        faculty_notes=faculty_notes,
        reviewed_by_name=reviewer_name,
        reviewed_at=ev.reviewed_at,
        effective_verdict=effective_verdict,
        effective_score=effective_score,
    )


def build_submission_detail(db: Session, sub: DiagnosisSubmission) -> SubmissionDetail:
    """Decrypt submission payload & faculty remarks into SubmissionDetail schema."""
    aad = f"submission:{sub.student_id}:{sub.case_id}"
    payload = decrypt_json(sub.encrypted_payload, aad=aad)
    return SubmissionDetail(
        id=sub.id,
        student_id=sub.student_id,
        student_name=sub.student.full_name,
        case_id=sub.case_id,
        case_code=sub.case.case_code,
        case_title=sub.case.title,
        branch_code=sub.case.branch.code,
        branch_name=sub.case.branch.name,
        status=sub.status,
        encryption_alg=sub.encryption_alg,
        payload_sha256=sub.payload_sha256,
        submitted_at=sub.submitted_at,
        payload=payload,
        evaluation=build_evaluation_out(db, sub),
    )


def build_submission_summary(sub: DiagnosisSubmission) -> SubmissionSummary:
    """Build lightweight submission summary without decrypting full diagnostic text."""
    ev = sub.evaluation
    ml_score = ev.ml_score if ev else 0.0
    verdict = ev.verdict if ev else "PENDING"
    effective_score = ev.faculty_score if (ev and ev.faculty_score is not None) else ml_score
    effective_verdict = (ev.faculty_verdict or verdict) if ev else verdict
    confidence = ev.confidence if ev else 0.0

    return SubmissionSummary(
        id=sub.id,
        case_id=sub.case_id,
        case_code=sub.case.case_code,
        case_title=sub.case.title,
        branch_code=sub.case.branch.code,
        branch_name=sub.case.branch.name,
        status=sub.status,
        encryption_alg=sub.encryption_alg,
        submitted_at=sub.submitted_at,
        ml_score=ml_score,
        verdict=verdict,
        effective_score=effective_score,
        effective_verdict=effective_verdict,
        confidence=confidence,
    )


def build_exam_mark_out(mark: ExamMark) -> ExamMarkOut:
    """Evaluate a single ExamMark row against NMC 50%/40% criteria."""
    ev = evaluate_exam_pass(
        theory_marks=mark.theory_marks,
        theory_max=mark.theory_max,
        practical_marks=mark.practical_marks,
        practical_max=mark.practical_max,
        exam_type=mark.exam_type,
    )
    return ExamMarkOut(
        id=mark.id,
        branch_code=mark.branch_code,
        subject_name=mark.subject_name,
        exam_type=mark.exam_type,
        theory_marks=mark.theory_marks,
        theory_max=mark.theory_max,
        practical_marks=mark.practical_marks,
        practical_max=mark.practical_max,
        theory_percent=ev["theory_percent"],
        practical_percent=ev["practical_percent"],
        combined_percent=ev["combined_percent"],
        passed=ev["passed"],
        status=ev["status"],
        failure_reasons=ev["failure_reasons"],
        updated_at=mark.updated_at,
    )


def build_attendance_out(rec: AttendanceRecord) -> AttendanceRecordOut:
    """Evaluate a single AttendanceRecord row against NMC 75%/80% and AETCOM gates."""
    gate = evaluate_attendance_gate(
        component=rec.component,
        attended_percent=rec.attended_percent,
        logbook_verified=rec.logbook_verified,
    )
    return AttendanceRecordOut(
        id=rec.id,
        component=gate["component"],
        branch_code=rec.branch_code,
        attended_sessions=rec.attended_sessions,
        total_sessions=rec.total_sessions,
        attended_percent=gate["attended_percent"],
        logbook_verified=gate["logbook_verified"],
        status=gate["status"],
        required_percent=gate["required_percent"],
        blocks_all_exams=gate["blocks_all_exams"],
        parent_notice_required=gate["parent_notice_required"],
        reason=gate["reason"],
        updated_at=rec.updated_at,
    )


def build_student_academic(student: User, db: Session) -> StudentAcademicResponse:
    """Compute full academic marks, attendance gates, and NExT readiness for a student."""
    marks = list(
        db.scalars(
            select(ExamMark)
            .where(ExamMark.student_id == student.id)
            .order_by(ExamMark.branch_code, ExamMark.exam_type)
        ).all()
    )
    attendance = list(
        db.scalars(
            select(AttendanceRecord)
            .where(AttendanceRecord.student_id == student.id)
            .order_by(AttendanceRecord.component)
        ).all()
    )

    mark_outs = [build_exam_mark_out(m) for m in marks]
    att_outs = [build_attendance_out(a) for a in attendance]
    summary = summarize_student_eligibility(attendance, marks)

    next_papers = [
        {
            "subject": m.subject_name,
            "exam_type": m.exam_type,
            "score_percent": m.combined_percent,
            "passed": m.passed,
        }
        for m in mark_outs
        if m.exam_type in {"NEXT_STEP1", "NEXT_MOCK"}
    ]

    return StudentAcademicResponse(
        exam_marks=mark_outs,
        attendance=att_outs,
        eligibility_summary=EligibilitySummaryOut(**summary),
        next_readiness={
            "score": summary["next_readiness_score"],
            "band": summary["next_readiness_band"],
            "aetcom_gate_passed": summary["aetcom_gate_passed"],
            "overall_eligible": summary["overall_eligible"],
            "next_papers": next_papers,
        },
    )


def compute_student_performance_row(student: User, db: Session) -> StudentPerformanceRow:
    """Summarize student clinical ML scores and NMC academic risk for faculty dashboard."""
    subs = list(
        db.scalars(
            select(DiagnosisSubmission)
            .where(DiagnosisSubmission.student_id == student.id)
            .order_by(DiagnosisSubmission.submitted_at.desc(), DiagnosisSubmission.id.desc())
        ).all()
    )
    scores = [
        (s.evaluation.faculty_score if s.evaluation.faculty_score is not None else s.evaluation.ml_score)
        for s in subs
        if s.evaluation is not None
    ]
    avg_ml_score = round(sum(scores) / len(scores), 1) if scores else None
    latest_eval = next((s.evaluation for s in subs if s.evaluation is not None), None)
    latest_verdict = (
        (latest_eval.faculty_verdict or latest_eval.verdict) if latest_eval is not None else None
    )

    academic = build_student_academic(student, db)
    elig = academic.eligibility_summary
    alerts = list(dict.fromkeys(elig.detention_alerts + elig.blocked_reasons + elig.failed_exams))

    if (
        elig.overall_status in {"DETAINED", "BLOCKED_BY_AETCOM"}
        or len(elig.failed_exams) >= 2
        or (avg_ml_score is not None and avg_ml_score < 50.0)
    ):
        risk_level = "HIGH"
    elif (
        elig.overall_status == "REMEDIAL_REQUIRED"
        or len(elig.failed_exams) == 1
        or (avg_ml_score is not None and avg_ml_score < 68.0)
    ):
        risk_level = "MODERATE"
    else:
        risk_level = "LOW"

    return StudentPerformanceRow(
        id=student.id,
        email=student.email,
        full_name=student.full_name,
        roll_number=student.roll_number,
        phase=student.phase,
        submissions_count=len(subs),
        avg_ml_score=avg_ml_score,
        latest_verdict=latest_verdict,
        eligibility_status=elig.overall_status,
        aetcom_gate_passed=elig.aetcom_gate_passed,
        next_readiness_score=elig.next_readiness_score,
        risk_level=risk_level,
        alerts=alerts,
    )
