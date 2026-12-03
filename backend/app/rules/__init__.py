"""NMC CBME 2024-2026 & NExT academic eligibility rules package."""

from app.rules.nmc_cbme import (
    ATTENDANCE_REQUIREMENTS,
    evaluate_attendance_gate,
    evaluate_exam_pass,
    summarize_student_eligibility,
)

__all__ = [
    "ATTENDANCE_REQUIREMENTS",
    "evaluate_exam_pass",
    "evaluate_attendance_gate",
    "summarize_student_eligibility",
]
