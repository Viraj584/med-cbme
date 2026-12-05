package com.medcbme.student.data.security

import android.util.Base64
import com.google.crypto.tink.subtle.Ed25519Verify
import java.security.GeneralSecurityException
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Local offline Ed25519 faculty sign-off signature verifier matching Rust's canonical payload:
 * `medcbme-signoff-v1|{submission_id}|{payload_sha256}|{verdict}|{score}|{reviewed_at}`
 * where `{score}` is formatted with 1 decimal place (`%.1f` in Locale.US).
 */
@Singleton
class Ed25519Verifier @Inject constructor() {

    sealed class VerificationStatus {
        data object Verified : VerificationStatus()
        data object Unverified : VerificationStatus()
        data class Invalid(val reason: String) : VerificationStatus()
    }

    fun canonicalPayload(
        submissionId: String,
        payloadSha256: String,
        verdict: String,
        score: Double,
        reviewedAt: String,
    ): String {
        val formattedScore = String.format(Locale.US, "%.1f", score)
        return "medcbme-signoff-v1|$submissionId|$payloadSha256|$verdict|$formattedScore|$reviewedAt"
    }

    fun verifySignOff(
        submissionId: String?,
        payloadSha256: String,
        verdict: String,
        score: Double,
        reviewedAt: String?,
        signatureEncoded: String?,
        publicKeyEncoded: String?,
    ): VerificationStatus {
        if (submissionId.isNullOrBlank() || signatureEncoded.isNullOrBlank() || reviewedAt.isNullOrBlank()) {
            return VerificationStatus.Unverified
        }
        if (publicKeyEncoded.isNullOrBlank()) {
            return VerificationStatus.Invalid("Missing faculty Ed25519 public key")
        }

        val rawPublicKey = decodeEd25519PublicKey(publicKeyEncoded)
            ?: return VerificationStatus.Invalid("Malformed Ed25519 public key")
        val rawSignature = decodeBytes(signatureEncoded, expectedLengths = setOf(64))
            ?: return VerificationStatus.Invalid("Malformed Ed25519 signature")

        val payloadBytes = canonicalPayload(
            submissionId = submissionId,
            payloadSha256 = payloadSha256,
            verdict = verdict,
            score = score,
            reviewedAt = reviewedAt,
        ).toByteArray(Charsets.UTF_8)

        return try {
            Ed25519Verify(rawPublicKey).verify(rawSignature, payloadBytes)
            VerificationStatus.Verified
        } catch (ex: GeneralSecurityException) {
            VerificationStatus.Invalid(ex.message ?: "Ed25519 signature mismatch")
        } catch (ex: IllegalArgumentException) {
            VerificationStatus.Invalid(ex.message ?: "Invalid Ed25519 key material")
        }
    }

    private fun decodeEd25519PublicKey(encoded: String): ByteArray? {
        val cleaned = encoded
            .replace("-----BEGIN PUBLIC KEY-----", "")
            .replace("-----END PUBLIC KEY-----", "")
            .replace("\\s".toRegex(), "")
        val decoded = decodeBytes(cleaned, expectedLengths = setOf(32, 44)) ?: return null
        return when (decoded.size) {
            32 -> decoded
            44 -> {
                // Strip standard ASN.1 X.509 SPKI Ed25519 prefix (302a300506032b6570032100) if present.
                val hasSpkiPrefix = decoded.copyOfRange(0, SPKI_PREFIX.size).contentEquals(SPKI_PREFIX)
                if (hasSpkiPrefix) decoded.copyOfRange(SPKI_PREFIX.size, 44) else null
            }
            else -> null
        }
    }

    private fun decodeBytes(input: String, expectedLengths: Set<Int>): ByteArray? {
        val trimmed = input.trim()
        if (trimmed.isEmpty()) return null

        // Attempt hex decode first if characters are strictly hex and length matches 2 * byteLen.
        val isHex = trimmed.length % 2 == 0 && trimmed.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }
        if (isHex && expectedLengths.contains(trimmed.length / 2)) {
            val bytes = ByteArray(trimmed.length / 2)
            for (i in bytes.indices) {
                val hi = Character.digit(trimmed[i * 2], 16)
                val lo = Character.digit(trimmed[i * 2 + 1], 16)
                if (hi < 0 || lo < 0) return null
                bytes[i] = ((hi shl 4) or lo).toByte()
            }
            return bytes
        }

        // Fall back to standard or URL-safe Base64.
        val standard = runCatching { Base64.decode(trimmed, Base64.DEFAULT) }.getOrNull()
        if (standard != null && expectedLengths.contains(standard.size)) return standard

        val urlSafe = runCatching { Base64.decode(trimmed, Base64.URL_SAFE or Base64.NO_PADDING) }.getOrNull()
        if (urlSafe != null && expectedLengths.contains(urlSafe.size)) return urlSafe

        return null
    }

    private companion object {
        val SPKI_PREFIX = byteArrayOf(
            0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
        )
    }
}
