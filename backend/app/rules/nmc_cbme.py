"""NMC CBME (2024-2026) and NExT Step 1/2 examination & attendance eligibility engine."""

from typing import Any

ATTENDANCE_REQUIREMENTS: dict[str, dict[str, Any]] = {
    "THEORY": {"required": 75.0, "aetcom_gate": False, "requires_logbook": False},
    "PRACTICAL": {"required": 80.0, "aetcom_gate": False, "requires_logbook": False},
    "CLINICAL": {"required": 80.0, "aetcom_gate": False, "requires_logbook": False},
    "FOUNDATION": {"required": 75.0, "aetcom_gate": False, "requires_logbook": False},
    "AETCOM": {"required": 75.0, "aetcom_gate": True, "requires_logbook": False},
    "FAP": {"required": 80.0, "aetcom_gate": False, "requires_logbook": False},
    "ELECTIVES": {"required": 75.0, "aetcom_gate": False, "requires_logbook": True},
}


def _read_attr(item: Any, field: str, default: Any = None) -> Any:
    """Read field uniformly from either a dict or an ORM model instance."""
    if isinstance(item, dict):
        return item.get(field, default)
    return getattr(item, field, default)


def evaluate_exam_pass(
    theory_marks: float,
    theory_max: float,
    practical_marks: float,
    practical_max: float,
    exam_type: str = "UNIVERSITY",
) -> dict[str, Any]:
    """Evaluate NMC CBME (50% combined, 40% separate theory & practical) or NExT Step 1 (>=50%)."""
    exam_type_norm = exam_type.strip().upper()
    if theory_max <= 0:
        raise ValueError("theory_max must be positive")
    if theory_marks < 0 or theory_marks > theory_max:
        raise ValueError("theory_marks must be between 0 and theory_max")
    if practical_max < 0:
        raise ValueError("practical_max cannot be negative")
    if practical_max > 0 and (practical_marks < 0 or practical_marks > practical_max):
        raise ValueError("practical_marks must be between 0 and practical_max")

    theory_percent = round((theory_marks / theory_max) * 100.0, 2)
    if practical_max > 0:
        practical_percent = round((practical_marks / practical_max) * 100.0, 2)
        combined_percent = round(
            ((theory_marks + practical_marks) / (theory_max + practical_max)) * 100.0, 2
        )
    else:
        practical_percent = theory_percent
        combined_percent = theory_percent

    reasons: list[str] = []
    if exam_type_norm == "NEXT_STEP1":
        passed = combined_percent >= 50.0 and theory_percent >= 50.0
        if not passed:
            reasons.append(f"NExT Step 1 paper score {combined_percent:.1f}% is below 50.0% minimum")
    else:
        if combined_percent < 50.0:
            reasons.append(f"Combined score {combined_percent:.1f}% is below 50.0% NMC aggregate")
        if theory_percent < 40.0:
            reasons.append(f"Theory score {theory_percent:.1f}% is below 40.0% minimum")
        if practical_max > 0 and practical_percent < 40.0:
            reasons.append(f"Practical/Clinical score {practical_percent:.1f}% is below 40.0% minimum")
        passed = len(reasons) == 0

    return {
        "exam_type": exam_type_norm,
        "theory_percent": theory_percent,
        "practical_percent": practical_percent,
        "combined_percent": combined_percent,
        "passed": passed,
        "status": "PASS" if passed else "FAIL",
        "failure_reasons": reasons,
    }


def evaluate_attendance_gate(
    component: str,
    attended_percent: float,
    logbook_verified: bool = True,
) -> dict[str, Any]:
    """Evaluate NMC CBME attendance gate for a component (Theory/Practical/AETCOM/FAP/Electives)."""
    component_norm = component.strip().upper()
    if component_norm not in ATTENDANCE_REQUIREMENTS:
        raise ValueError(f"Unsupported attendance component: {component}")
    if attended_percent < 0.0 or attended_percent > 100.0:
        raise ValueError("attended_percent must be between 0 and 100")

    rule = ATTENDANCE_REQUIREMENTS[component_norm]
    required_percent: float = rule["required"]
    is_aetcom_gate: bool = rule["aetcom_gate"]
    requires_logbook: bool = rule["requires_logbook"]

    pct = round(float(attended_percent), 2)
    if pct < 60.0:
        status = "DETAINED"
        reason = (
            f"{component_norm} attendance {pct:.1f}% is below 60% detention floor "
            f"(required {required_percent:.0f}%)"
        )
    elif pct < required_percent:
        status = "REMEDIAL_REQUIRED"
        reason = (
            f"{component_norm} attendance {pct:.1f}% is below required {required_percent:.0f}%; "
            "remedial sessions required"
        )
    elif requires_logbook and not logbook_verified:
        status = "REMEDIAL_REQUIRED"
        reason = f"{component_norm} logbook verification is incomplete"
    else:
        status = "ELIGIBLE"
        reason = f"{component_norm} meets {required_percent:.0f}% NMC requirement"

    blocks_all_exams = bool(is_aetcom_gate and status != "ELIGIBLE")
    parent_notice_required = bool(status == "DETAINED")

    return {
        "component": component_norm,
        "attended_percent": pct,
        "required_percent": required_percent,
        "logbook_verified": bool(logbook_verified),
        "status": status,
        "blocks_all_exams": blocks_all_exams,
        "parent_notice_required": parent_notice_required,
        "reason": reason,
    }


