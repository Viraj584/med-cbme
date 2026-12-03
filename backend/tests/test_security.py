"""Tests for AES-256-GCM encryption and Argon2id password hashing."""

import base64
import pytest

from app.security.crypto import decrypt_json, decrypt_text, encrypt_json, encrypt_text
from app.security.passwords import hash_password, needs_rehash, verify_password


def test_aes_gcm_json_round_trip_and_random_nonce():
    payload = {
        "primary_diagnosis": "Severe Pre-eclampsia with HELLP Syndrome",
        "red_flags_identified": ["Imminent eclampsia", "DIC"],
    }
    aad = "submission:3:1"

    token1 = encrypt_json(payload, aad=aad)
    token2 = encrypt_json(payload, aad=aad)

    assert token1 != token2
    assert decrypt_json(token1, aad=aad) == payload
    assert decrypt_json(token2, aad=aad) == payload


def test_aes_gcm_tamper_and_wrong_aad_rejected():
    aad = "submission:4:2"
    token = encrypt_text("Ruptured Ectopic Pregnancy", aad=aad)

    assert decrypt_text(token, aad=aad) == "Ruptured Ectopic Pregnancy"

    with pytest.raises(ValueError):
        decrypt_text(token, aad="submission:4:999")

    raw = bytearray(base64.b64decode(token))
    raw[-1] ^= 0xFF
    tampered = base64.b64encode(bytes(raw)).decode("ascii")
    with pytest.raises(ValueError):
        decrypt_text(tampered, aad=aad)


def test_aes_gcm_key_derivation_fallback():
    token = encrypt_json({"note": "Confidential clinical remark"}, aad="faculty_note:1", key="custom-passphrase")
    assert decrypt_json(token, aad="faculty_note:1", key="custom-passphrase") == {
        "note": "Confidential clinical remark"
    }
    with pytest.raises(ValueError):
        decrypt_json(token, aad="faculty_note:1", key="wrong-passphrase")


def test_argon2id_obsidian_parameters_and_verify():
    pw = "MedCBME@2026"
    digest = hash_password(pw)

    assert digest.startswith("$argon2id$v=19$m=19456,t=2,p=1$")
    assert verify_password(pw, digest) is True
    assert verify_password("WrongPassword!", digest) is False
    assert needs_rehash(digest) is False
