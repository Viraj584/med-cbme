use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

/// NMC CBME (2024-2026) and NExT Step 1/2 examination types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ExamType {
    Internal,
    University,
    NextStep1,
    NextMock,
}

impl ExamType {
    pub fn from_str_norm(raw: &str) -> AppResult<Self> {
        match raw.trim().to_ascii_uppercase().as_str() {
            "INTERNAL" => Ok(Self::Internal),
            "UNIVERSITY" => Ok(Self::University),
            "NEXT_STEP1" => Ok(Self::NextStep1),
            "NEXT_MOCK" => Ok(Self::NextMock),
            other => Err(AppError::BadRequest(format!(
                "Unsupported exam_type: {other}"
            ))),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Internal => "INTERNAL",
            Self::University => "UNIVERSITY",
            Self::NextStep1 => "NEXT_STEP1",
            Self::NextMock => "NEXT_MOCK",
        }
    }
}

/// NMC CBME attendance component categories.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AttendanceComponent {
    Theory,
    Practical,
    Clinical,
    Foundation,
    Aetcom,
    Fap,
    Electives,
}

impl AttendanceComponent {
    pub fn from_str_norm(raw: &str) -> AppResult<Self> {
        match raw.trim().to_ascii_uppercase().as_str() {
            "THEORY" => Ok(Self::Theory),
            "PRACTICAL" => Ok(Self::Practical),
            "CLINICAL" => Ok(Self::Clinical),
            "FOUNDATION" => Ok(Self::Foundation),
            "AETCOM" => Ok(Self::Aetcom),
            "FAP" => Ok(Self::Fap),
            "ELECTIVES" => Ok(Self::Electives),
            other => Err(AppError::BadRequest(format!(
                "Unsupported attendance component: {other}"
            ))),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Theory => "THEORY",
            Self::Practical => "PRACTICAL",
            Self::Clinical => "CLINICAL",
            Self::Foundation => "FOUNDATION",
            Self::Aetcom => "AETCOM",
            Self::Fap => "FAP",
            Self::Electives => "ELECTIVES",
        }
    }

    /// Required minimum attendance percentage per NMC CBME 2024-2026 rules.
    pub fn required_percent(self) -> f64 {
        match self {
            Self::Theory | Self::Foundation | Self::Aetcom | Self::Electives => 75.0,
            Self::Practical | Self::Clinical | Self::Fap => 80.0,
        }
    }

    /// AETCOM is a strict gatekeeper that blocks all phase exams when unsatisfied.
    pub fn is_aetcom_gate(self) -> bool {
        matches!(self, Self::Aetcom)
    }

