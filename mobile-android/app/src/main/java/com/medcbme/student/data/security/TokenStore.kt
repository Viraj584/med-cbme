package com.medcbme.student.data.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.nio.ByteBuffer
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject
import javax.inject.Singleton

private val Context.secureDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "medcbme_secure_prefs",
)

/**
 * Stores JWT access/refresh tokens, cached ETags, and trusted faculty Ed25519 public keys
 * in Jetpack DataStore, encrypted at rest via an Android Keystore AES-256-GCM key.
 */
@Singleton
class TokenStore @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val cryptoMutex = Mutex()

    private object Keys {
        val ACCESS_TOKEN = stringPreferencesKey("enc_access_token")
        val REFRESH_TOKEN = stringPreferencesKey("enc_refresh_token")
        val COLLEGE_ED25519_PUBKEY = stringPreferencesKey("college_ed25519_pubkey")
    }

    val accessTokenFlow: Flow<String?> = context.secureDataStore.data.map { prefs ->
        prefs[Keys.ACCESS_TOKEN]?.let { decryptSafely(it) }
    }

    suspend fun getAccessToken(): String? {
        val raw = context.secureDataStore.data.first()[Keys.ACCESS_TOKEN] ?: return null
        return decryptSafely(raw)
    }

    suspend fun getRefreshToken(): String? {
        val raw = context.secureDataStore.data.first()[Keys.REFRESH_TOKEN] ?: return null
        return decryptSafely(raw)
    }

    suspend fun saveTokens(accessToken: String, refreshToken: String?) {
        val encAccess = encrypt(accessToken)
        val encRefresh = refreshToken?.let { encrypt(it) }
        context.secureDataStore.edit { prefs ->
            prefs[Keys.ACCESS_TOKEN] = encAccess
            if (encRefresh != null) {
                prefs[Keys.REFRESH_TOKEN] = encRefresh
            }
        }
    }

    suspend fun saveCollegeEd25519PublicKey(encodedKey: String) {
        context.secureDataStore.edit { prefs ->
            prefs[Keys.COLLEGE_ED25519_PUBKEY] = encodedKey.trim()
        }
    }

    suspend fun getCollegeEd25519PublicKey(): String? {
        return context.secureDataStore.data.first()[Keys.COLLEGE_ED25519_PUBKEY]
    }

    suspend fun getETag(requestUrl: String): String? {
        val key = stringPreferencesKey("etag_${requestUrl.hashCode()}")
        return context.secureDataStore.data.first()[key]
    }

    suspend fun saveETag(requestUrl: String, etag: String) {
        val key = stringPreferencesKey("etag_${requestUrl.hashCode()}")
        context.secureDataStore.edit { prefs ->
            prefs[key] = etag
        }
    }

    suspend fun clear() {
        context.secureDataStore.edit { prefs ->
            prefs.remove(Keys.ACCESS_TOKEN)
            prefs.remove(Keys.REFRESH_TOKEN)
        }
    }

    private suspend fun encrypt(plaintext: String): String = cryptoMutex.withLock {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))

        val combined = ByteBuffer.allocate(4 + iv.size + ciphertext.size)
            .putInt(iv.size)
            .put(iv)
            .put(ciphertext)
            .array()
        Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private suspend fun decryptSafely(encoded: String): String? = cryptoMutex.withLock {
        runCatching {
            val raw = Base64.decode(encoded, Base64.NO_WRAP)
            val buffer = ByteBuffer.wrap(raw)
            val ivLength = buffer.int
            if (ivLength !in 12..16 || ivLength >= raw.size - 4) return@runCatching null
            val iv = ByteArray(ivLength)
            buffer.get(iv)
            val ciphertext = ByteArray(buffer.remaining())
            buffer.get(ciphertext)

            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        }.getOrNull()
    }

    private fun getOrCreateSecretKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(AES_KEY_BITS)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS = "medcbme_token_aes_key"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val AES_KEY_BITS = 256
        const val GCM_TAG_BITS = 128
    }
}
