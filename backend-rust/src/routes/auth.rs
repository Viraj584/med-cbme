use axum::{extract::State, http::HeaderMap, Json};
use secrecy::ExposeSecret;
use sqlx::Row;
use uuid::Uuid;
use validator::Validate;

use crate::{
    cache::RedisCache,
    crypto::{issue_jwt, verify_password},
    error::{AppError, AppResult},
    models::{AppState, LoginRequest, LoginResponse, UserSummary},
    routes::client_identifier,
};

const LOGIN_JWT_TTL_SECS: i64 = 86_400;

/// `POST /api/v1/rust/auth/login`
/// Authenticates via Argon2id, enforces Redis distributed rate limiting, and issues a shared JWT.
pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<LoginRequest>,
) -> AppResult<Json<LoginResponse>> {
    payload.validate()?;
    let email = payload.email.trim().to_ascii_lowercase();

    let client_ip = client_identifier(&headers, "unknown");
    let rl_key = RedisCache::rate_limit_key(&format!("{client_ip}:{email}"), "auth_login");
    let rl = state.cache.check_rate_limit(&rl_key, 20, 60).await;
    if !rl.allowed {
        return Err(AppError::TooManyRequests(format!(
            "Login rate limit exceeded ({}/{}); retry in 60s",
            rl.current, rl.limit
        )));
    }

    let row = sqlx::query(
        "SELECT id, email, password_hash, full_name, role, roll_number, phase, is_active
         FROM users
         WHERE LOWER(email) = $1",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Invalid email or password".to_string()))?;

    let is_active: bool = row.try_get("is_active")?;
    if !is_active {
        return Err(AppError::Forbidden("Account is deactivated".to_string()));
    }

    let password_hash: String = row.try_get("password_hash")?;
    let valid = verify_password(&payload.password, &password_hash).unwrap_or(false);
    if !valid {
        return Err(AppError::Unauthorized(
            "Invalid email or password".to_string(),
        ));
    }

    let user_id: Uuid = row.try_get("id")?;
    let db_email: String = row.try_get("email")?;
    let full_name: String = row.try_get("full_name")?;
    let role: String = row.try_get("role")?;
    let roll_number: Option<String> = row.try_get("roll_number")?;
    let phase: Option<String> = row.try_get("phase")?;

    let access_token = issue_jwt(
        user_id,
        &db_email,
        &role,
        state.config.jwt_secret.expose_secret(),
        LOGIN_JWT_TTL_SECS,
    )?;

    Ok(Json(LoginResponse {
        access_token,
        token_type: "Bearer",
        expires_in: LOGIN_JWT_TTL_SECS,
        user: UserSummary {
            id: user_id,
            email: db_email,
            full_name,
            role,
            roll_number,
            phase,
        },
    }))
}
