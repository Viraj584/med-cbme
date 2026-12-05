use std::time::{Duration, Instant};

use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use chrono::{SecondsFormat, Utc};
use secrecy::ExposeSecret;
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;
use validator::Validate;

use crate::{
    cache::RedisCache,
    crypto::{encrypt_payload, sha256_hex, submission_aad, FacultySigner},
    error::{AppError, AppResult},
    models::{
        AppState, AttendanceRingItem, ExamMarkSummary, FacultySignoffRequest,
        FacultySignoffResponse, MlEvaluationPayload, RecentSubmissionItem, SignoffVerifyRequest,
        SignoffVerifyResponse, StudentDashboardResponse, SubmissionCreateRequest,
        SubmissionCreatedResponse, UserSummary,
    },
    nmc_rules::{
        evaluate_attendance_gate, evaluate_exam_pass, AttendanceComponent, AttendanceStatus,
        ExamType,
    },
    routes::{client_identifier, AuthUser},
};

const FACULTY_ROLES: &[&str] = &["FACULTY", "HOD", "DEAN_ADMIN", "FACULTY_ADMIN"];

/// `GET /api/v1/rust/students/{id}/dashboard`
/// Redis cache-aside (`medcbme:student:dashboard:{id}`, TTL 120s) + ETag / `If-None-Match`
/// support for Android Retrofit conditional requests.
pub async fn get_student_dashboard(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(student_id): Path<Uuid>,
    headers: HeaderMap,
) -> AppResult<Response> {
    if auth.role.eq_ignore_ascii_case("STUDENT") && auth.user_id != student_id {
        return Err(AppError::Forbidden(
            "Students may only access their own dashboard".to_string(),
        ));
    }

    let rl_key = RedisCache::rate_limit_key(&auth.user_id.to_string(), "student_dashboard");
    let rl = state.cache.check_rate_limit(&rl_key, 120, 60).await;
    if !rl.allowed {
        return Err(AppError::TooManyRequests(
            "Dashboard rate limit exceeded".to_string(),
        ));
    }

    let (dashboard, cache_hit) = if let Some(cached) = state
        .cache
        .get_student_dashboard::<StudentDashboardResponse>(student_id)
        .await
    {
        (cached, true)
    } else {
        let built = build_student_dashboard(&state, student_id).await?;
        state.cache.set_student_dashboard(student_id, &built).await;
        (built, false)
    };

    let body_bytes = serde_json::to_vec(&dashboard)
        .map_err(|e| AppError::Internal(format!("Dashboard serialization failed: {e}")))?;
    let digest = sha256_hex(&body_bytes);
    let etag = format!("\"{}\"", &digest[..24]);
    let cache_header = if cache_hit { "HIT" } else { "MISS" };

    if let Some(if_none_match) = headers
        .get(header::IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok())
    {
        let matched = if_none_match
            .split(',')
            .any(|tag| tag.trim() == etag || tag.trim() == "*");
        if matched {
            let mut resp = StatusCode::NOT_MODIFIED.into_response();
            attach_dashboard_headers(resp.headers_mut(), &etag, cache_header);
            return Ok(resp);
        }
    }

    let mut resp = (StatusCode::OK, body_bytes).into_response();
    let h = resp.headers_mut();
    h.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    attach_dashboard_headers(h, &etag, cache_header);
    Ok(resp)
}

fn attach_dashboard_headers(headers: &mut HeaderMap, etag: &str, cache_status: &'static str) {
    headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("private, max-age=120"),
    );
    headers.insert("X-Cache", HeaderValue::from_static(cache_status));
    if let Ok(etag_val) = HeaderValue::from_str(etag) {
        headers.insert(header::ETAG, etag_val);
    }
}

