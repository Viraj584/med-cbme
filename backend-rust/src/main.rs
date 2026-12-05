use std::{sync::Arc, time::Duration};

use secrecy::ExposeSecret;
use sqlx::postgres::PgPoolOptions;
use tokio::net::TcpListener;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use medcbme_rust::{
    cache::RedisCache,
    config::AppConfig,
    crypto::FacultySigner,
    models::AppState,
    routes::build_router,
};

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("info,medcbme_rust=debug")),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = Arc::new(AppConfig::from_env());
    tracing::info!(?config, "Starting MedCBME Rust Clinical Core");

    let db = PgPoolOptions::new()
        .max_connections(20)
        .acquire_timeout(Duration::from_secs(5))
        .connect_lazy(config.database_url.expose_secret())
        .expect("Failed to configure PostgreSQL connection pool");

    let cache = RedisCache::new(&config.redis_url).await;

    let signer = Arc::new(
        FacultySigner::from_seed_hex(config.ed25519_seed_hex.expose_secret())
            .expect("Invalid ED25519_SEED_HEX configuration"),
    );
    tracing::info!(
        ed25519_public_key = %signer.public_key_hex(),
        "Initialized Ed25519 faculty logbook signer"
    );

    let http = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .expect("Failed to construct reqwest HTTP client");

    let bind_addr = config.bind_addr.clone();
    let state = AppState {
        db,
        cache,
        config,
        signer,
        http,
    };

    let app = build_router(state);
    let listener = TcpListener::bind(&bind_addr)
        .await
        .expect("Failed to bind TCP listener");
    tracing::info!("MedCBME Rust gateway listening on {}", bind_addr);

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("Axum server exited with error");
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    tracing::info!("Shutdown signal received, draining connections");
}
