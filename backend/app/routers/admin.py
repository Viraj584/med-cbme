"""Faculty / Admin portal endpoints (FACULTY_ADMIN only, 403 for students)."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db.models import (
    AttendanceRecord,
    AuditLog,
    Branch,
    ClinicalCase,
    DiagnosisSubmission,
    ExamMark,
    User,
    utcnow,
)
from app.db.session import get_db
from app.ml.predictor import get_evaluator
from app.routers import (
    build_attendance_out,
    build_exam_mark_out,
    build_student_academic,
    build_submission_detail,
    client_ip,
    compute_student_performance_row,
    write_audit_log,
)
from app.rules.nmc_cbme import evaluate_exam_pass
from app.schemas import (
    AdminDashboardResponse,
    AttendanceRecordOut,
    AttendanceUpsertRequest,
    AuditLogEntry,
    CaseCreateRequest,
    ClinicalCaseSummary,
    ExamMarkOut,
    ExamMarkUpsertRequest,
    MLStatusResponse,
    StudentAdminDetail,
    StudentPerformanceRow,
    SubmissionDetail,
    SubmissionOverrideRequest,
    UserProfile,
)
from app.security.crypto import encrypt_text
from app.security.sessions import require_admin, verify_csrf

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin), Depends(verify_csrf)],
)


def _to_ml_status_response(raw: dict) -> MLStatusResponse:
    """Normalize predictor status/retrain dict into MLStatusResponse."""
    trained = bool(
        raw.get(
            "trained",
            raw.get("model_loaded", raw.get("status") == "retrained"),
        )
    )
    return MLStatusResponse(
        trained=trained,
        model_version=str(raw.get("model_version", "unknown")),
        trained_at=str(raw.get("trained_at", "")),
        samples=int(raw.get("samples", 0)),
        mae=float(raw.get("mae", 0.0)),
        accuracy=float(raw.get("accuracy", 0.0)),
        f1_macro=float(raw.get("f1_macro", 0.0)),
        branches_covered=list(raw.get("branches_covered", [])),
    )


@router.get("/dashboard", response_model=AdminDashboardResponse)
def get_admin_dashboard(db: Session = Depends(get_db)) -> AdminDashboardResponse:
    """Return cohort KPIs, branch breakdown, top performers, at-risk/detention alerts, and ML status."""
    students = list(
        db.scalars(select(User).where(User.role == "STUDENT").order_by(User.id)).all()
    )
    rows = [compute_student_performance_row(st, db) for st in students]

    all_subs = list(
        db.scalars(
            select(DiagnosisSubmission).options(
                joinedload(DiagnosisSubmission.case).joinedload(ClinicalCase.branch),
                joinedload(DiagnosisSubmission.evaluation),
            )
        ).all()
    )
    branches = list(db.scalars(select(Branch).order_by(Branch.id)).all())

    scores = []
    competent_count = 0
    for sub in all_subs:
        if sub.evaluation is None:
            continue
        eff_score = (
            sub.evaluation.faculty_score
            if sub.evaluation.faculty_score is not None
            else sub.evaluation.ml_score
        )
        eff_verdict = sub.evaluation.faculty_verdict or sub.evaluation.verdict
        scores.append(eff_score)
        if eff_verdict == "COMPETENT":
            competent_count += 1

    branch_breakdown: list[dict] = []
    for br in branches:
        br_subs = [s for s in all_subs if s.case.branch.code == br.code and s.evaluation is not None]
        br_scores = [
            (s.evaluation.faculty_score if s.evaluation.faculty_score is not None else s.evaluation.ml_score)
            for s in br_subs
        ]
        br_comp = sum(
            1
            for s in br_subs
            if (s.evaluation.faculty_verdict or s.evaluation.verdict) == "COMPETENT"
        )
        branch_breakdown.append(
            {
                "branch_code": br.code,
                "branch_name": br.name,
                "submissions": len(br_subs),
                "avg_score": round(sum(br_scores) / len(br_scores), 1) if br_scores else None,
                "competent_count": br_comp,
                "competent_rate": round((br_comp / len(br_subs)) * 100.0, 1) if br_subs else 0.0,
            }
        )

    detained_count = sum(1 for r in rows if r.eligibility_status == "DETAINED")
    remediation_count = sum(1 for r in rows if r.risk_level in {"HIGH", "MODERATE"})
    aetcom_blocked_count = sum(1 for r in rows if not r.aetcom_gate_passed)

    kpis = {
        "total_students": len(students),
        "total_submissions": len(all_subs),
        "avg_ml_score": round(sum(scores) / len(scores), 1) if scores else 0.0,
        "competent_rate": round((competent_count / len(scores)) * 100.0, 1) if scores else 0.0,
        "detained_count": detained_count,
        "detention_alerts": detained_count,
        "remediation_count": remediation_count,
        "aetcom_blocked_count": aetcom_blocked_count,
    }

    top_performers = sorted(
        [r for r in rows if r.risk_level == "LOW"],
        key=lambda r: (r.next_readiness_score, r.avg_ml_score or 0.0),
        reverse=True,
    )[:5]
    at_risk_alerts = sorted(
        [r for r in rows if r.risk_level in {"HIGH", "MODERATE"}],
        key=lambda r: (0 if r.risk_level == "HIGH" else 1, r.next_readiness_score),
    )

    ml_status = _to_ml_status_response(get_evaluator().status())

    return AdminDashboardResponse(
        kpis=kpis,
        branch_breakdown=branch_breakdown,
        top_performers=top_performers,
        at_risk_alerts=at_risk_alerts,
        ml_status=ml_status,
    )


@router.get("/students", response_model=list[StudentPerformanceRow])
def list_students(
    branch_code: str | None = Query(default=None),
    risk: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[StudentPerformanceRow]:
    """List students with clinical ML averages, NMC eligibility status, and risk flags."""
    students = list(
        db.scalars(select(User).where(User.role == "STUDENT").order_by(User.full_name)).all()
    )

    if branch_code:
        bc = branch_code.strip().lower()
        sub_student_ids = set(
            db.scalars(
                select(DiagnosisSubmission.student_id)
                .join(ClinicalCase)
                .join(Branch)
                .where(Branch.code == bc)
            ).all()
        )
        mark_student_ids = set(
            db.scalars(
                select(ExamMark.student_id).where(ExamMark.branch_code == bc)
            ).all()
        )
        matching_ids = sub_student_ids | mark_student_ids
        students = [s for s in students if s.id in matching_ids or s.primary_branch_code == bc]

    rows = [compute_student_performance_row(st, db) for st in students]
    if risk:
        risk_norm = risk.strip().upper()
        rows = [r for r in rows if r.risk_level == risk_norm]
    return rows


@router.get("/students/{student_id}", response_model=StudentAdminDetail)
def get_student_detail(
    student_id: int,
    db: Session = Depends(get_db),
) -> StudentAdminDetail:
    """Return full student profile, decrypted diagnostic submissions, marks, and attendance gates."""
    student = db.scalar(select(User).where(User.id == student_id, User.role == "STUDENT"))
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")

    subs = list(
        db.scalars(
            select(DiagnosisSubmission)
            .options(
                joinedload(DiagnosisSubmission.student),
                joinedload(DiagnosisSubmission.case).joinedload(ClinicalCase.branch),
                joinedload(DiagnosisSubmission.evaluation),
            )
            .where(DiagnosisSubmission.student_id == student.id)
            .order_by(DiagnosisSubmission.submitted_at.desc(), DiagnosisSubmission.id.desc())
        ).all()
    )

    return StudentAdminDetail(
        profile=UserProfile.model_validate(student),
        submissions=[build_submission_detail(db, s) for s in subs],
        academic=build_student_academic(student, db),
    )


@router.post("/students/{student_id}/marks", response_model=ExamMarkOut)
def upsert_student_mark(
    student_id: int,
    body: ExamMarkUpsertRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ExamMarkOut:
    """Create or update a student's exam mark and record an audit log entry."""
    student = db.scalar(select(User).where(User.id == student_id, User.role == "STUDENT"))
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")

    try:
        ev = evaluate_exam_pass(
            theory_marks=body.theory_marks,
            theory_max=body.theory_max,
            practical_marks=body.practical_marks,
            practical_max=body.practical_max,
            exam_type=body.exam_type,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    branch_code = body.branch_code.strip().lower()
    mark = db.scalar(
        select(ExamMark).where(
            ExamMark.student_id == student.id,
            ExamMark.branch_code == branch_code,
            ExamMark.exam_type == body.exam_type,
        )
    )
    if mark is None:
        mark = ExamMark(
            student_id=student.id,
            branch_code=branch_code,
            subject_name=body.subject_name.strip(),
            exam_type=body.exam_type,
            theory_marks=body.theory_marks,
            theory_max=body.theory_max,
            practical_marks=body.practical_marks,
            practical_max=body.practical_max,
            updated_by_id=admin_user.id,
            updated_at=utcnow(),
        )
        db.add(mark)
        db.flush()
    else:
        mark.subject_name = body.subject_name.strip()
        mark.theory_marks = body.theory_marks
        mark.theory_max = body.theory_max
        mark.practical_marks = body.practical_marks
        mark.practical_max = body.practical_max
        mark.updated_by_id = admin_user.id
        mark.updated_at = utcnow()

    write_audit_log(
        db,
        actor=admin_user,
        action="EXAM_MARK_UPSERT",
        target_type="exam_mark",
        target_id=f"{student.id}:{branch_code}:{body.exam_type}",
        details={
            "student_id": student.id,
            "combined_percent": ev["combined_percent"],
            "passed": ev["passed"],
        },
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(mark)
    return build_exam_mark_out(mark)


@router.post("/students/{student_id}/attendance", response_model=AttendanceRecordOut)
def upsert_student_attendance(
    student_id: int,
    body: AttendanceUpsertRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AttendanceRecordOut:
    """Create or update a student's NMC attendance gate record and record an audit log entry."""
    student = db.scalar(select(User).where(User.id == student_id, User.role == "STUDENT"))
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")

    if body.attended_sessions > body.total_sessions:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="attended_sessions cannot exceed total_sessions",
        )

    pct = (
        round(body.attended_percent, 2)
        if body.attended_percent is not None
        else round((body.attended_sessions / body.total_sessions) * 100.0, 2)
    )
    branch_code = body.branch_code.strip().upper() if body.branch_code.strip().upper() == "ALL" else body.branch_code.strip().lower()

    rec = db.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.student_id == student.id,
            AttendanceRecord.component == body.component,
            AttendanceRecord.branch_code == branch_code,
        )
    )
    if rec is None:
        rec = AttendanceRecord(
            student_id=student.id,
            component=body.component,
            branch_code=branch_code,
            attended_sessions=body.attended_sessions,
            total_sessions=body.total_sessions,
            attended_percent=pct,
            logbook_verified=body.logbook_verified,
            updated_by_id=admin_user.id,
            updated_at=utcnow(),
        )
        db.add(rec)
        db.flush()
    else:
        rec.attended_sessions = body.attended_sessions
        rec.total_sessions = body.total_sessions
        rec.attended_percent = pct
        rec.logbook_verified = body.logbook_verified
        rec.updated_by_id = admin_user.id
        rec.updated_at = utcnow()

    out = build_attendance_out(rec)
    write_audit_log(
        db,
        actor=admin_user,
        action="ATTENDANCE_UPSERT",
        target_type="attendance",
        target_id=f"{student.id}:{body.component}:{branch_code}",
        details={
            "student_id": student.id,
            "attended_percent": out.attended_percent,
            "status": out.status,
            "blocks_all_exams": out.blocks_all_exams,
        },
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(rec)
    return build_attendance_out(rec)


@router.post("/submissions/{submission_id}/override", response_model=SubmissionDetail)
def override_submission_evaluation(
    submission_id: int,
    body: SubmissionOverrideRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SubmissionDetail:
    """Record encrypted faculty override verdict, score, and notes with audit logging."""
    sub = db.scalar(
        select(DiagnosisSubmission)
        .options(
            joinedload(DiagnosisSubmission.student),
            joinedload(DiagnosisSubmission.case).joinedload(ClinicalCase.branch),
            joinedload(DiagnosisSubmission.evaluation),
        )
        .where(DiagnosisSubmission.id == submission_id)
    )
    if sub is None or sub.evaluation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    sub.evaluation.faculty_verdict = body.faculty_verdict
    sub.evaluation.faculty_score = body.faculty_score
    sub.evaluation.faculty_notes_enc = encrypt_text(
        body.faculty_notes.strip(), aad=f"faculty_note:{sub.id}"
    )
    sub.evaluation.reviewed_by_id = admin_user.id
    sub.evaluation.reviewed_at = utcnow()
    sub.status = "FACULTY_REVIEWED"

    write_audit_log(
        db,
        actor=admin_user,
        action="FACULTY_OVERRIDE",
        target_type="submission",
        target_id=sub.id,
        details={
            "student_id": sub.student_id,
            "ml_score": sub.evaluation.ml_score,
            "faculty_score": body.faculty_score,
            "faculty_verdict": body.faculty_verdict,
        },
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(sub)
    return build_submission_detail(db, sub)


@router.post("/cases", response_model=ClinicalCaseSummary, status_code=status.HTTP_201_CREATED)
def create_clinical_case(
    body: CaseCreateRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ClinicalCaseSummary:
    """Create a new branch-specific clinical case and evaluation rubric."""
    branch = db.scalar(select(Branch).where(Branch.code == body.branch_code.strip().lower()))
    if branch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinical branch not found")

    case_code_norm = body.case_code.strip().upper()
    if db.scalar(select(ClinicalCase).where(ClinicalCase.case_code == case_code_norm)) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Case code already exists")

    case = ClinicalCase(
        case_code=case_code_norm,
        branch_id=branch.id,
        title=body.title.strip(),
        phase=body.phase.strip(),
        difficulty=body.difficulty,
        patient_age=body.patient_age,
        patient_sex=body.patient_sex.strip(),
        chief_complaint=body.chief_complaint.strip(),
        patient_vignette=body.patient_vignette.strip(),
        vitals_json=body.vitals,
        criteria_summary_json=body.criteria_summary,
        rubric_json=body.rubric,
        created_by_id=admin_user.id,
    )
    db.add(case)
    db.flush()

    write_audit_log(
        db,
        actor=admin_user,
        action="CASE_CREATED",
        target_type="clinical_case",
        target_id=case.id,
        details={"case_code": case.case_code, "branch_code": branch.code},
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(case)

    return ClinicalCaseSummary(
        id=case.id,
        case_code=case.case_code,
        branch_code=branch.code,
        branch_name=branch.name,
        title=case.title,
        phase=case.phase,
        difficulty=case.difficulty,
        patient_age=case.patient_age,
        patient_sex=case.patient_sex,
        chief_complaint=case.chief_complaint,
        created_at=case.created_at,
    )


@router.get("/audit", response_model=list[AuditLogEntry])
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[AuditLogEntry]:
    """Return latest entries from the append-only audit log."""
    logs = list(
        db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(limit)).all()
    )
    return [
        AuditLogEntry(
            id=entry.id,
            actor_id=entry.actor_id,
            actor_email=entry.actor_email,
            action=entry.action,
            target_type=entry.target_type,
            target_id=entry.target_id,
            details=entry.details_json,
            ip_address=entry.ip_address,
            created_at=entry.created_at,
        )
        for entry in logs
    ]


@router.get("/ml/status", response_model=MLStatusResponse)
def get_ml_status() -> MLStatusResponse:
    """Return trained ML model metrics and coverage."""
    return _to_ml_status_response(get_evaluator().status())


@router.post("/ml/retrain", response_model=MLStatusResponse)
def retrain_ml_model(
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> MLStatusResponse:
    """Trigger ML model retraining and reload active predictor."""
    status_dict = get_evaluator().retrain()
    write_audit_log(
        db,
        actor=admin_user,
        action="ML_RETRAIN",
        target_type="ml_model",
        target_id=status_dict.get("model_version", "unknown"),
        details={
            "samples": status_dict.get("samples"),
            "mae": status_dict.get("mae"),
            "accuracy": status_dict.get("accuracy"),
        },
        ip_address=client_ip(request),
    )
    db.commit()
    return _to_ml_status_response(status_dict)
