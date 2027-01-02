package com.expensetracker.app

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * Background worker that silently pushes the cached health snapshot even when the phone is locked.
 * Uses the long-lived revocable sync token (`alf_sync_...`) issued after the one-time Google Sign-In
 * so no UI popup is ever needed.
 */
class HealthSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences(HealthSyncPlugin.PREFS, Context.MODE_PRIVATE)
        val enabled = prefs.getBoolean(HealthSyncPlugin.KEY_ENABLED, false)
        val workerUrl = prefs.getString(HealthSyncPlugin.KEY_WORKER_URL, null)?.trim()?.trimEnd('/')
        val webClientId = prefs.getString(HealthSyncPlugin.KEY_CLIENT_ID, null)?.trim()
        val payload = prefs.getString(HealthSyncPlugin.KEY_PAYLOAD, null)
        val syncToken = prefs.getString(HealthSyncPlugin.KEY_SYNC_TOKEN, null)?.trim().orEmpty()

        if (!enabled || workerUrl.isNullOrEmpty() || webClientId.isNullOrEmpty() || payload.isNullOrEmpty()) {
            return Result.success()
        }

        return try {
            val token = if (syncToken.startsWith("alf_sync_")) {
                syncToken
            } else {
                // Legacy fallback before user signs in once on v2.73+.
                val credentialManager = CredentialManager.create(applicationContext)
                val option = GetGoogleIdOption.Builder()
                    .setFilterByAuthorizedAccounts(true)
                    .setAutoSelectEnabled(true)
                    .setServerClientId(webClientId)
                    .build()
                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(option)
                    .build()
                val result = credentialManager.getCredential(applicationContext, request)
                GoogleIdTokenCredential.createFrom(result.credential.data).idToken
            }

            val code = postSync(workerUrl, token, payload)
            if (code in 200..299) {
                prefs.edit().putLong(HealthSyncPlugin.KEY_LAST_SYNC_AT, System.currentTimeMillis()).apply()
                Result.success()
            } else if (code == 401 || code == 403) {
                if (token.startsWith("alf_sync_")) {
                    prefs.edit().remove(HealthSyncPlugin.KEY_SYNC_TOKEN).apply()
                }
                Result.failure()
            } else {
                Result.retry()
            }
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        suspend fun postSync(workerUrl: String, authToken: String, payloadJson: String): Int =
            withContext(Dispatchers.IO) {
                val conn = (URL("${workerUrl.trimEnd('/')}/api/sync").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    setRequestProperty("Authorization", "Bearer $authToken")
                }
                try {
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(payloadJson) }
                    conn.responseCode
                } finally {
                    conn.disconnect()
                }
            }
    }
}
