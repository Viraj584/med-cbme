"""SQLAlchemy 2.0 ORM models for MedCBME."""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class User(Base):
    """Student or Faculty Admin user account."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="STUDENT")
    roll_number: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    phase: Mapped[str | None] = mapped_column(String(64), nullable=True)
    primary_branch_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    sessions: Mapped[list["UserSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    submissions: Mapped[list["DiagnosisSubmission"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    exam_marks: Mapped[list["ExamMark"]] = relationship(
        back_populates="student",
        foreign_keys="ExamMark.student_id",
        cascade="all, delete-orphan",
    )
    attendance_records: Mapped[list["AttendanceRecord"]] = relationship(
        back_populates="student",
        foreign_keys="AttendanceRecord.student_id",
        cascade="all, delete-orphan",
    )


class UserSession(Base):
    """DB-backed session token store (stores SHA-256 hash of cookie token)."""

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    user: Mapped["User"] = relationship(back_populates="sessions")


class Branch(Base):
    """NMC CBME clinical specialty branch and judging criteria."""

    __tablename__ = "branches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    department: Mapped[str] = mapped_column(String(128), nullable=False)
    judging_criteria_summary: Mapped[str] = mapped_column(Text, nullable=False)
    rubric_weights_json: Mapped[dict[str, float]] = mapped_column(JSON, nullable=False)
    next_paper: Mapped[str] = mapped_column(String(64), nullable=False)

    cases: Mapped[list["ClinicalCase"]] = relationship(back_populates="branch")


class ClinicalCase(Base):
    """Branch-specific patient vignette + confidential ML evaluation rubric."""

    __tablename__ = "clinical_cases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    case_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    branch_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("branches.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    phase: Mapped[str] = mapped_column(String(64), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(32), nullable=False, default="INTERMEDIATE")
    patient_age: Mapped[int] = mapped_column(Integer, nullable=False)
    patient_sex: Mapped[str] = mapped_column(String(16), nullable=False)
    chief_complaint: Mapped[str] = mapped_column(String(255), nullable=False)
    patient_vignette: Mapped[str] = mapped_column(Text, nullable=False)
    vitals_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    criteria_summary_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)
    rubric_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    branch: Mapped["Branch"] = relationship(back_populates="cases")
    submissions: Mapped[list["DiagnosisSubmission"]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )


class DiagnosisSubmission(Base):
    """AES-256-GCM encrypted student clinical diagnosis submission."""

    __tablename__ = "diagnosis_submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    case_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("clinical_cases.id", ondelete="CASCADE"), index=True, nullable=False
    )
    encrypted_payload: Mapped[str] = mapped_column(Text, nullable=False)
    encryption_alg: Mapped[str] = mapped_column(String(32), nullable=False, default="AES-256-GCM")
    payload_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="EVALUATED")
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    student: Mapped["User"] = relationship(back_populates="submissions")
    case: Mapped["ClinicalCase"] = relationship(back_populates="submissions")
    evaluation: Mapped["EvaluationResult | None"] = relationship(
        back_populates="submission", uselist=False, cascade="all, delete-orphan"
    )


class EvaluationResult(Base):
    """ML evaluation output and optional encrypted faculty review override."""

    __tablename__ = "evaluation_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submission_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("diagnosis_submissions.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    ml_score: Mapped[float] = mapped_column(Float, nullable=False)
    verdict: Mapped[str] = mapped_column(String(32), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    rubric_breakdown_json: Mapped[dict[str, float]] = mapped_column(JSON, nullable=False)
    missed_red_flags_json: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    cognitive_scores_json: Mapped[dict[str, float]] = mapped_column(JSON, nullable=False)
    feedback_json: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)

    faculty_verdict: Mapped[str | None] = mapped_column(String(32), nullable=True)
    faculty_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    faculty_notes_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    submission: Mapped["DiagnosisSubmission"] = relationship(back_populates="evaluation")
    reviewed_by: Mapped["User | None"] = relationship(foreign_keys=[reviewed_by_id])


class ExamMark(Base):
    """Internal, University, and NExT examination marks per student and branch."""

    __tablename__ = "exam_marks"
    __table_args__ = (
        UniqueConstraint("student_id", "branch_code", "exam_type", name="uq_exam_mark_student_branch_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    branch_code: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    subject_name: Mapped[str] = mapped_column(String(128), nullable=False)
    exam_type: Mapped[str] = mapped_column(String(32), nullable=False)
    theory_marks: Mapped[float] = mapped_column(Float, nullable=False)
    theory_max: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    practical_marks: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    practical_max: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    updated_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    student: Mapped["User"] = relationship(back_populates="exam_marks", foreign_keys=[student_id])


class AttendanceRecord(Base):
    """NMC CBME component attendance and logbook verification records."""

    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("student_id", "component", "branch_code", name="uq_attendance_student_comp_branch"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    component: Mapped[str] = mapped_column(String(32), nullable=False)
    branch_code: Mapped[str] = mapped_column(String(32), nullable=False, default="ALL")
    attended_sessions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_sessions: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    attended_percent: Mapped[float] = mapped_column(Float, nullable=False)
    logbook_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    student: Mapped["User"] = relationship(
        back_populates="attendance_records", foreign_keys=[student_id]
    )


class AuditLog(Base):
    """Append-only security and academic audit trail."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    actor_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    action: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    target_type: Mapped[str] = mapped_column(String(64), nullable=False)
    target_id: Mapped[str] = mapped_column(String(64), nullable=False)
    details_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