async fn build_student_dashboard(
    state: &AppState,
    student_id: Uuid,
) -> AppResult<StudentDashboardResponse> {
    let user_row = sqlx::query(
        "SELECT id, email, full_name, role, roll_number, phase
         FROM users
         WHERE id = $1",
    )
    .bind(student_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Student not found".to_string()))?;

    let student = UserSummary {
        id: user_row.try_get("id")?,
        email: user_row.try_get("email")?,
        full_name: user_row.try_get("full_name")?,
        role: user_row.try_get("role")?,
        roll_number: user_row.try_get("roll_number")?,
        phase: user_row.try_get("phase")?,
    };

    let att_rows = sqlx::query(
        "SELECT component, branch_code, attended_sessions, total_sessions, attended_percent, logbook_verified
         FROM attendance_records
         WHERE student_id = $1
         ORDER BY component, branch_code",
    )
    .bind(student_id)
    .fetch_all(&state.db)
    .await?;

    let mut attendance_rings = Vec::with_capacity(att_rows.len());
    let mut detention_alerts = Vec::new();
    let mut aetcom_gate_passed = true;
    let mut all_attendance_eligible = true;

    for row in att_rows {
        let component_str: String = row.try_get("component")?;
        let component = AttendanceComponent::from_str_norm(&component_str)?;
        let branch_code: String = row.try_get("branch_code")?;
        let attended_sessions: i32 = row.try_get("attended_sessions")?;
        let total_sessions: i32 = row.try_get("total_sessions")?;
        let attended_percent: f64 = row.try_get("attended_percent")?;
        let logbook_verified: bool = row.try_get("logbook_verified")?;

        let gate = evaluate_attendance_gate(component, attended_percent, logbook_verified)?;
        if gate.blocks_all_exams {
            aetcom_gate_passed = false;
        }
        if gate.status != AttendanceStatus::Eligible {
            all_attendance_eligible = false;
        }
        if gate.parent_notice_required || gate.blocks_all_exams {
            detention_alerts.push(gate.reason.clone());
        }

        attendance_rings.push(AttendanceRingItem {
            branch_code,
            attended_sessions,
            total_sessions,
            gate,
        });
    }

    let mark_rows = sqlx::query(
        "SELECT branch_code, subject_name, exam_type, theory_marks, theory_max, practical_marks, practical_max
         FROM exam_marks
         WHERE student_id = $1
         ORDER BY branch_code, exam_type",
    )
    .bind(student_id)
    .fetch_all(&state.db)
    .await?;

    let mut exam_marks = Vec::with_capacity(mark_rows.len());
    let mut next_scores = Vec::new();
    let mut all_exams_passed = true;

    for row in mark_rows {
        let branch_code: String = row.try_get("branch_code")?;
        let subject_name: String = row.try_get("subject_name")?;
        let exam_type_str: String = row.try_get("exam_type")?;
        let exam_type = ExamType::from_str_norm(&exam_type_str)?;
        let theory_marks: f64 = row.try_get("theory_marks")?;
        let theory_max: f64 = row.try_get("theory_max")?;
        let practical_marks: f64 = row.try_get("practical_marks")?;
        let practical_max: f64 = row.try_get("practical_max")?;

        let evaluation = evaluate_exam_pass(
            theory_marks,
            theory_max,
            practical_marks,
            practical_max,
            exam_type,
        )?;
        if !evaluation.passed {
            all_exams_passed = false;
        }
        next_scores.push(evaluation.combined_percent);

        exam_marks.push(ExamMarkSummary {
            branch_code,
            subject_name,
            theory_marks,
            theory_max,
            practical_marks,
            practical_max,
            evaluation,
        });
    }

    let sub_rows = sqlx::query(
        "SELECT ds.id, ds.case_id, ds.status, ds.payload_sha256, ds.submitted_at,
                er.ml_score, er.verdict, er.faculty_verdict, er.faculty_score, er.faculty_ed25519_sig
         FROM diagnosis_submissions ds
         LEFT JOIN evaluation_results er ON er.submission_id = ds.id
         WHERE ds.student_id = $1
         ORDER BY ds.submitted_at DESC
         LIMIT 20",
    )
    .bind(student_id)
    .fetch_all(&state.db)
    .await?;

    let mut recent_submissions = Vec::with_capacity(sub_rows.len());
    let mut clinical_scores = Vec::new();
    for row in sub_rows {
        let ml_score: Option<f64> = row.try_get("ml_score")?;
        let faculty_score: Option<f64> = row.try_get("faculty_score")?;
        if let Some(score) = faculty_score.or(ml_score) {
            clinical_scores.push(score);
        }
        recent_submissions.push(RecentSubmissionItem {
            id: row.try_get("id")?,
            case_id: row.try_get("case_id")?,
            status: row.try_get("status")?,
            payload_sha256: row.try_get("payload_sha256")?,
            submitted_at: row.try_get("submitted_at")?,
            ml_score,
            verdict: row.try_get("verdict")?,
            faculty_verdict: row.try_get("faculty_verdict")?,
            faculty_score,
            faculty_ed25519_sig: row.try_get("faculty_ed25519_sig")?,
        });
    }

    let exam_avg = if next_scores.is_empty() {
        0.0
    } else {
        next_scores.iter().sum::<f64>() / next_scores.len() as f64
    };
    let clinical_avg = if clinical_scores.is_empty() {
        exam_avg
    } else {
        clinical_scores.iter().sum::<f64>() / clinical_scores.len() as f64
    };
    let next_readiness_percent = (((exam_avg * 0.6) + (clinical_avg * 0.4)) * 100.0).round() / 100.0;

    Ok(StudentDashboardResponse {
        student,
        overall_eligible: aetcom_gate_passed && all_attendance_eligible && all_exams_passed,
        aetcom_gate_passed,
        detention_alerts,
        next_readiness_percent,
        attendance_rings,
        exam_marks,
        recent_submissions,
        ed25519_public_key: state.signer.public_key_hex(),
        cached_at: Utc::now(),
    })
}

/// `POST /api/v1/rust/submissions`
/// Validates request, encrypts clinical payload with AES-256-GCM (AAD-bound),
/// dispatches to Python `ML_SERVICE_URL`, persists to Postgres, and invalidates Redis cache.
pub async fn create_submission(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<SubmissionCreateRequest>,
) -> AppResult<(StatusCode, Json<SubmissionCreatedResponse>)> {
    req.validate()?;

    let rl_key = RedisCache::rate_limit_key(&auth.user_id.to_string(), "create_submission");
    let rl = state.cache.check_rate_limit(&rl_key, 30, 60).await;
    if !rl.allowed {
        return Err(AppError::TooManyRequests(
            "Submission rate limit exceeded".to_string(),
        ));
    }

    let case_row = sqlx::query(
        "SELECT id, branch_code, rubric
         FROM clinical_cases
         WHERE id = $1",
    )
    .bind(req.case_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Clinical case not found".to_string()))?;

    let branch_code: String = case_row.try_get("branch_code")?;
    let rubric: Value = case_row.try_get("rubric")?;

    let canonical_json = json!({
        "primary_diagnosis": req.primary_diagnosis.trim(),
        "differentials": req.differentials.iter().map(|s| s.trim()).filter(|s| !s.is_empty()).collect::<Vec<_>>(),
        "history_findings": req.history_findings.trim(),
        "exam_findings": req.exam_findings.trim(),
        "investigations": req.investigations.iter().map(|s| s.trim()).filter(|s| !s.is_empty()).collect::<Vec<_>>(),
        "management_plan": req.management_plan.trim(),
        "red_flags_identified": req.red_flags_identified.iter().map(|s| s.trim()).filter(|s| !s.is_empty()).collect::<Vec<_>>(),
        "aetcom_notes": req.aetcom_notes.trim(),
    });
    let payload_bytes = serde_json::to_vec(&canonical_json)
        .map_err(|e| AppError::Internal(format!("Payload serialization failed: {e}")))?;

    let aad = submission_aad(auth.user_id, req.case_id);
    let encrypted_payload = encrypt_payload(
        &payload_bytes,
        aad.as_bytes(),
        state.config.app_enc_key.expose_secret(),
    )?;
    let payload_sha256 = sha256_hex(encrypted_payload.as_bytes());

    let evaluation = dispatch_ml_evaluation(&state, &branch_code, &rubric, &canonical_json).await;

    let submission_id = Uuid::new_v4();
    let eval_id = Uuid::new_v4();
    let submitted_at = Utc::now();

    let mut tx = state.db.begin().await?;

    sqlx::query(
        "INSERT INTO diagnosis_submissions
            (id, student_id, case_id, encrypted_payload, encryption_alg, payload_sha256, status, submitted_at)
         VALUES ($1, $2, $3, $4, 'AES-256-GCM', $5, 'EVALUATED', $6)",
    )
    .bind(submission_id)
    .bind(auth.user_id)
    .bind(req.case_id)
    .bind(&encrypted_payload)
    .bind(&payload_sha256)
    .bind(submitted_at)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO evaluation_results
            (id, submission_id, ml_score, verdict, confidence, rubric_breakdown,
             missed_red_flags, cognitive_scores, feedback, latency_ms, model_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
    )
    .bind(eval_id)
    .bind(submission_id)
    .bind(evaluation.ml_score)
    .bind(&evaluation.verdict)
    .bind(evaluation.confidence)
    .bind(&evaluation.rubric_breakdown)
    .bind(&evaluation.missed_red_flags)
    .bind(&evaluation.cognitive_scores)
    .bind(&evaluation.feedback)
    .bind(evaluation.latency_ms)
    .bind(&evaluation.model_version)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    state.cache.invalidate_student_dashboard(auth.user_id).await;

    Ok((
        StatusCode::CREATED,
        Json(SubmissionCreatedResponse {
            id: submission_id,
            student_id: auth.user_id,
            case_id: req.case_id,
            branch_code,
            encryption_alg: "AES-256-GCM".to_string(),
            payload_sha256,
            status: "EVALUATED".to_string(),
            submitted_at,
            evaluation,
        }),
    ))
}

async fn dispatch_ml_evaluation(
    state: &AppState,
    branch_code: &str,
    rubric: &Value,
    payload: &Value,
) -> MlEvaluationPayload {
    let start = Instant::now();
    let endpoint = format!(
        "{}/api/v1/ml/evaluate",
        state.config.ml_service_url.trim_end_matches('/')
    );

    let ml_req = json!({
        "branch_code": branch_code,
        "rubric": rubric,
        "payload": payload,
    });

    if let Ok(resp) = state
        .http
        .post(&endpoint)
        .timeout(Duration::from_secs(5))
        .json(&ml_req)
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(parsed) = resp.json::<MlEvaluationPayload>().await {
                return parsed;
            }
        }
    }

    // Deterministic clinical rubric fallback when Python ML worker is offline or standalone.
    let latency_ms = start.elapsed().as_secs_f64() * 1000.0;
    let dx_len = payload["primary_diagnosis"]
        .as_str()
        .map(|s| s.len())
        .unwrap_or(0);
    let diff_count = payload["differentials"]
        .as_array()
        .map(|a| a.len())
        .unwrap_or(0);
    let red_flag_count = payload["red_flags_identified"]
        .as_array()
        .map(|a| a.len())
        .unwrap_or(0);
    let inv_count = payload["investigations"]
        .as_array()
        .map(|a| a.len())
        .unwrap_or(0);
    let aetcom_len = payload["aetcom_notes"]
        .as_str()
        .map(|s| s.len())
        .unwrap_or(0);

    let dx_score = if dx_len >= 8 { 82.0 } else { 64.0 };
    let diff_score = (55.0 + (diff_count.min(4) as f64) * 10.0).min(95.0);
    let red_flag_score = (50.0 + (red_flag_count.min(4) as f64) * 11.0).min(94.0);
    let inv_score = (55.0 + (inv_count.min(4) as f64) * 9.5).min(93.0);
    let aetcom_score = if aetcom_len >= 10 { 85.0 } else { 65.0 };

    let ml_score = ((dx_score * 0.30)
        + (diff_score * 0.20)
        + (red_flag_score * 0.25)
        + (inv_score * 0.15)
        + (aetcom_score * 0.10))
        .round();
    let verdict = if ml_score >= 75.0 {
        "COMPETENT"
    } else if ml_score >= 55.0 {
        "BORDERLINE"
    } else {
        "NEEDS_REMEDIATION"
    };

    MlEvaluationPayload {
        ml_score,
        verdict: verdict.to_string(),
        confidence: 0.78,
        rubric_breakdown: json!({
            "primary_dx_match": dx_score,
            "differential_coverage": diff_score,
            "red_flag_score": red_flag_score,
            "investigation_score": inv_score,
            "aetcom_score": aetcom_score,
        }),
        missed_red_flags: json!([]),
        cognitive_scores: json!({
            "clinical_reasoning": ml_score,
            "triage_safety": red_flag_score,
        }),
        feedback: json!([
            format!("Evaluated via Rust clinical fallback rubric for branch '{branch_code}'.")
        ]),
        latency_ms: (latency_ms * 100.0).round() / 100.0,
        model_version: "rust-rubric-fallback-v1".to_string(),
    }
}

