package com.expensetracker.app.journal

import android.content.Context
import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.work.BackoffPolicy
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.CancellationException
import java.util.concurrent.TimeUnit

class JournalRefreshWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        if (HealthConnectClient.getSdkStatus(applicationContext) != HealthConnectClient.SDK_AVAILABLE) {
            Log.i(TAG, "Skipping background refresh because Health Connect is unavailable")
            return Result.success()
        }
        val client = HealthConnectClient.getOrCreate(applicationContext)
        val granted = try {
            client.permissionController.getGrantedPermissions()
        } catch (e: Exception) {
            Log.w(TAG, "Could not check Health Connect grants for background refresh", e)
            return Result.retry()
        }
        if (HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND !in granted) {
            Log.i(TAG, "Skipping background refresh; background-read permission is not granted")
            return Result.success()
        }
        if (JOURNAL_TYPES.values.none { HealthPermission.getReadPermission(it) in granted }) {
            Log.i(TAG, "Skipping background refresh; no Journal read permission is granted")
            return Result.success()
        }

        val repository = JournalRepository(applicationContext) { _, _ -> }
        return try {
            repository.refresh(null, null)
            Result.success()
        } catch (e: CancellationException) {
            throw e
        } catch (e: SecurityException) {
            Log.w(TAG, "Health Connect read access changed during background refresh", e)
            Result.success()
        } catch (e: Exception) {
            Log.e(TAG, "Journal background refresh failed; WorkManager will retry", e)
            Result.retry()
        } finally {
            repository.close()
        }
    }

    companion object {
        private const val TAG = "JournalRefresh"
        private const val WORK_NAME = "journal-periodic-refresh"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<JournalRefreshWorker>(15, TimeUnit.MINUTES)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request,
            )
        }
    }
}