def summarize_student_eligibility(
    attendance_records: list[Any],
    exam_marks: list[Any],
) -> dict[str, Any]:
    """Compute overall NMC eligibility, AETCOM gate, detention alerts, and NExT readiness."""
    blocked_reasons: list[str] = []
    detention_alerts: list[str] = []
    remedial_items: list[str] = []
    failed_exams: list[str] = []

    aetcom_gate_passed = True
    any_detained = False
    any_remedial = False
    attendance_percents: list[float] = []

    for rec in attendance_records:
        component = str(_read_attr(rec, "component", "THEORY"))
        attended_percent = float(_read_attr(rec, "attended_percent", 0.0))
        logbook_verified = bool(_read_attr(rec, "logbook_verified", True))
        gate = evaluate_attendance_gate(component, attended_percent, logbook_verified)
        attendance_percents.append(gate["attended_percent"])

        if gate["blocks_all_exams"]:
            aetcom_gate_passed = False
            blocked_reasons.append(f"AETCOM gatekeeper failed ({gate['attended_percent']:.1f}% < 75%): blocks ALL University exams")

        if gate["status"] == "DETAINED":
            any_detained = True
            detention_alerts.append(gate["reason"])
            blocked_reasons.append(gate["reason"])
        elif gate["status"] == "REMEDIAL_REQUIRED":
            any_remedial = True
            remedial_items.append(gate["reason"])
            if not gate["blocks_all_exams"]:
                blocked_reasons.append(gate["reason"])

    exam_combined_scores: list[float] = []
    for mark in exam_marks:
        subject_name = str(_read_attr(mark, "subject_name", _read_attr(mark, "branch_code", "Subject")))
        exam_type = str(_read_attr(mark, "exam_type", "UNIVERSITY"))
        theory_marks = float(_read_attr(mark, "theory_marks", 0.0))
        theory_max = float(_read_attr(mark, "theory_max", 100.0))
        practical_marks = float(_read_attr(mark, "practical_marks", 0.0))
        practical_max = float(_read_attr(mark, "practical_max", 100.0))

        ev = evaluate_exam_pass(theory_marks, theory_max, practical_marks, practical_max, exam_type)
        exam_combined_scores.append(ev["combined_percent"])
        if not ev["passed"]:
            detail = "; ".join(ev["failure_reasons"])
            failed_exams.append(f"{subject_name} ({exam_type}): {detail}")

    if any_detained:
        overall_status = "DETAINED"
    elif not aetcom_gate_passed:
        overall_status = "BLOCKED_BY_AETCOM"
    elif any_remedial or failed_exams:
        overall_status = "REMEDIAL_REQUIRED"
    else:
        overall_status = "ELIGIBLE"

    overall_eligible = (
        not any_detained
        and aetcom_gate_passed
        and not any_remedial
        and len(failed_exams) == 0
    )

    avg_exam = sum(exam_combined_scores) / len(exam_combined_scores) if exam_combined_scores else 55.0
    avg_att = sum(attendance_percents) / len(attendance_percents) if attendance_percents else 80.0
    compliance_score = 100.0
    if any_detained:
        compliance_score -= 55.0
    if not aetcom_gate_passed:
        compliance_score -= 35.0
    if failed_exams:
        compliance_score -= min(30.0, 10.0 * len(failed_exams))
    compliance_score = max(0.0, compliance_score)

    raw_readiness = 0.65 * avg_exam + 0.25 * avg_att + 0.10 * compliance_score
    if any_detained or not aetcom_gate_passed:
        raw_readiness = min(raw_readiness, 54.0)
    next_readiness_score = round(max(0.0, min(100.0, raw_readiness)), 1)

    if next_readiness_score >= 70.0 and overall_eligible:
        next_readiness_band = "READY"
    elif next_readiness_score >= 52.0:
        next_readiness_band = "BORDERLINE"
    else:
        next_readiness_band = "NEEDS_INTERVENTION"

    return {
        "overall_eligible": overall_eligible,
        "overall_status": overall_status,
        "aetcom_gate_passed": aetcom_gate_passed,
        "blocked_reasons": blocked_reasons,
        "detention_alerts": detention_alerts,
        "remedial_items": remedial_items,
        "failed_exams": failed_exams,
        "next_readiness_score": next_readiness_score,
        "next_readiness_band": next_readiness_band,
    }