/// `POST /api/v1/rust/submissions/{id}/signoff`
/// Requires Faculty/HOD/Dean JWT role, signs canonical logbook/override payload with Ed25519,
/// persists signature + encrypted notes + audit log, and invalidates student cache.
pub async fn signoff_submission(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
    Path(submission_id): Path<Uuid>,
    Json(req): Json<FacultySignoffRequest>,
) -> AppResult<Json<FacultySignoffResponse>> {
    auth.require_roles(FACULTY_ROLES)?;
    req.validate()?;

    let sub_row = sqlx::query(
        "SELECT id, student_id, payload_sha256
         FROM diagnosis_submissions
         WHERE id = $1",
    )
    .bind(submission_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Submission not found".to_string()))?;

    let student_id: Uuid = sub_row.try_get("student_id")?;
    let payload_sha256: String = sub_row.try_get("payload_sha256")?;

    let verdict_norm = req.verdict.trim().to_ascii_uppercase();
    let reviewed_at = Utc::now();
    let reviewed_at_iso = reviewed_at.to_rfc3339_opts(SecondsFormat::Secs, true);

    let canonical_payload = FacultySigner::canonical_signoff_payload(
        submission_id,
        &payload_sha256,
        &verdict_norm,
        req.score,
        &reviewed_at_iso,
    );
    let ed25519_signature = state.signer.sign_receipt(&canonical_payload);
    let ed25519_public_key = state.signer.public_key_hex();

    let encrypted_notes = match req.notes.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(notes) => Some(encrypt_payload(
            notes.as_bytes(),
            format!("signoff:{submission_id}:{}", auth.user_id).as_bytes(),
            state.config.app_enc_key.expose_secret(),
        )?),
        None => None,
    };

    let mut tx = state.db.begin().await?;

    let updated = sqlx::query(
        "UPDATE evaluation_results
         SET faculty_verdict = $1,
             faculty_score = $2,
             faculty_notes_enc = $3,
             faculty_ed25519_sig = $4,
             reviewed_by_id = $5,
             reviewed_at = $6
         WHERE submission_id = $7",
    )
    .bind(&verdict_norm)
    .bind(req.score)
    .bind(encrypted_notes)
    .bind(&ed25519_signature)
    .bind(auth.user_id)
    .bind(reviewed_at)
    .bind(submission_id)
    .execute(&mut *tx)
    .await?;

    if updated.rows_affected() == 0 {
        return Err(AppError::NotFound(
            "Evaluation record for submission not found".to_string(),
        ));
    }

    sqlx::query(
        "UPDATE diagnosis_submissions
         SET status = 'FACULTY_SIGNED'
         WHERE id = $1",
    )
    .bind(submission_id)
    .execute(&mut *tx)
    .await?;

    let ip = client_identifier(&headers, "unknown");
    sqlx::query(
        "INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, details, ip_address)
         VALUES ($1, $2, 'FACULTY_SIGNOFF', 'diagnosis_submission', $3, $4, $5)",
    )
    .bind(auth.user_id)
    .bind(&auth.email)
    .bind(submission_id.to_string())
    .bind(json!({
        "verdict": verdict_norm,
        "score": req.score,
        "reviewed_at": reviewed_at_iso,
        "ed25519_public_key": ed25519_public_key,
    }))
    .bind(ip)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    state.cache.invalidate_student_dashboard(student_id).await;

    Ok(Json(FacultySignoffResponse {
        submission_id,
        payload_sha256,
        verdict: verdict_norm,
        score: req.score,
        reviewed_by_id: auth.user_id,
        reviewed_at: reviewed_at_iso,
        canonical_payload,
        ed25519_signature,
        ed25519_public_key,
    }))
}

/// `POST /api/v1/rust/signoff/verify`
/// Public Ed25519 verification endpoint for Android offline logbook sync and external auditors.
pub async fn verify_signoff(
    State(state): State<AppState>,
    Json(req): Json<SignoffVerifyRequest>,
) -> AppResult<Json<SignoffVerifyResponse>> {
    req.validate()?;

    let canonical_payload = FacultySigner::canonical_signoff_payload(
        req.submission_id,
        req.payload_sha256.trim(),
        req.verdict.trim(),
        req.score,
        req.reviewed_at.trim(),
    );

    let public_key_hex = req
        .public_key_hex
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| state.signer.public_key_hex());

    let valid =
        FacultySigner::verify_receipt(&public_key_hex, &canonical_payload, &req.signature_hex)?;

    Ok(Json(SignoffVerifyResponse {
        valid,
        canonical_payload,
        public_key_hex,
    }))
}
