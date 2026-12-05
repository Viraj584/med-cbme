use std::fmt;

use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use argon2::{
    password_hash::{
        rand_core::OsRng as ArgonOsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
    },
    Algorithm, Argon2, Params, Version,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use chrono::Utc;
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use jsonwebtoken::{decode, encode, Algorithm as JwtAlgorithm, DecodingKey, EncodingKey, Header, Validation};
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

const NONCE_LEN: usize = 12;
const GCM_TAG_LEN: usize = 16;

/// Hash a plaintext password with Argon2id (m=19456 KiB, t=2, p=1, output=32B),
/// matching MedCBME's Spring Boot and Python FastAPI services.
pub fn hash_password(password: &str) -> AppResult<String> {
    if password.is_empty() {
        return Err(AppError::Validation("Password cannot be empty".to_string()));
    }
    let params = Params::new(19_456, 2, 1, Some(32))
        .map_err(|e| AppError::Crypto(format!("Invalid Argon2id params: {e}")))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let salt = SaltString::generate(&mut ArgonOsRng);

    argon2
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Crypto(format!("Argon2id hashing failed: {e}")))
}

/// Verify a plaintext password against a stored PHC Argon2id hash string.
pub fn verify_password(password: &str, phc_hash: &str) -> AppResult<bool> {
    let parsed = PasswordHash::new(phc_hash)
        .map_err(|e| AppError::Crypto(format!("Malformed password hash: {e}")))?;
    Ok(Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok())
}

/// Resolve a 32-byte AES-256 key from base64-encoded key material, falling back to
/// SHA-256 derivation when the input is not a raw 32-byte base64 string.
pub fn resolve_aes_key(raw_key: &str) -> [u8; 32] {
    let cleaned = raw_key.trim();
    if let Ok(decoded) = STANDARD.decode(cleaned) {
        if decoded.len() == 32 {
            let mut key = [0u8; 32];
            key.copy_from_slice(&decoded);
            return key;
        }
    }
    let digest = Sha256::digest(cleaned.as_bytes());
    let mut key = [0u8; 32];
    key.copy_from_slice(&digest);
    key
}

/// Compute lowercase hex SHA-256 digest.
pub fn sha256_hex(data: &[u8]) -> String {
    hex::encode(Sha256::digest(data))
}

/// Build canonical AAD string for clinical diagnostic submissions.
pub fn submission_aad(student_id: Uuid, case_id: Uuid) -> String {
    format!("submission:{student_id}:{case_id}")
}

/// Encrypt plaintext bytes using AES-256-GCM with a random 12-byte nonce and AAD.
/// Returns `base64(nonce || ciphertext_with_tag)`.
pub fn encrypt_payload(plaintext: &[u8], aad: &[u8], raw_key: &str) -> AppResult<String> {
    let key = resolve_aes_key(raw_key);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| AppError::Crypto(format!("AES-256-GCM key init failed: {e}")))?;

    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(
            nonce,
            Payload {
                msg: plaintext,
                aad,
            },
        )
        .map_err(|e| AppError::Crypto(format!("AES-256-GCM encryption failed: {e}")))?;

    let mut combined = Vec::with_capacity(NONCE_LEN + ciphertext.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ciphertext);
    Ok(STANDARD.encode(combined))
}

/// Decrypt `base64(nonce || ciphertext_with_tag)` using AES-256-GCM and verify AAD.
pub fn decrypt_payload(encoded: &str, aad: &[u8], raw_key: &str) -> AppResult<Vec<u8>> {
    let raw = STANDARD
        .decode(encoded.trim())
        .map_err(|e| AppError::Crypto(format!("Invalid base64 encrypted payload: {e}")))?;
    if raw.len() < NONCE_LEN + GCM_TAG_LEN {
        return Err(AppError::Crypto(
            "Encrypted payload too short for nonce and GCM tag".to_string(),
        ));
    }

    let (nonce_bytes, ciphertext) = raw.split_at(NONCE_LEN);
    let key = resolve_aes_key(raw_key);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| AppError::Crypto(format!("AES-256-GCM key init failed: {e}")))?;
    let nonce = Nonce::from_slice(nonce_bytes);

    cipher
        .decrypt(
            nonce,
            Payload {
                msg: ciphertext,
                aad,
            },
        )
        .map_err(|_| {
            AppError::Crypto("AES-256-GCM authentication failed: tampered ciphertext or wrong AAD".to_string())
        })
}

