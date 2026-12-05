use std::env;

use secrecy::SecretString;

/// Runtime configuration loaded from environment variables.
/// All sensitive credentials are wrapped in `secrecy::SecretString` so they are
/// automatically redacted from `Debug` output and structured logs.
#[derive(Debug)]
pub struct AppConfig {
    pub database_url: SecretString,
    pub redis_url: String,
    pub jwt_secret: SecretString,
    pub app_enc_key: SecretString,
    pub ed25519_seed_hex: SecretString,
    pub ml_service_url: String,
    pub bind_addr: String,
}

impl AppConfig {
    /// Load configuration from environment variables with local-development defaults.
    pub fn from_env() -> Self {
        Self {
            database_url: SecretString::from(
                env::var("DATABASE_URL")
                    .unwrap_or_else(|_| "postgres://medcbme:medcbme_pass@localhost:5432/medcbme".to_string()),
            ),
            redis_url: env::var("REDIS_URL")
                .unwrap_or_else(|_| "redis://127.0.0.1:6379".to_string()),
            jwt_secret: SecretString::from(
                env::var("JWT_SECRET")
                    .unwrap_or_else(|_| "medcbme-dev-jwt-secret-change-in-prod-32bytes".to_string()),
            ),
            app_enc_key: SecretString::from(
                env::var("APP_ENC_KEY")
                    .unwrap_or_else(|_| "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=".to_string()),
            ),
            ed25519_seed_hex: SecretString::from(
                env::var("ED25519_SEED_HEX").unwrap_or_else(|_| {
                    "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20".to_string()
                }),
            ),
            ml_service_url: env::var("ML_SERVICE_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8000".to_string()),
            bind_addr: env::var("BIND_ADDR")
                .unwrap_or_else(|_| "0.0.0.0:8081".to_string()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn debug_redacts_all_secrets() {
        let cfg = AppConfig {
            database_url: SecretString::from("postgres://user:supersecret@db:5432/medcbme".to_string()),
            redis_url: "redis://127.0.0.1:6379".to_string(),
            jwt_secret: SecretString::from("ultra-secret-jwt-key-value".to_string()),
            app_enc_key: SecretString::from("super-secret-aes-key-material".to_string()),
            ed25519_seed_hex: SecretString::from(
                "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef".to_string(),
            ),
            ml_service_url: "http://ml-service:8000".to_string(),
            bind_addr: "0.0.0.0:8081".to_string(),
        };

        let dbg = format!("{cfg:?}");
        assert!(!dbg.contains("supersecret"));
        assert!(!dbg.contains("ultra-secret-jwt-key-value"));
        assert!(!dbg.contains("super-secret-aes-key-material"));
        assert!(!dbg.contains("deadbeef"));
        assert!(dbg.contains("0.0.0.0:8081"));
    }
}
