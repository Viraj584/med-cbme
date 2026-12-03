"""Obsidian-inspired security primitives (AES-256-GCM, Argon2id, Sessions, CSRF)."""

from app.security.crypto import decrypt_json, decrypt_text, encrypt_json, encrypt_text, sha256_hex
from app.security.passwords import hash_password, needs_rehash, verify_password
from app.security.sessions import (
    clear_auth_cookies,
    create_session,
    get_current_user,
    require_admin,
    revoke_session_by_token,
    set_auth_cookies,
    verify_csrf,
)

__all__ = [
    "encrypt_json",
    "decrypt_json",
    "encrypt_text",
    "decrypt_text",
    "sha256_hex",
    "hash_password",
    "verify_password",
    "needs_rehash",
    "create_session",
    "set_auth_cookies",
    "clear_auth_cookies",
    "revoke_session_by_token",
    "get_current_user",
    "require_admin",
    "verify_csrf",
]