/// Ed25519 signer for faculty clinical logbook and diagnostic override sign-offs.
#[derive(Clone)]
pub struct FacultySigner {
    signing_key: SigningKey,
}

impl fmt::Debug for FacultySigner {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("FacultySigner")
            .field("public_key_hex", &self.public_key_hex())
            .field("signing_key", &"[REDACTED]")
            .finish()
    }
}

impl FacultySigner {
    /// Construct a `FacultySigner` from a 64-char hex seed (32 bytes), or SHA-256 derive
    /// a deterministic 32-byte seed if the hex/input is non-standard in dev environments.
    pub fn from_seed_hex(seed_hex: &str) -> AppResult<Self> {
        let cleaned = seed_hex.trim();
        if cleaned.is_empty() {
            return Err(AppError::Crypto(
                "ED25519_SEED_HEX cannot be empty".to_string(),
            ));
        }

        let seed_bytes = match hex::decode(cleaned) {
            Ok(bytes) if bytes.len() == 32 => {
                let mut arr = [0u8; 32];
                arr.copy_from_slice(&bytes);
                arr
            }
            Ok(bytes) => {
                return Err(AppError::Crypto(format!(
                    "ED25519_SEED_HEX must decode to 32 bytes, got {}",
                    bytes.len()
                )));
            }
            Err(e) => {
                return Err(AppError::Crypto(format!(
                    "ED25519_SEED_HEX is not valid hex: {e}"
                )));
            }
        };

        Ok(Self {
            signing_key: SigningKey::from_bytes(&seed_bytes),
        })
    }

    /// Generate a fresh random Ed25519 keypair (primarily for unit tests).
    pub fn generate() -> Self {
        Self {
            signing_key: SigningKey::generate(&mut OsRng),
        }
    }

    /// Build the canonical UTF-8 payload signed on faculty approval/override.
    pub fn canonical_signoff_payload(
        submission_id: Uuid,
        payload_sha256: &str,
        verdict: &str,
        score: f64,
        reviewed_at: &str,
    ) -> String {
        format!(
            "medcbme-signoff-v1|{submission_id}|{payload_sha256}|{verdict}|{score:.1}|{reviewed_at}"
        )
    }

    /// Return the 32-byte Ed25519 public key encoded as lowercase hex for Android verification.
    pub fn public_key_hex(&self) -> String {
        hex::encode(self.signing_key.verifying_key().to_bytes())
    }

    /// Sign the canonical sign-off receipt and return the 64-byte signature as lowercase hex.
    pub fn sign_receipt(&self, canonical_payload: &str) -> String {
        let sig: Signature = self.signing_key.sign(canonical_payload.as_bytes());
        hex::encode(sig.to_bytes())
    }

    /// Verify a hex-encoded Ed25519 signature against a hex-encoded public key and canonical payload.
    pub fn verify_receipt(
        public_key_hex: &str,
        canonical_payload: &str,
        signature_hex: &str,
    ) -> AppResult<bool> {
        let pk_bytes = hex::decode(public_key_hex.trim())
            .map_err(|e| AppError::Crypto(format!("Invalid hex public key: {e}")))?;
        let pk_arr: [u8; 32] = pk_bytes
            .try_into()
            .map_err(|_| AppError::Crypto("Ed25519 public key must be 32 bytes".to_string()))?;
        let verifying_key = VerifyingKey::from_bytes(&pk_arr)
            .map_err(|e| AppError::Crypto(format!("Invalid Ed25519 public key: {e}")))?;

        let sig_bytes = hex::decode(signature_hex.trim())
            .map_err(|e| AppError::Crypto(format!("Invalid hex signature: {e}")))?;
        let signature = Signature::from_slice(&sig_bytes)
            .map_err(|e| AppError::Crypto(format!("Invalid Ed25519 signature bytes: {e}")))?;

        Ok(verifying_key
            .verify(canonical_payload.as_bytes(), &signature)
            .is_ok())
    }
}

/// Shared JWT claims contract across Rust, Spring Boot, Web Admin, and Android.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Claims {
    pub sub: String,
    pub email: String,
    pub role: String,
    pub exp: usize,
    pub iat: usize,
}

