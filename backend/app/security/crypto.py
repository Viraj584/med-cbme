"""AES-256-GCM envelope encryption for clinical diagnostic payloads and faculty notes."""

import base64
import binascii
import hashlib
import json
import os
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import get_settings

NONCE_SIZE = 12


def _resolve_aes_key(key: str | bytes | None = None) -> bytes:
    """Resolve a 32-byte AES-256 key from base64 config or safe SHA-256 fallback."""
    material = get_settings().APP_ENC_KEY if key is None else key
    if isinstance(material, bytes):
        if len(material) == 32:
            return material
        return hashlib.sha256(material).digest()

    cleaned = material.strip()
    try:
        decoded = base64.b64decode(cleaned, validate=True)
        if len(decoded) == 32:
            return decoded
    except (binascii.Error, ValueError):
        pass

    return hashlib.sha256(cleaned.encode("utf-8")).digest()


def sha256_hex(data: str | bytes) -> str:
    """Return lowercase SHA-256 hex digest of input text or bytes."""
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


def encrypt_text(text: str, aad: str, key: str | bytes | None = None) -> str:
    """Encrypt UTF-8 plaintext with AES-256-GCM and AAD, returning base64(nonce + ciphertext)."""
    if not isinstance(text, str):
        raise ValueError("Plaintext must be a string")
    aesgcm = AESGCM(_resolve_aes_key(key))
    nonce = os.urandom(NONCE_SIZE)
    ciphertext = aesgcm.encrypt(nonce, text.encode("utf-8"), aad.encode("utf-8"))
    return base64.b64encode(nonce + ciphertext).decode("ascii")


def decrypt_text(token: str, aad: str, key: str | bytes | None = None) -> str:
    """Decrypt base64(nonce + ciphertext) using AES-256-GCM and verify AAD."""
    if not token or not isinstance(token, str):
        raise ValueError("Encrypted token must be a non-empty string")
    try:
        raw = base64.b64decode(token, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("Malformed base64 encrypted payload") from exc

    # Minimum valid payload: 12-byte nonce + 16-byte GCM tag
    if len(raw) < NONCE_SIZE + 16:
        raise ValueError("Encrypted payload too short")

    nonce = raw[:NONCE_SIZE]
    ciphertext = raw[NONCE_SIZE:]
    aesgcm = AESGCM(_resolve_aes_key(key))
    try:
        plaintext = aesgcm.decrypt(nonce, ciphertext, aad.encode("utf-8"))
        return plaintext.decode("utf-8")
    except (InvalidTag, UnicodeDecodeError) as exc:
        raise ValueError("AES-GCM authentication failed: tampered ciphertext or wrong AAD") from exc


def encrypt_json(data: dict[str, Any], aad: str, key: str | bytes | None = None) -> str:
    """Serialize dictionary canonically and encrypt with AES-256-GCM."""
    if not isinstance(data, dict):
        raise ValueError("encrypt_json expects a dictionary")
    serialized = json.dumps(data, separators=(",", ":"), sort_keys=True, ensure_ascii=False)
    return encrypt_text(serialized, aad=aad, key=key)


def decrypt_json(token: str, aad: str, key: str | bytes | None = None) -> dict[str, Any]:
    """Decrypt AES-256-GCM token and deserialize JSON object."""
    plaintext = decrypt_text(token, aad=aad, key=key)
    try:
        parsed = json.loads(plaintext)
    except json.JSONDecodeError as exc:
        raise ValueError("Decrypted payload is not valid JSON") from exc
    if not isinstance(parsed, dict):
        raise ValueError("Decrypted JSON payload is not an object")
    return parsed
