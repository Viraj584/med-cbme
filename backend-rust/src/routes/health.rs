use axum::{extract::State, Json};
use serde::Serialize;

use crate::models::AppState;

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub service: &'static str,
    pub version: &'static str,
    pub ed25519_public_key: String,
    pub db_connected: bool,
    pub redis_connected: bool,
}

/// `GET /health` — reports service readiness and the active Ed25519 public key
/// used by Android clients to verify faculty logbook sign-offs offline.
pub async fn health_check(State(state): State<AppState>) -> Json<HealthResponse> {
    let db_connected = sqlx::query("SELECT 1").execute(&state.db).await.is_ok();
    let redis_connected = state.cache.is_healthy().await;

    Json(HealthResponse {
        status: if db_connected { "ok" } else { "degraded" },
        service: "medcbme-rust",
        version: env!("CARGO_PKG_VERSION"),
        ed25519_public_key: state.signer.public_key_hex(),
        db_connected,
        redis_connected,
    })
}
