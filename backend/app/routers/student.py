"""Authenticated student portal endpoints: branches, cases, encrypted submissions, and academic tracker."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db.models import (
    Branch,
    ClinicalCase,
    DiagnosisSubmission,
    EvaluationResult,
    User,
)
from app.db.session import get_db
from app.ml.predictor import get_evaluator
from app.routers import (
    build_student_academic,
    build_submission_detail,
    build_submission_summary,
    client_ip,
    write_audit_log,
)
from app.schemas import (
    BranchSummary,
    ClinicalCaseDetail,
    ClinicalCaseSummary,
    StudentAcademicResponse,
    SubmissionCreateRequest,
    SubmissionDetail,
    SubmissionSummary,
)
from app.security.crypto import encrypt_json, sha256_hex
from app.security.sessions import get_current_user, verify_csrf

router = APIRouter(
    tags=["student"],
    dependencies=[Depends(get_current_user), Depends(verify_csrf)],
)


@router.get("/branches", response_model=list[BranchSummary])
def list_branches(db: Session = Depends(get_db)) -> list[BranchSummary]:
    """List all 7 NMC clinical branches with their judging criteria weights and case counts."""
    counts = dict(
        db.execute(
            select(ClinicalCase.branch_id, func.count(ClinicalCase.id)).group_by(ClinicalCase.branch_id)
        ).all()
    )
    branches = list(db.scalars(select(Branch).order_by(Branch.id)).all())
    return [
        BranchSummary(
            id=b.id,
            code=b.code,
            name=b.name,
            department=b.department,
            judging_criteria_summary=b.judging_criteria_summary,
            rubric_weights=b.rubric_weights_json,
            next_paper=b.next_paper,
            case_count=int(counts.get(b.id, 0)),
        )
        for b in branches
    ]


@router.get("/cases", response_model=list[ClinicalCaseSummary])
def list_cases(
    branch_code: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[ClinicalCaseSummary]:
    """List clinical cases, optionally filtered by branch_code."""
    stmt = (
        select(ClinicalCase)
        .options(joinedload(ClinicalCase.branch))
        .order_by(ClinicalCase.case_code)
    )
    if branch_code:
        stmt = stmt.join(Branch).where(Branch.code == branch_code.strip().lower())

    cases = list(db.scalars(stmt).all())
    return [
        ClinicalCaseSummary(
            id=c.id,
            case_code=c.case_code,
            branch_code=c.branch.code,
            branch_name=c.branch.name,
            title=c.title,
            phase=c.phase,
            difficulty=c.difficulty,
            patient_age=c.patient_age,
            patient_sex=c.patient_sex,
            chief_complaint=c.chief_complaint,
            created_at=c.created_at,
        )
        for c in cases
    ]


@router.get("/cases/{case_id}", response_model=ClinicalCaseDetail)
def get_case_detail(
    case_id: int,
    db: Session = Depends(get_db),
) -> ClinicalCaseDetail:
    """Return patient vignette, vitals, and branch criteria checklist without leaking gold answers."""
    case = db.scalar(
        select(ClinicalCase)
        .options(joinedload(ClinicalCase.branch))
        .where(ClinicalCase.id == case_id)
    )
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinical case not found")

    return ClinicalCaseDetail(
        id=case.id,
        case_code=case.case_code,
        branch_code=case.branch.code,
        branch_name=case.branch.name,
        branch_judging_focus=case.branch.judging_criteria_summary,
        title=case.title,
        phase=case.phase,
        difficulty=case.difficulty,
        patient_age=case.patient_age,
        patient_sex=case.patient_sex,
        chief_complaint=case.chief_complaint,
        patient_vignette=case.patient_vignette,
        vitals=case.vitals_json,
        criteria_checklist=case.criteria_summary_json,
        created_at=case.created_at,
    )


@router.post("/submissions", response_model=SubmissionDetail, status_code=status.HTTP_201_CREATED)
def submit_diagnosis(
    body: SubmissionCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmissionDetail:
    """Encrypt clinical diagnosis with AES-256-GCM, run ML evaluator, and persist evaluation."""
    case = db.scalar(
        select(ClinicalCase)
        .options(joinedload(ClinicalCase.branch))
        .where(ClinicalCase.id == body.case_id)
    )
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinical case not found")

    payload_dict = {
        "primary_diagnosis": body.primary_diagnosis.strip(),
        "differentials": [d.strip() for d in body.differentials if d.strip()],
        "history_findings": body.history_findings.strip(),
        "exam_findings": body.exam_findings.strip(),
        "investigations": [i.strip() for i in body.investigations if i.strip()],
        "management_plan": body.management_plan.strip(),
        "red_flags_identified": [r.strip() for r in body.red_flags_identified if r.strip()],
        "aetcom_notes": body.aetcom_notes.strip(),
    }

    aad = f"submission:{current_user.id}:{case.id}"
    encrypted_payload = encrypt_json(payload_dict, aad=aad)
    digest = sha256_hex(encrypted_payload)

    submission = DiagnosisSubmission(
        student_id=current_user.id,
        case_id=case.id,
        encrypted_payload=encrypted_payload,
        encryption_alg="AES-256-GCM",
        payload_sha256=digest,
        status="EVALUATED",
    )
    db.add(submission)
    db.flush()

    ml_out = get_evaluator().evaluate(payload_dict, case.rubric_json, case.branch.code)
    evaluation = EvaluationResult(
        submission_id=submission.id,
        ml_score=float(ml_out["ml_score"]),
        verdict=str(ml_out["verdict"]),
        confidence=float(ml_out["confidence"]),
        rubric_breakdown_json=dict(ml_out["rubric_breakdown"]),
        missed_red_flags_json=list(ml_out["missed_red_flags"]),
        cognitive_scores_json=dict(ml_out["cognitive_scores"]),
        feedback_json=list(ml_out["feedback"]),
        latency_ms=float(ml_out["latency_ms"]),
        model_version=str(ml_out["model_version"]),
    )
    db.add(evaluation)

    write_audit_log(
        db,
        actor=current_user,
        action="SUBMISSION_CREATED",
        target_type="submission",
        target_id=submission.id,
        details={
            "case_code": case.case_code,
            "branch_code": case.branch.code,
            "ml_score": evaluation.ml_score,
            "verdict": evaluation.verdict,
            "encryption_alg": "AES-256-GCM",
        },
        ip_address=client_ip(request),
    )
    db.commit()

    loaded = db.scalar(
        select(DiagnosisSubmission)
        .options(
            joinedload(DiagnosisSubmission.student),
            joinedload(DiagnosisSubmission.case).joinedload(ClinicalCase.branch),
            joinedload(DiagnosisSubmission.evaluation),
        )
        .where(DiagnosisSubmission.id == submission.id)
    )
    return build_submission_detail(db, loaded)


@router.get("/submissions", response_model=list[SubmissionSummary])
def list_my_submissions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SubmissionSummary]:
    """List current student's encrypted diagnostic submissions and evaluations."""
    subs = list(
        db.scalars(
            select(DiagnosisSubmission)
            .options(
                joinedload(DiagnosisSubmission.case).joinedload(ClinicalCase.branch),
                joinedload(DiagnosisSubmission.evaluation),
            )
            .where(DiagnosisSubmission.student_id == current_user.id)
            .order_by(DiagnosisSubmission.submitted_at.desc(), DiagnosisSubmission.id.desc())
        ).all()
    )
    return [build_submission_summary(s) for s in subs]


@router.get("/submissions/{submission_id}", response_model=SubmissionDetail)
def get_submission_detail(
    submission_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmissionDetail:
    """Return decrypted submission and ML/faculty evaluation for owner or faculty admin."""
    sub = db.scalar(
        select(DiagnosisSubmission)
        .options(
            joinedload(DiagnosisSubmission.student),
            joinedload(DiagnosisSubmission.case).joinedload(ClinicalCase.branch),
            joinedload(DiagnosisSubmission.evaluation),
        )
        .where(DiagnosisSubmission.id == submission_id)
    )
    if sub is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    if sub.student_id != current_user.id and current_user.role != "FACULTY_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view another student's diagnostic submission",
        )

    return build_submission_detail(db, sub)


@router.get("/student/academic", response_model=StudentAcademicResponse)
def get_my_academic_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StudentAcademicResponse:
    """Return exam marks, attendance gates, overall NMC eligibility, and NExT readiness."""
    return build_student_academic(current_user, db)
