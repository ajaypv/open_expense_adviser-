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
 * Periodically refreshes the user's Google ID token via Credential Manager and pushes
 * the latest cached daily health payload to the Cloudflare health-mcp Worker.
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

        if (!enabled || workerUrl.isNullOrEmpty() || webClientId.isNullOrEmpty() || payload.isNullOrEmpty()) {
            return Result.success()
        }

        return try {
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
            val token = GoogleIdTokenCredential.createFrom(result.credential.data).idToken

            val code = postSync(workerUrl, token, payload)
            if (code in 200..299) {
                prefs.edit().putLong(HealthSyncPlugin.KEY_LAST_SYNC_AT, System.currentTimeMillis()).apply()
                Result.success()
            } else if (code == 401 || code == 403) {
                Result.failure()
            } else {
                Result.retry()
            }
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        suspend fun postSync(workerUrl: String, idToken: String, payloadJson: String): Int =
            withContext(Dispatchers.IO) {
                val conn = (URL("${workerUrl.trimEnd('/')}/api/sync").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    setRequestProperty("Authorization", "Bearer $idToken")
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
