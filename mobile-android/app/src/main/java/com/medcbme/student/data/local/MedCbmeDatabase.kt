package com.medcbme.student.data.local

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [
        LogbookEntryEntity::class,
        AttendanceGateEntity::class,
        StudentProfileEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class MedCbmeDatabase : RoomDatabase() {
    abstract fun studentProfileDao(): StudentProfileDao
    abstract fun attendanceGateDao(): AttendanceGateDao
    abstract fun logbookDao(): LogbookDao
}
