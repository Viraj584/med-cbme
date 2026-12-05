package com.medcbme.student.data.remote

import com.medcbme.student.data.model.AuthTokenResponse
import com.medcbme.student.data.model.LogbookEntryDto
import com.medcbme.student.data.model.LogbookSubmitRequest
import com.medcbme.student.data.model.LoginRequest
import com.medcbme.student.data.model.RefreshTokenRequest
import com.medcbme.student.data.model.StudentAcademicDto
import com.medcbme.student.data.model.StudentDashboardDto
import com.medcbme.student.data.security.TokenStore
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import javax.inject.Inject
import javax.inject.Provider
import javax.inject.Singleton

interface MedCbmeApi {
    @POST("api/v1/auth/login")
    suspend fun login(@Body request: LoginRequest): AuthTokenResponse

    @POST("api/v1/auth/refresh")
    suspend fun refreshToken(@Body request: RefreshTokenRequest): AuthTokenResponse

    @GET("api/v1/student/dashboard")
    suspend fun getDashboard(): retrofit2.Response<StudentDashboardDto>

    @GET("api/v1/student/academic")
    suspend fun getAcademicStatus(): StudentAcademicDto

    @GET("api/v1/student/logbooks")
    suspend fun getLogbooks(): List<LogbookEntryDto>

    @POST("api/v1/student/logbooks")
    suspend fun submitLogbook(@Body request: LogbookSubmitRequest): LogbookEntryDto
}

/**
 * Attaches `Authorization: Bearer <jwt>` to all non-auth API requests.
 */
@Singleton
class JwtAuthInterceptor @Inject constructor(
    private val tokenStore: TokenStore,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val path = original.url.encodedPath
        if (path.endsWith("/auth/login") || path.endsWith("/auth/refresh")) {
            return chain.proceed(original)
        }

        val token = runBlocking { tokenStore.getAccessToken() }
        val request = if (!token.isNullOrBlank()) {
            original.newBuilder()
                .header("Authorization", "Bearer $token")
                .build()
        } else {
            original
        }
        return chain.proceed(request)
    }
}

/**
 * Automatically refreshes expired access JWTs using the Android Keystore-protected refresh token
 * when the Rust gateway returns 401 Unauthorized.
 */
@Singleton
class JwtTokenAuthenticator @Inject constructor(
    private val tokenStore: TokenStore,
    private val apiProvider: Provider<MedCbmeApi>,
) : Authenticator {
    private val refreshMutex = Mutex()

    override fun authenticate(route: Route?, response: Response): Request? {
        if (responseCount(response) >= MAX_RETRY_ATTEMPTS) return null
        val path = response.request.url.encodedPath
        if (path.endsWith("/auth/login") || path.endsWith("/auth/refresh")) return null

        return runBlocking {
            refreshMutex.withLock {
                val currentToken = tokenStore.getAccessToken()
                val requestToken = response.request.header("Authorization")?.removePrefix("Bearer ")?.trim()
                if (!currentToken.isNullOrBlank() && currentToken != requestToken) {
                    return@withLock response.request.newBuilder()
                        .header("Authorization", "Bearer $currentToken")
                        .build()
                }

                val refresh = tokenStore.getRefreshToken() ?: return@withLock null
                val refreshed = runCatching {
                    apiProvider.get().refreshToken(RefreshTokenRequest(refresh))
                }.getOrNull() ?: run {
                    tokenStore.clear()
                    return@withLock null
                }

                tokenStore.saveTokens(
                    accessToken = refreshed.accessToken,
                    refreshToken = refreshed.refreshToken ?: refresh,
                )
                response.request.newBuilder()
                    .header("Authorization", "Bearer ${refreshed.accessToken}")
                    .build()
            }
        }
    }

    private fun responseCount(response: Response): Int {
        var count = 1
        var prior = response.priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        return count
    }

    private companion object {
        const val MAX_RETRY_ATTEMPTS = 2
    }
}

/**
 * Coordinates conditional GET requests with `ETag` / `If-None-Match` and ensures OkHttp's
 * disk cache can satisfy `304 Not Modified` responses transparently for Retrofit callers.
 */
@Singleton
class ETagCacheInterceptor @Inject constructor(
    private val tokenStore: TokenStore,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (!request.method.equals("GET", ignoreCase = true)) {
            return chain.proceed(request)
        }

        val urlKey = request.url.toString()
        val storedETag = runBlocking { tokenStore.getETag(urlKey) }
        val outgoing = if (!storedETag.isNullOrBlank() && request.header("If-None-Match") == null) {
            request.newBuilder()
                .header("If-None-Match", storedETag)
                .build()
        } else {
            request
        }

        val response = chain.proceed(outgoing)
        val responseETag = response.header("ETag")
        if (!responseETag.isNullOrBlank()) {
            runBlocking { tokenStore.saveETag(urlKey, responseETag) }
        }

        // Normalize Cache-Control when ETag is present so OkHttp disk cache handles 304 seamlessly.
        return if (!responseETag.isNullOrBlank() && response.header("Cache-Control").isNullOrBlank()) {
            response.newBuilder()
                .header("Cache-Control", "private, max-age=0, must-revalidate")
                .build()
        } else {
            response
        }
    }
}