    /// Electives require a verified competency logbook in addition to >= 75% attendance.
    pub fn requires_logbook(self) -> bool {
        matches!(self, Self::Electives)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AttendanceStatus {
    Eligible,
    RemedialRequired,
    Detained,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExamEvaluationResult {
    pub exam_type: ExamType,
    pub theory_percent: f64,
    pub practical_percent: f64,
    pub combined_percent: f64,
    pub passed: bool,
    pub status: String,
    pub failure_reasons: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AttendanceGateResult {
    pub component: AttendanceComponent,
    pub attended_percent: f64,
    pub required_percent: f64,
    pub logbook_verified: bool,
    pub status: AttendanceStatus,
    pub blocks_all_exams: bool,
    pub parent_notice_required: bool,
    pub reason: String,
}

fn round2(val: f64) -> f64 {
    (val * 100.0).round() / 100.0
}

/// Evaluate NMC CBME exam passing criteria:
/// - Internal/University/NExT Mock: >= 50.0% combined AND >= 40.0% theory AND >= 40.0% practical.
/// - NExT Step 1: >= 50.0% independently per paper.
pub fn evaluate_exam_pass(
    theory_marks: f64,
    theory_max: f64,
    practical_marks: f64,
    practical_max: f64,
    exam_type: ExamType,
) -> AppResult<ExamEvaluationResult> {
    if !theory_max.is_finite() || theory_max <= 0.0 {
        return Err(AppError::Validation(
            "theory_max must be positive".to_string(),
        ));
    }
    if !theory_marks.is_finite() || theory_marks < 0.0 || theory_marks > theory_max {
        return Err(AppError::Validation(
            "theory_marks must be between 0 and theory_max".to_string(),
        ));
    }
    if !practical_max.is_finite() || practical_max < 0.0 {
        return Err(AppError::Validation(
            "practical_max cannot be negative".to_string(),
        ));
    }
    if practical_max > 0.0
        && (!practical_marks.is_finite()
            || practical_marks < 0.0
            || practical_marks > practical_max)
    {
        return Err(AppError::Validation(
            "practical_marks must be between 0 and practical_max".to_string(),
        ));
    }

    let theory_percent = round2((theory_marks / theory_max) * 100.0);
    let (practical_percent, combined_percent) = if practical_max > 0.0 {
        (
            round2((practical_marks / practical_max) * 100.0),
            round2(((theory_marks + practical_marks) / (theory_max + practical_max)) * 100.0),
        )
    } else {
        (theory_percent, theory_percent)
    };

    let mut reasons = Vec::new();
    let passed = if exam_type == ExamType::NextStep1 {
        let ok = combined_percent >= 50.0 && theory_percent >= 50.0;
        if !ok {
            reasons.push(format!(
                "NExT Step 1 paper score {combined_percent:.1}% is below 50.0% minimum"
            ));
        }
        ok
    } else {
        if combined_percent < 50.0 {
            reasons.push(format!(
                "Combined score {combined_percent:.1}% is below 50.0% NMC aggregate"
            ));
        }
        if theory_percent < 40.0 {
            reasons.push(format!(
                "Theory score {theory_percent:.1}% is below 40.0% minimum"
            ));
        }
        if practical_max > 0.0 && practical_percent < 40.0 {
            reasons.push(format!(
                "Practical/Clinical score {practical_percent:.1}% is below 40.0% minimum"
            ));
        }
        reasons.is_empty()
    };

    Ok(ExamEvaluationResult {
        exam_type,
        theory_percent,
        practical_percent,
        combined_percent,
        passed,
        status: if passed {
            "PASS".to_string()
        } else {
            "FAIL".to_string()
        },
        failure_reasons: reasons,
    })
}

/// Evaluate NMC CBME attendance gate for a component:
/// - `< 60%` -> `DETAINED` (`parent_notice_required = true`)
/// - `60%..required` -> `REMEDIAL_REQUIRED`
/// - `AETCOM` < 75% -> `blocks_all_exams = true`
/// - `ELECTIVES` requires `logbook_verified == true`
pub fn evaluate_attendance_gate(
    component: AttendanceComponent,
    attended_percent: f64,
    logbook_verified: bool,
) -> AppResult<AttendanceGateResult> {
    if !attended_percent.is_finite() || !(0.0..=100.0).contains(&attended_percent) {
        return Err(AppError::Validation(
            "attended_percent must be between 0 and 100".to_string(),
        ));
    }

    let pct = round2(attended_percent);
    let required = component.required_percent();
    let (status, reason) = if pct < 60.0 {
        (
            AttendanceStatus::Detained,
            format!(
                "{} attendance {pct:.1}% is below 60% detention floor (required {required:.0}%)",
                component.as_str()
            ),
        )
    } else if pct < required {
        (
            AttendanceStatus::RemedialRequired,
            format!(
                "{} attendance {pct:.1}% is below required {required:.0}%; remedial sessions required",
                component.as_str()
            ),
        )
    } else if component.requires_logbook() && !logbook_verified {
        (
            AttendanceStatus::RemedialRequired,
            format!(
                "{} logbook verification is incomplete",
                component.as_str()
            ),
        )
    } else {
        (
            AttendanceStatus::Eligible,
            format!(
                "{} meets {required:.0}% NMC requirement",
                component.as_str()
            ),
        )
    };

    let blocks_all_exams = component.is_aetcom_gate() && status != AttendanceStatus::Eligible;
    let parent_notice_required = status == AttendanceStatus::Detained;

    Ok(AttendanceGateResult {
        component,
        attended_percent: pct,
        required_percent: required,
        logbook_verified,
        status,
        blocks_all_exams,
        parent_notice_required,
        reason,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exam_pass_enforces_50_combined_and_40_separate_rule() {
        let pass = evaluate_exam_pass(40.0, 100.0, 60.0, 100.0, ExamType::University).unwrap();
        assert!(pass.passed);
        assert_eq!(pass.status, "PASS");
        assert_eq!(pass.combined_percent, 50.0);

        // Fails combined 50% even though both theory (49%) and practical (50%) >= 40%
        let fail_combined =
            evaluate_exam_pass(49.0, 100.0, 50.0, 100.0, ExamType::University).unwrap();
        assert!(!fail_combined.passed);
        assert_eq!(fail_combined.status, "FAIL");
        assert!(fail_combined.failure_reasons[0].contains("50.0%"));

        // Fails theory 40% floor even though combined is 67%
        let fail_theory =
            evaluate_exam_pass(39.0, 100.0, 95.0, 100.0, ExamType::Internal).unwrap();
        assert!(!fail_theory.passed);
        assert!(fail_theory
            .failure_reasons
            .iter()
            .any(|r| r.contains("Theory score")));

        // Fails practical 40% floor even though combined is 67%
        let fail_practical =
            evaluate_exam_pass(95.0, 100.0, 39.0, 100.0, ExamType::University).unwrap();
        assert!(!fail_practical.passed);
        assert!(fail_practical
            .failure_reasons
            .iter()
            .any(|r| r.contains("Practical/Clinical score")));
    }

    #[test]
    fn next_step1_requires_50_percent_independently() {
        let fail = evaluate_exam_pass(49.5, 100.0, 0.0, 0.0, ExamType::NextStep1).unwrap();
        assert!(!fail.passed);

        let pass = evaluate_exam_pass(50.0, 100.0, 0.0, 0.0, ExamType::NextStep1).unwrap();
        assert!(pass.passed);
    }

    #[test]
    fn attendance_gates_enforce_75_80_aetcom_and_detention_floor() {
        let theory_ok = evaluate_attendance_gate(AttendanceComponent::Theory, 75.0, true).unwrap();
        assert_eq!(theory_ok.status, AttendanceStatus::Eligible);
        assert!(!theory_ok.blocks_all_exams);

        let fap_remedial =
            evaluate_attendance_gate(AttendanceComponent::Fap, 78.0, true).unwrap();
        assert_eq!(fap_remedial.status, AttendanceStatus::RemedialRequired);
        assert!(!fap_remedial.parent_notice_required);

        let practical_detained =
            evaluate_attendance_gate(AttendanceComponent::Practical, 59.5, true).unwrap();
        assert_eq!(practical_detained.status, AttendanceStatus::Detained);
        assert!(practical_detained.parent_notice_required);

        // AETCOM gatekeeper blocks all phase exams when < 75%
        let aetcom_blocked =
            evaluate_attendance_gate(AttendanceComponent::Aetcom, 74.0, true).unwrap();
        assert_eq!(aetcom_blocked.status, AttendanceStatus::RemedialRequired);
        assert!(aetcom_blocked.blocks_all_exams);

        // Electives require logbook verification
        let electives_no_logbook =
            evaluate_attendance_gate(AttendanceComponent::Electives, 90.0, false).unwrap();
        assert_eq!(
            electives_no_logbook.status,
            AttendanceStatus::RemedialRequired
        );
    }
}
