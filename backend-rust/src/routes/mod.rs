pub mod auth;
pub mod clinical;
pub mod health;

use std::time::Duration;

use axum::{
    extract::{FromRef, FromRequestParts},
    http::{header, request::Parts, HeaderMap, HeaderValue},
    routing::{get, post},
    Router,
};
use secrecy::ExposeSecret;
use tower_http::{
    cors::{Any, CorsLayer},
    limit::RequestBodyLimitLayer,
    set_header::SetResponseHeaderLayer,
    timeout::TimeoutLayer,
    trace::TraceLayer,
};
use uuid::Uuid;

use crate::{
    crypto::verify_jwt,
    error::{AppError, AppResult},
    models::AppState,
};

/// Authenticated principal extracted from `Authorization: Bearer <jwt>`.
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub email: String,
    pub role: String,
}

impl AuthUser {
    /// Enforce RBAC role membership (e.g. `FACULTY`, `HOD`, `DEAN_ADMIN`).
    pub fn require_roles(&self, allowed: &[&str]) -> AppResult<()> {
        if allowed
            .iter()
            .any(|role| role.eq_ignore_ascii_case(&self.role))
        {
            Ok(())
        } else {
            Err(AppError::Forbidden(format!(
                "Role '{}' is not authorized for this action",
                self.role
            )))
        }
    }
}

impl<S> FromRequestParts<S> for AuthUser
where
    S: Send + Sync,
    AppState: FromRef<S>,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let app_state = AppState::from_ref(state);
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .ok_or_else(|| AppError::Unauthorized("Missing Authorization header".to_string()))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .map(str::trim)
            .filter(|t| !t.is_empty())
            .ok_or_else(|| {
                AppError::Unauthorized("Expected Authorization: Bearer <token>".to_string())
            })?;

        let claims = verify_jwt(token, app_state.config.jwt_secret.expose_secret())?;
        let user_id = Uuid::parse_str(&claims.sub)
            .map_err(|_| AppError::Unauthorized("Invalid subject UUID in token".to_string()))?;

        Ok(Self {
            user_id,
            email: claims.email,
            role: claims.role,
        })
    }
}

/// Extract client IP from reverse-proxy headers for distributed rate limiting.
pub fn client_identifier(headers: &HeaderMap, fallback: &str) -> String {
    if let Some(forwarded) = headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return forwarded.to_string();
    }
    if let Some(real_ip) = headers
        .get("x-real-ip")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return real_ip.to_string();
    }
    fallback.to_string()
}

/// Construct the Axum 0.8 router with CORS, body limits, timeouts, tracing, and security headers.
pub fn build_router(state: AppState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/health", get(health::health_check))
        .route("/api/v1/rust/auth/login", post(auth::login))
        .route(
            "/api/v1/rust/students/{id}/dashboard",
            get(clinical::get_student_dashboard),
        )
        .route(
            "/api/v1/rust/submissions",
            post(clinical::create_submission),
        )
        .route(
            "/api/v1/rust/submissions/{id}/signoff",
            post(clinical::signoff_submission),
        )
        .route(
            "/api/v1/rust/signoff/verify",
            post(clinical::verify_signoff),
        )
        .layer(SetResponseHeaderLayer::if_not_present(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(RequestBodyLimitLayer::new(2 * 1024 * 1024))
        .layer(TimeoutLayer::new(Duration::from_secs(30)))
        .layer(TraceLayer::new_for_http())
        .layer(cors)
        .with_state(state)
}
