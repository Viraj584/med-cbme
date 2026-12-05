use redis::{aio::ConnectionManager, AsyncCommands};
use serde::{de::DeserializeOwned, Serialize};
use uuid::Uuid;

pub const DASHBOARD_TTL_SECS: u64 = 120;

/// Rate-limit decision returned by Redis fixed-window counter.
#[derive(Debug, Clone, Copy)]
pub struct RateLimitStatus {
    pub allowed: bool,
    pub current: u64,
    pub limit: u64,
    pub degraded: bool,
}

/// Async Redis cache and distributed rate limiter with graceful degradation
/// when Redis is temporarily unreachable.
#[derive(Clone)]
pub struct RedisCache {
    manager: Option<ConnectionManager>,
}

impl RedisCache {
    /// Connect to Redis using a reconnecting `ConnectionManager`.
    /// Logs a warning and enters degraded mode if Redis is initially unavailable.
    pub async fn new(redis_url: &str) -> Self {
        match redis::Client::open(redis_url) {
            Ok(client) => match ConnectionManager::new(client).await {
                Ok(manager) => {
                    tracing::info!("Connected to Redis cache at {}", redis_url);
                    Self {
                        manager: Some(manager),
                    }
                }
                Err(err) => {
                    tracing::warn!(error = %err, "Redis unavailable at startup; operating in degraded pass-through mode");
                    Self { manager: None }
                }
            },
            Err(err) => {
                tracing::warn!(error = %err, "Invalid REDIS_URL; operating with Redis disabled");
                Self { manager: None }
            }
        }
    }

    /// Create a disabled cache instance (useful for unit tests without Redis).
    pub fn disabled() -> Self {
        Self { manager: None }
    }

    pub fn dashboard_key(student_id: Uuid) -> String {
        format!("medcbme:student:dashboard:{student_id}")
    }

    pub fn rate_limit_key(ip_or_user: &str, route: &str) -> String {
        format!("medcbme:ratelimit:{ip_or_user}:{route}")
    }

    pub async fn is_healthy(&self) -> bool {
        let Some(mut conn) = self.manager.clone() else {
            return false;
        };
        let res: redis::RedisResult<String> = redis::cmd("PING").query_async(&mut conn).await;
        res.is_ok()
    }

    pub async fn get_student_dashboard<T: DeserializeOwned>(&self, student_id: Uuid) -> Option<T> {
        let mut conn = self.manager.clone()?;
        let key = Self::dashboard_key(student_id);
        let raw: redis::RedisResult<Option<String>> = conn.get(&key).await;
        match raw {
            Ok(Some(json_str)) => match serde_json::from_str::<T>(&json_str) {
                Ok(parsed) => Some(parsed),
                Err(err) => {
                    tracing::warn!(key = %key, error = %err, "Failed to deserialize cached dashboard");
                    None
                }
            },
            Ok(None) => None,
            Err(err) => {
                tracing::warn!(key = %key, error = %err, "Redis GET failed; falling back to Postgres");
                None
            }
        }
    }

    pub async fn set_student_dashboard<T: Serialize>(&self, student_id: Uuid, payload: &T) {
        let Some(mut conn) = self.manager.clone() else {
            return;
        };
        let Ok(json_str) = serde_json::to_string(payload) else {
            return;
        };
        let key = Self::dashboard_key(student_id);
        let res: redis::RedisResult<()> = conn.set_ex(&key, json_str, DASHBOARD_TTL_SECS).await;
        if let Err(err) = res {
            tracing::warn!(key = %key, error = %err, "Redis SET_EX failed");
        }
    }

    pub async fn invalidate_student_dashboard(&self, student_id: Uuid) {
        let Some(mut conn) = self.manager.clone() else {
            return;
        };
        let key = Self::dashboard_key(student_id);
        let res: redis::RedisResult<()> = conn.del(&key).await;
        if let Err(err) = res {
            tracing::warn!(key = %key, error = %err, "Redis DEL failed");
        }
    }

    /// Fixed-window distributed rate limiter using Redis `INCR` + `EXPIRE`.
    /// Fails open (`allowed = true, degraded = true`) if Redis is unavailable.
    pub async fn check_rate_limit(
        &self,
        key: &str,
        max_requests: u64,
        window_secs: u64,
    ) -> RateLimitStatus {
        let Some(mut conn) = self.manager.clone() else {
            return RateLimitStatus {
                allowed: true,
                current: 0,
                limit: max_requests,
                degraded: true,
            };
        };

        let count_res: redis::RedisResult<u64> = conn.incr(key, 1u64).await;
        match count_res {
            Ok(count) => {
                if count == 1 {
                    let exp_res: redis::RedisResult<bool> =
                        conn.expire(key, window_secs as i64).await;
                    if let Err(err) = exp_res {
                        tracing::warn!(key = %key, error = %err, "Redis EXPIRE failed on rate-limit key");
                    }
                }
                RateLimitStatus {
                    allowed: count <= max_requests,
                    current: count,
                    limit: max_requests,
                    degraded: false,
                }
            }
            Err(err) => {
                tracing::warn!(key = %key, error = %err, "Redis INCR failed; allowing request in degraded mode");
                RateLimitStatus {
                    allowed: true,
                    current: 0,
                    limit: max_requests,
                    degraded: true,
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn disabled_cache_degrades_gracefully() {
        let cache = RedisCache::disabled();
        assert!(!cache.is_healthy().await);

        let student_id = Uuid::new_v4();
        let missed: Option<String> = cache.get_student_dashboard(student_id).await;
        assert!(missed.is_none());

        cache.set_student_dashboard(student_id, &"payload").await;
        cache.invalidate_student_dashboard(student_id).await;

        let rl = cache
            .check_rate_limit(&RedisCache::rate_limit_key("127.0.0.1", "login"), 20, 60)
            .await;
        assert!(rl.allowed);
        assert!(rl.degraded);
    }
}
