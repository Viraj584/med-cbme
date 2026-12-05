use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;
use validator::{Validate, ValidationError};

use crate::{
    cache::RedisCache,
    config::AppConfig,
    crypto::FacultySigner,
    nmc_rules::{AttendanceGateResult, ExamEvaluationResult},
};

/// Shared application state injected into Axum handlers.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub cache: RedisCache,
    pub config: Arc<AppConfig>,
    pub signer: Arc<FacultySigner>,
    pub http: reqwest::Client,
}

/// Validate NMC roll numbers (e.g., `NMC-2024-0142` or `MBBS/2023/089`):
/// 4..=32 ASCII alphanumeric characters plus `-` or `/`.
pub fn validate_nmc_roll_number(value: &str) -> Result<(), ValidationError> {
    let trimmed = value.trim();
    if trimmed.len() < 4 || trimmed.len() > 32 {
        return Err(ValidationError::new("invalid_nmc_roll_length"));
    }
    let valid_chars = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '/');
    if !valid_chars {
        return Err(ValidationError::new("invalid_nmc_roll_chars"));
    }
    Ok(())
}

/// Validated student academic record input (NMC roll ID + attendance 0..=100).
#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct StudentComplianceInput {
    #[validate(custom(function = "validate_nmc_roll_number"))]
    pub roll_number: String,
    #[validate(range(min = 0.0, max = 100.0, message = "Attendance percentage must be between 0 and 100"))]
    pub attendance_percent: f64,
    #[validate(email(message = "Invalid institutional email address"))]
    pub email: String,
}

