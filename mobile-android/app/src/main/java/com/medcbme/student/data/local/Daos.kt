package com.medcbme.student.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
interface StudentProfileDao {
    @Query("SELECT * FROM student_profile LIMIT 1")
    fun observeProfile(): Flow<StudentProfileEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProfile(profile: StudentProfileEntity)

    @Query("DELETE FROM student_profile")
    suspend fun clear()
}

@Dao
interface AttendanceGateDao {
    @Query("SELECT * FROM attendance_gates ORDER BY blocksAllExams DESC, component ASC")
    fun observeAllGates(): Flow<List<AttendanceGateEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(gates: List<AttendanceGateEntity>)

    @Query("DELETE FROM attendance_gates")
    suspend fun clear()

    @Transaction
    suspend fun replaceAll(gates: List<AttendanceGateEntity>) {
        clear()
        insertAll(gates)
    }
}

@Dao
interface LogbookDao {
    @Query("SELECT * FROM logbook_entries ORDER BY updatedAtEpochMs DESC")
    fun observeAllEntries(): Flow<List<LogbookEntryEntity>>

    @Query("SELECT COUNT(*) FROM logbook_entries WHERE syncStatus IN ('PENDING_SYNC', 'SYNCING', 'FAILED')")
    fun observePendingCount(): Flow<Int>

    @Query("SELECT * FROM logbook_entries WHERE syncStatus IN ('PENDING_SYNC', 'FAILED') ORDER BY updatedAtEpochMs ASC")
    suspend fun getPendingEntries(): List<LogbookEntryEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: LogbookEntryEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(entries: List<LogbookEntryEntity>)

    @Query("UPDATE logbook_entries SET syncStatus = :syncStatus, syncError = :syncError, updatedAtEpochMs = :updatedAtEpochMs WHERE localId = :localId")
    suspend fun updateSyncState(
        localId: String,
        syncStatus: String,
        syncError: String?,
        updatedAtEpochMs: Long,
    )

    @Query("DELETE FROM logbook_entries")
    suspend fun clear()
}
