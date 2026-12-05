package com.medcbme.student.di

import android.content.Context
import androidx.room.Room
import androidx.work.WorkManager
import com.medcbme.student.BuildConfig
import com.medcbme.student.data.local.AttendanceGateDao
import com.medcbme.student.data.local.LogbookDao
import com.medcbme.student.data.local.MedCbmeDatabase
import com.medcbme.student.data.local.StudentProfileDao
import com.medcbme.student.data.remote.ETagCacheInterceptor
import com.medcbme.student.data.remote.JwtAuthInterceptor
import com.medcbme.student.data.remote.JwtTokenAuthenticator
import com.medcbme.student.data.remote.MedCbmeApi
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import okhttp3.Cache
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.File
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    @Provides
    @Singleton
    fun provideJson(): Json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
        encodeDefaults = true
    }

    @Provides
    @Singleton
    fun provideOkHttpClient(
        @ApplicationContext context: Context,
        jwtAuthInterceptor: JwtAuthInterceptor,
        jwtTokenAuthenticator: JwtTokenAuthenticator,
        eTagCacheInterceptor: ETagCacheInterceptor,
    ): OkHttpClient {
        val cacheDir = File(context.cacheDir, "medcbme_http_cache")
        val logging = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BASIC
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
        }
        return OkHttpClient.Builder()
            .cache(Cache(cacheDir, 10L * 1024L * 1024L))
            .addInterceptor(jwtAuthInterceptor)
            .addInterceptor(eTagCacheInterceptor)
            .addInterceptor(logging)
            .authenticator(jwtTokenAuthenticator)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .writeTimeout(25, TimeUnit.SECONDS)
            .build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(
        okHttpClient: OkHttpClient,
        json: Json,
    ): Retrofit {
        val contentType = "application/json".toMediaType()
        return Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(okHttpClient)
            .addConverterFactory(json.asConverterFactory(contentType))
            .build()
    }

    @Provides
    @Singleton
    fun provideMedCbmeApi(retrofit: Retrofit): MedCbmeApi =
        retrofit.create(MedCbmeApi::class.java)

    @Provides
    @Singleton
    fun provideDatabase(
        @ApplicationContext context: Context,
    ): MedCbmeDatabase = Room.databaseBuilder(
        context,
        MedCbmeDatabase::class.java,
        "medcbme_student.db",
    )
        .fallbackToDestructiveMigration()
        .build()

    @Provides
    fun provideStudentProfileDao(db: MedCbmeDatabase): StudentProfileDao = db.studentProfileDao()

    @Provides
    fun provideAttendanceGateDao(db: MedCbmeDatabase): AttendanceGateDao = db.attendanceGateDao()

    @Provides
    fun provideLogbookDao(db: MedCbmeDatabase): LogbookDao = db.logbookDao()

    @Provides
    @Singleton
    fun provideWorkManager(
        @ApplicationContext context: Context,
    ): WorkManager = WorkManager.getInstance(context)
}