/// Issue a signed HS256 JWT token.
pub fn issue_jwt(
    user_id: Uuid,
    email: &str,
    role: &str,
    secret: &str,
    ttl_secs: i64,
) -> AppResult<String> {
    let now = Utc::now().timestamp().max(0);
    let exp = (now + ttl_secs.max(60)) as usize;
    let claims = Claims {
        sub: user_id.to_string(),
        email: email.to_string(),
        role: role.to_string(),
        exp,
        iat: now as usize,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| AppError::Crypto(format!("JWT encoding failed: {e}")))
}

/// Verify an HS256 JWT token and extract its `Claims`.
pub fn verify_jwt(token: &str, secret: &str) -> AppResult<Claims> {
    let validation = Validation::new(JwtAlgorithm::HS256);
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    )
    .map(|data| data.claims)
    .map_err(|e| AppError::Unauthorized(format!("Invalid or expired token: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2id_hash_and_verify_works() {
        let hash = hash_password("ClinicalPass#2026").expect("hash should succeed");
        assert!(hash.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"));
        assert!(verify_password("ClinicalPass#2026", &hash).unwrap());
        assert!(!verify_password("WrongPassword!", &hash).unwrap());
    }

    #[test]
    fn aes_gcm_roundtrip_tamper_and_aad_rejection() {
        let student_id = Uuid::new_v4();
        let case_id = Uuid::new_v4();
        let aad = submission_aad(student_id, case_id);
        let key = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="; // 32 bytes base64
        let plaintext = br#"{"primary_diagnosis":"Acute Epidural Haematoma"}"#;

        let encrypted = encrypt_payload(plaintext, aad.as_bytes(), key).unwrap();
        let decrypted = decrypt_payload(&encrypted, aad.as_bytes(), key).unwrap();
        assert_eq!(decrypted, plaintext);

        // Wrong AAD must fail authentication
        let wrong_aad = submission_aad(Uuid::new_v4(), case_id);
        assert!(decrypt_payload(&encrypted, wrong_aad.as_bytes(), key).is_err());

        // Tampered ciphertext must fail authentication
        let mut raw = STANDARD.decode(&encrypted).unwrap();
        let last = raw.len() - 1;
        raw[last] ^= 0x01;
        let tampered = STANDARD.encode(raw);
        assert!(decrypt_payload(&tampered, aad.as_bytes(), key).is_err());

        // Non-base64 key uses SHA-256 fallback consistently
        let fallback_enc = encrypt_payload(plaintext, aad.as_bytes(), "dev-passphrase").unwrap();
        let fallback_dec = decrypt_payload(&fallback_enc, aad.as_bytes(), "dev-passphrase").unwrap();
        assert_eq!(fallback_dec, plaintext);
    }

    #[test]
    fn ed25519_sign_and_verify_rejects_tampering() {
        let signer = FacultySigner::from_seed_hex(
            "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20",
        )
        .unwrap();
        let sub_id = Uuid::new_v4();
        let canonical = FacultySigner::canonical_signoff_payload(
            sub_id,
            "abcdef1234567890",
            "COMPETENT",
            88.5,
            "2026-12-05T07:00:00Z",
        );

        let sig_hex = signer.sign_receipt(&canonical);
        let pk_hex = signer.public_key_hex();

        assert!(FacultySigner::verify_receipt(&pk_hex, &canonical, &sig_hex).unwrap());

        // Tampered score/verdict in canonical payload must fail verification
        let tampered_payload = FacultySigner::canonical_signoff_payload(
            sub_id,
            "abcdef1234567890",
            "COMPETENT",
            99.0,
            "2026-12-05T07:00:00Z",
        );
        assert!(!FacultySigner::verify_receipt(&pk_hex, &tampered_payload, &sig_hex).unwrap());

        // Wrong public key must fail verification
        let other = FacultySigner::generate();
        assert!(
            !FacultySigner::verify_receipt(&other.public_key_hex(), &canonical, &sig_hex).unwrap()
        );
    }

    #[test]
    fn jwt_issue_verify_and_wrong_secret_rejection() {
        let user_id = Uuid::new_v4();
        let secret = "medcbme-test-jwt-secret-32-bytes-minimum";
        let token = issue_jwt(user_id, "student@medcbme.edu", "STUDENT", secret, 3600).unwrap();

        let claims = verify_jwt(&token, secret).unwrap();
        assert_eq!(claims.sub, user_id.to_string());
        assert_eq!(claims.email, "student@medcbme.edu");
        assert_eq!(claims.role, "STUDENT");

        assert!(verify_jwt(&token, "wrong-jwt-secret").is_err());
    }
}
