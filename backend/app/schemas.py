"""Pydantic v2 request and response schemas for MedCBME API."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_email_value(value: str) -> str:
    cleaned = value.strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
        raise ValueError("Invalid email address")
    return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str = Field(min_length=1)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email_value(v)


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=255)
    roll_number: str | None = Field(default=None, max_length=64)
    phase: str | None = Field(default="Phase III Part 1", max_length=64)
    role: Literal["STUDENT", "FACULTY_ADMIN"] = "STUDENT"

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email_value(v)


class UserProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    roll_number: str | None = None
    phase: str | None = None
    primary_branch_code: str | None = None
    is_active: bool
    created_at: datetime


class BranchSummary(BaseModel):
    id: int
    code: str
    name: str
    department: str
    judging_criteria_summary: str
    rubric_weights: dict[str, float]
    next_paper: str
    case_count: int


class ClinicalCaseSummary(BaseModel):
    id: int
    case_code: str
    branch_code: str
    branch_name: str
    title: str
    phase: str
    difficulty: str
    patient_age: int
    patient_sex: str
    chief_complaint: str
    created_at: datetime


class ClinicalCaseDetail(BaseModel):
    """Student-facing case detail: omits expected_primary, gold_reasoning, and rubric answers."""

    id: int
    case_code: str
    branch_code: str
    branch_name: str
    branch_judging_focus: str
    title: str
    phase: str
    difficulty: str
    patient_age: int
    patient_sex: str
    chief_complaint: str
    patient_vignette: str
    vitals: dict[str, Any]
    criteria_checklist: list[dict[str, Any]]
    created_at: datetime


class CaseCreateRequest(BaseModel):
    case_code: str = Field(min_length=3, max_length=32)
    branch_code: str = Field(min_length=2, max_length=32)
    title: str = Field(min_length=4, max_length=255)
    phase: str = Field(default="Phase III Part 2", max_length=64)
    difficulty: Literal["FOUNDATIONAL", "INTERMEDIATE", "HIGH_ACUITY"] = "INTERMEDIATE"
    patient_age: int = Field(ge=0, le=120)
    patient_sex: str = Field(min_length=1, max_length=16)
    chief_complaint: str = Field(min_length=3, max_length=255)
    patient_vignette: str = Field(min_length=20)
    vitals: dict[str, Any]
    criteria_summary: list[dict[str, Any]]
    rubric: dict[str, Any]


class SubmissionCreateRequest(BaseModel):
    case_id: int
    primary_diagnosis: str = Field(min_length=2, max_length=500)
    differentials: list[str] = Field(default_factory=list)
    history_findings: str = Field(min_length=5)
    exam_findings: str = Field(min_length=5)
    investigations: list[str] = Field(default_factory=list)
    management_plan: str = Field(min_length=5)
    red_flags_identified: list[str] = Field(default_factory=list)
    aetcom_notes: str = Field(default="")


class EvaluationOut(BaseModel):
    ml_score: float
    verdict: str
    confidence: float
    rubric_breakdown: dict[str, float]
    missed_red_flags: list[str]
    cognitive_scores: dict[str, float]
    feedback: list[str]
    latency_ms: float
    model_version: str
    faculty_verdict: str | None = None
    faculty_score: float | None = None
    faculty_notes: str | None = None
    reviewed_by_name: str | None = None
    reviewed_at: datetime | None = None
    effective_verdict: str
    effective_score: float


class SubmissionSummary(BaseModel):
    id: int
    case_id: int
    case_code: str
    case_title: str
    branch_code: str
    branch_name: str
    status: str
    encryption_alg: str
    submitted_at: datetime
    ml_score: float
    verdict: str
    effective_score: float
    effective_verdict: str
    confidence: float


class SubmissionDetail(BaseModel):
    id: int
    student_id: int
    student_name: str
    case_id: int
    case_code: str
    case_title: str
    branch_code: str
    branch_name: str
    status: str
    encryption_alg: str
    payload_sha256: str
    submitted_at: datetime
    payload: dict[str, Any]
    evaluation: EvaluationOut | None = None


class ExamMarkOut(BaseModel):
    id: int
    branch_code: str
    subject_name: str
    exam_type: str
    theory_marks: float
    theory_max: float
    practical_marks: float
    practical_max: float
    theory_percent: float
    practical_percent: float
    combined_percent: float
    passed: bool
    status: str
    failure_reasons: list[str]
    updated_at: datetime


class AttendanceRecordOut(BaseModel):
    id: int
    component: str
    branch_code: str
    attended_sessions: int
    total_sessions: int
    attended_percent: float
    logbook_verified: bool
    status: str
    required_percent: float
    blocks_all_exams: bool
    parent_notice_required: bool
    reason: str
    updated_at: datetime


class EligibilitySummaryOut(BaseModel):
    overall_eligible: bool
    overall_status: str
    aetcom_gate_passed: bool
    blocked_reasons: list[str]
    detention_alerts: list[str]
    remedial_items: list[str]
    failed_exams: list[str]
    next_readiness_score: float
    next_readiness_band: str


class StudentAcademicResponse(BaseModel):
    exam_marks: list[ExamMarkOut]
    attendance: list[AttendanceRecordOut]
    eligibility_summary: EligibilitySummaryOut
    next_readiness: dict[str, Any]


class ExamMarkUpsertRequest(BaseModel):
    branch_code: str = Field(min_length=2, max_length=32)
    subject_name: str = Field(min_length=2, max_length=128)
    exam_type: Literal["INTERNAL", "UNIVERSITY", "NEXT_STEP1", "NEXT_MOCK"]
    theory_marks: float = Field(ge=0.0)
    theory_max: float = Field(gt=0.0, default=100.0)
    practical_marks: float = Field(ge=0.0, default=0.0)
    practical_max: float = Field(ge=0.0, default=100.0)


class AttendanceUpsertRequest(BaseModel):
    component: Literal[
        "THEORY", "PRACTICAL", "CLINICAL", "FOUNDATION", "AETCOM", "FAP", "ELECTIVES"
    ]
    branch_code: str = Field(default="ALL", max_length=32)
    attended_sessions: int = Field(ge=0)
    total_sessions: int = Field(gt=0, default=100)
    attended_percent: float | None = Field(default=None, ge=0.0, le=100.0)
    logbook_verified: bool = True


class SubmissionOverrideRequest(BaseModel):
    faculty_verdict: Literal["COMPETENT", "NEEDS_REMEDIATION", "NOT_COMPETENT"]
    faculty_score: float = Field(ge=0.0, le=100.0)
    faculty_notes: str = Field(min_length=3, max_length=4000)


class StudentPerformanceRow(BaseModel):
    id: int
    email: str
    full_name: str
    roll_number: str | None = None
    phase: str | None = None
    submissions_count: int
    avg_ml_score: float | None = None
    latest_verdict: str | None = None
    eligibility_status: str
    aetcom_gate_passed: bool
    next_readiness_score: float
    risk_level: Literal["LOW", "MODERATE", "HIGH"]
    alerts: list[str]


class StudentAdminDetail(BaseModel):
    profile: UserProfile
    submissions: list[SubmissionDetail]
    academic: StudentAcademicResponse


class MLStatusResponse(BaseModel):
    trained: bool
    model_version: str
    trained_at: str
    samples: int
    mae: float
    accuracy: float
    f1_macro: float
    branches_covered: list[str]


class AdminDashboardResponse(BaseModel):
    kpis: dict[str, Any]
    branch_breakdown: list[dict[str, Any]]
    top_performers: list[StudentPerformanceRow]
    at_risk_alerts: list[StudentPerformanceRow]
    ml_status: MLStatusResponse


class AuditLogEntry(BaseModel):
    id: int
    actor_id: int | None = None
    actor_email: str | None = None
    action: str
    target_type: str
    target_id: str
    details: dict[str, Any]
    ip_address: str | None = None
    created_at: datetime
