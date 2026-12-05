package com.medcbme.student.data.sync

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.medcbme.student.data.local.LogbookDao
import com.medcbme.student.data.model.LogbookSubmitRequest
import com.medcbme.student.data.remote.MedCbmeApi
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import retrofit2.HttpException
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * WorkManager worker that uploads queued offline bedside/FAP logbook entries from Room
 * whenever ward network connectivity returns.
 */
@HiltWorker
class LogbookSyncWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted params: WorkerParameters,
    private val api: MedCbmeApi,
    private val logbookDao: LogbookDao,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val pending = logbookDao.getPendingEntries()
        if (pending.isEmpty()) return Result.success()

        var shouldRetry = false
        for (entry in pending) {
            logbookDao.updateSyncState(
                localId = entry.localId,
                syncStatus = SYNC_STATUS_SYNCING,
                syncError = null,
                updatedAtEpochMs = System.currentTimeMillis(),
            )

            try {
                val synced = api.submitLogbook(
                    LogbookSubmitRequest(
                        clientEntryId = entry.localId,
                        caseCode = entry.caseCode,
                        branchCode = entry.branchCode,
                        entryType = entry.entryType,
                        title = entry.title,
                        patientSummary = entry.patientSummary,
                        clinicalFindings = entry.clinicalFindings,
                        aetcomReflection = entry.aetcomReflection,
                        recordedAt = entry.recordedAt,
                    ),
                )

                logbookDao.upsert(
                    entry.copy(
                        remoteId = synced.id,
                        submissionId = synced.submissionId,
                        payloadSha256 = synced.payloadSha256,
                        verdict = synced.verdict,
                        score = synced.score,
                        facultyName = synced.facultyName,
                        facultyPublicKey = synced.facultyPublicKey,
                        facultyEd25519Sig = synced.facultyEd25519Sig,
                        reviewedAt = synced.reviewedAt,
                        syncStatus = SYNC_STATUS_SYNCED,
                        syncError = null,
                        updatedAtEpochMs = System.currentTimeMillis(),
                    ),
                )
            } catch (ex: IOException) {
                shouldRetry = true
                logbookDao.updateSyncState(
                    localId = entry.localId,
                    syncStatus = SYNC_STATUS_FAILED,
                    syncError = "Offline — queued for ward reconnect",
                    updatedAtEpochMs = System.currentTimeMillis(),
                )
            } catch (ex: HttpException) {
                val code = ex.code()
                val transient = code == 401 || code == 429 || code >= 500
                if (transient) shouldRetry = true
                logbookDao.updateSyncState(
                    localId = entry.localId,
                    syncStatus = SYNC_STATUS_FAILED,
                    syncError = "Sync HTTP $code",
                    updatedAtEpochMs = System.currentTimeMillis(),
                )
            }
        }

        return if (shouldRetry) Result.retry() else Result.success()
    }

    companion object {
        const val WORK_NAME = "medcbme_logbook_sync"
        const val SYNC_STATUS_PENDING = "PENDING_SYNC"
        const val SYNC_STATUS_SYNCING = "SYNCING"
        const val SYNC_STATUS_SYNCED = "SYNCED"
        const val SYNC_STATUS_FAILED = "FAILED"

        fun enqueueOneTime(workManager: WorkManager) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = OneTimeWorkRequestBuilder<LogbookSyncWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .build()
            workManager.enqueueUniqueWork(
                WORK_NAME,
                ExistingWorkPolicy.APPEND_OR_REPLACE,
                request,
            )
        }
    }
}