#[derive(Debug, Deserialize, Validate)]
pub struct LoginRequest {
    #[validate(email(message = "Invalid email address"))]
    pub email: String,
    #[validate(length(min = 1, max = 128, message = "Password is required"))]
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSummary {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub role: String,
    pub roll_number: Option<String>,
    pub phase: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub access_token: String,
    pub token_type: &'static str,
    pub expires_in: i64,
    pub user: UserSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct SubmissionCreateRequest {
    pub case_id: Uuid,
    #[validate(length(min = 2, max = 500, message = "Primary diagnosis must be 2..=500 chars"))]
    pub primary_diagnosis: String,
    #[serde(default)]
    pub differentials: Vec<String>,
    #[validate(length(min = 5, max = 4000, message = "History findings must be 5..=4000 chars"))]
    pub history_findings: String,
    #[validate(length(min = 5, max = 4000, message = "Exam findings must be 5..=4000 chars"))]
    pub exam_findings: String,
    #[serde(default)]
    pub investigations: Vec<String>,
    #[validate(length(min = 5, max = 4000, message = "Management plan must be 5..=4000 chars"))]
    pub management_plan: String,
    #[serde(default)]
    pub red_flags_identified: Vec<String>,
    #[serde(default)]
    pub aetcom_notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MlEvaluationPayload {
    pub ml_score: f64,
    pub verdict: String,
    pub confidence: f64,
    pub rubric_breakdown: Value,
    pub missed_red_flags: Value,
    pub cognitive_scores: Value,
    pub feedback: Value,
    pub latency_ms: f64,
    pub model_version: String,
}

#[derive(Debug, Serialize)]
pub struct SubmissionCreatedResponse {
    pub id: Uuid,
    pub student_id: Uuid,
    pub case_id: Uuid,
    pub branch_code: String,
    pub encryption_alg: String,
    pub payload_sha256: String,
    pub status: String,
    pub submitted_at: DateTime<Utc>,
    pub evaluation: MlEvaluationPayload,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttendanceRingItem {
    pub branch_code: String,
    pub attended_sessions: i32,
    pub total_sessions: i32,
    pub gate: AttendanceGateResult,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamMarkSummary {
    pub branch_code: String,
    pub subject_name: String,
    pub theory_marks: f64,
    pub theory_max: f64,
    pub practical_marks: f64,
    pub practical_max: f64,
    pub evaluation: ExamEvaluationResult,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecentSubmissionItem {
    pub id: Uuid,
    pub case_id: Uuid,
    pub status: String,
    pub payload_sha256: String,
    pub submitted_at: DateTime<Utc>,
    pub ml_score: Option<f64>,
    pub verdict: Option<String>,
    pub faculty_verdict: Option<String>,
    pub faculty_score: Option<f64>,
    pub faculty_ed25519_sig: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudentDashboardResponse {
    pub student: UserSummary,
    pub overall_eligible: bool,
    pub aetcom_gate_passed: bool,
    pub detention_alerts: Vec<String>,
    pub next_readiness_percent: f64,
    pub attendance_rings: Vec<AttendanceRingItem>,
    pub exam_marks: Vec<ExamMarkSummary>,
    pub recent_submissions: Vec<RecentSubmissionItem>,
    pub ed25519_public_key: String,
    pub cached_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct FacultySignoffRequest {
    #[validate(length(min = 2, max = 32, message = "Verdict must be 2..=32 chars"))]
    pub verdict: String,
    #[validate(range(min = 0.0, max = 100.0, message = "Faculty score must be between 0 and 100"))]
    pub score: f64,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct FacultySignoffResponse {
    pub submission_id: Uuid,
    pub payload_sha256: String,
    pub verdict: String,
    pub score: f64,
    pub reviewed_by_id: Uuid,
    pub reviewed_at: String,
    pub canonical_payload: String,
    pub ed25519_signature: String,
    pub ed25519_public_key: String,
}

#[derive(Debug, Deserialize, Validate)]
pub struct SignoffVerifyRequest {
    pub submission_id: Uuid,
    #[validate(length(min = 16, max = 128))]
    pub payload_sha256: String,
    #[validate(length(min = 2, max = 32))]
    pub verdict: String,
    #[validate(range(min = 0.0, max = 100.0))]
    pub score: f64,
    #[validate(length(min = 10, max = 64))]
    pub reviewed_at: String,
    #[validate(length(min = 128, max = 128, message = "Ed25519 hex signature must be 128 hex chars"))]
    pub signature_hex: String,
    #[serde(default)]
    pub public_key_hex: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SignoffVerifyResponse {
    pub valid: bool,
    pub canonical_payload: String,
    pub public_key_hex: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_nmc_roll_number_and_attendance_bounds() {
        let valid = StudentComplianceInput {
            roll_number: "NMC-2024-0142".to_string(),
            attendance_percent: 82.5,
            email: "aarav.sharma@medcbme.edu".to_string(),
        };
        assert!(valid.validate().is_ok());

        let slash_roll = StudentComplianceInput {
            roll_number: "MBBS/2023/007".to_string(),
            attendance_percent: 0.0,
            email: "student@medcbme.edu".to_string(),
        };
        assert!(slash_roll.validate().is_ok());

        let exact_100 = StudentComplianceInput {
            roll_number: "NMC2026".to_string(),
            attendance_percent: 100.0,
            email: "student@medcbme.edu".to_string(),
        };
        assert!(exact_100.validate().is_ok());

        // Too short roll number
        let short_roll = StudentComplianceInput {
            roll_number: "A1".to_string(),
            attendance_percent: 75.0,
            email: "student@medcbme.edu".to_string(),
        };
        assert!(short_roll.validate().is_err());

        // Invalid characters in roll number
        let bad_chars_roll = StudentComplianceInput {
            roll_number: "NMC 2024!".to_string(),
            attendance_percent: 75.0,
            email: "student@medcbme.edu".to_string(),
        };
        assert!(bad_chars_roll.validate().is_err());

        // Attendance < 0 or > 100 rejected
        let negative_att = StudentComplianceInput {
            roll_number: "NMC-2024-001".to_string(),
            attendance_percent: -0.5,
            email: "student@medcbme.edu".to_string(),
        };
        assert!(negative_att.validate().is_err());

        let over_100_att = StudentComplianceInput {
            roll_number: "NMC-2024-001".to_string(),
            attendance_percent: 100.1,
            email: "student@medcbme.edu".to_string(),
        };
        assert!(over_100_att.validate().is_err());
    }

    #[test]
    fn validates_submission_payload_lengths() {
        let valid = SubmissionCreateRequest {
            case_id: Uuid::new_v4(),
            primary_diagnosis: "Acute Epidural Haematoma".to_string(),
            differentials: vec!["Subdural Haematoma".to_string()],
            history_findings: "Transient loss of consciousness followed by lucid interval".to_string(),
            exam_findings: "GCS 11/15, ipsilateral dilated pupil, bradycardia".to_string(),
            investigations: vec!["Urgent NCCT Head".to_string()],
            management_plan: "Airway protection, mannitol, urgent neurosurgical craniotomy".to_string(),
            red_flags_identified: vec!["Anisocoria".to_string()],
            aetcom_notes: "Counseled family on urgent decompression".to_string(),
        };
        assert!(valid.validate().is_ok());

        let too_short = SubmissionCreateRequest {
            primary_diagnosis: "X".to_string(),
            ..valid
        };
        assert!(too_short.validate().is_err());
    }
}
