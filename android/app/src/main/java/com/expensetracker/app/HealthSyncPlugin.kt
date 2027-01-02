package com.expensetracker.app

import android.content.Context
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import androidx.credentials.exceptions.NoCredentialException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/**
 * Capacitor bridge for Google Sign-In (Android Credential Manager) and syncing
 * Alifebook health summaries to the user's Cloudflare health-mcp Worker.
 */
@CapacitorPlugin(name = "HealthSync")
class HealthSyncPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private fun prefs() = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @PluginMethod
    fun signIn(call: PluginCall) {
        val webClientId = call.getString("webClientId")?.trim().orEmpty()
        if (webClientId.isEmpty()) {
            call.reject("Missing Google Web Client ID")
            return
        }
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("No active Android activity")
            return
        }
        scope.launch {
            try {
                val credentialManager = CredentialManager.create(currentActivity)
                // Use the explicit Sign in with Google button flow first so it always opens
                // the account picker (no silent One Tap cooldown / "No credentials available").
                val signInOption = GetSignInWithGoogleOption.Builder(webClientId).build()
                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(signInOption)
                    .build()
                val result = credentialManager.getCredential(currentActivity, request)
                val googleCred = GoogleIdTokenCredential.createFrom(result.credential.data)
                val email = googleCred.id
                prefs().edit()
                    .putString(KEY_CLIENT_ID, webClientId)
                    .putString(KEY_EMAIL, email)
                    .apply()
                call.resolve(
                    JSObject()
                        .put("idToken", googleCred.idToken)
                        .put("email", email)
                        .put("displayName", googleCred.displayName ?: ""),
                )
            } catch (e: NoCredentialException) {
                call.reject(
                    "No Google account available. Check Google Cloud Console: package com.opendots.lifebook, APK SHA-1 fingerprint on the Android OAuth Client ID, and your Gmail under Test users.",
                )
            } catch (e: Exception) {
                call.reject(e.message ?: "Google Sign-In failed")
            }
        }
    }

    @PluginMethod
    fun signOut(call: PluginCall) {
        scope.launch {
            try {
                val credentialManager = CredentialManager.create(context)
                credentialManager.clearCredentialState(ClearCredentialStateRequest())
            } catch (_: Exception) {
                // Clearing local state even if Credential Manager returns an error.
            }
            prefs().edit()
                .putBoolean(KEY_ENABLED, false)
                .remove(KEY_EMAIL)
                .remove(KEY_PAYLOAD)
                .apply()
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
            call.resolve(JSObject().put("ok", true))
        }
    }

    @PluginMethod
    fun savePayload(call: PluginCall) {
        val payload = call.getString("payload").orEmpty()
        val workerUrl = call.getString("workerUrl")?.trim()?.trimEnd('/').orEmpty()
        val webClientId = call.getString("webClientId")?.trim().orEmpty()
        prefs().edit().apply {
            if (payload.isNotEmpty()) putString(KEY_PAYLOAD, payload)
            if (workerUrl.isNotEmpty()) putString(KEY_WORKER_URL, workerUrl)
            if (webClientId.isNotEmpty()) putString(KEY_CLIENT_ID, webClientId)
        }.apply()
        call.resolve(JSObject().put("ok", true))
    }

    @PluginMethod
    fun syncNow(call: PluginCall) {
        val workerUrl = call.getString("workerUrl")?.trim()?.trimEnd('/').orEmpty()
        val webClientId = call.getString("webClientId")?.trim().orEmpty()
        val payload = call.getString("payload").orEmpty()
        var idToken = call.getString("idToken")?.trim().orEmpty()

        if (workerUrl.isEmpty() || webClientId.isEmpty() || payload.isEmpty()) {
            call.reject("Missing workerUrl, webClientId, or payload")
            return
        }

        prefs().edit()
            .putString(KEY_WORKER_URL, workerUrl)
            .putString(KEY_CLIENT_ID, webClientId)
            .putString(KEY_PAYLOAD, payload)
            .apply()

        scope.launch(Dispatchers.IO) {
            try {
                if (idToken.isEmpty()) {
                    val credentialManager = CredentialManager.create(context)
                    val option = GetGoogleIdOption.Builder()
                        .setFilterByAuthorizedAccounts(true)
                        .setAutoSelectEnabled(true)
                        .setServerClientId(webClientId)
                        .build()
                    val request = GetCredentialRequest.Builder()
                        .addCredentialOption(option)
                        .build()
                    val result = credentialManager.getCredential(context, request)
                    idToken = GoogleIdTokenCredential.createFrom(result.credential.data).idToken
                }

                val conn = (URL("$workerUrl/api/sync").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    setRequestProperty("Authorization", "Bearer $idToken")
                }
                val code: Int
                val body: String
                try {
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(payload) }
                    code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    body = stream?.let { s -> BufferedReader(InputStreamReader(s, Charsets.UTF_8)).use { it.readText() } }.orEmpty()
                } finally {
                    conn.disconnect()
                }

                if (code !in 200..299) {
                    call.reject("Sync failed (HTTP $code): $body")
                    return@launch
                }

                val now = System.currentTimeMillis()
                prefs().edit().putLong(KEY_LAST_SYNC_AT, now).apply()
                val parsed = runCatching { JSONObject(body) }.getOrNull()
                call.resolve(
                    JSObject()
                        .put("ok", true)
                        .put("synced", parsed?.optInt("synced", 0) ?: 0)
                        .put("workouts", parsed?.optInt("workouts", 0) ?: 0)
                        .put("meals", parsed?.optInt("meals", 0) ?: 0)
                        .put("labs", parsed?.optInt("labs", 0) ?: 0)
                        .put("bodyScans", parsed?.optInt("bodyScans", 0) ?: 0)
                        .put("email", parsed?.optString("email", "") ?: "")
                        .put("syncedAt", now),
                )
            } catch (e: Exception) {
                call.reject(e.message ?: "Sync failed")
            }
        }
    }

    @PluginMethod
    fun pullNow(call: PluginCall) {
        val workerUrl = call.getString("workerUrl")?.trim()?.trimEnd('/').orEmpty()
        val webClientId = call.getString("webClientId")?.trim().orEmpty()
        val since = call.getString("since")?.trim().orEmpty()
        var idToken = call.getString("idToken")?.trim().orEmpty()

        if (workerUrl.isEmpty() || webClientId.isEmpty()) {
            call.reject("Missing workerUrl or webClientId")
            return
        }

        scope.launch(Dispatchers.IO) {
            try {
                if (idToken.isEmpty()) {
                    val credentialManager = CredentialManager.create(context)
                    val option = GetGoogleIdOption.Builder()
                        .setFilterByAuthorizedAccounts(true)
                        .setAutoSelectEnabled(true)
                        .setServerClientId(webClientId)
                        .build()
                    val request = GetCredentialRequest.Builder()
                        .addCredentialOption(option)
                        .build()
                    val result = credentialManager.getCredential(context, request)
                    idToken = GoogleIdTokenCredential.createFrom(result.credential.data).idToken
                }

                val query = if (since.isNotEmpty()) {
                    "?since=${URLEncoder.encode(since, "UTF-8")}"
                } else {
                    ""
                }
                val conn = (URL("$workerUrl/api/pull$query").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    setRequestProperty("Authorization", "Bearer $idToken")
                }
                val code: Int
                val body: String
                try {
                    code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    body = stream?.let { s -> BufferedReader(InputStreamReader(s, Charsets.UTF_8)).use { it.readText() } }.orEmpty()
                } finally {
                    conn.disconnect()
                }

                if (code !in 200..299) {
                    call.reject("Pull failed (HTTP $code): $body")
                    return@launch
                }

                call.resolve(JSObject().put("ok", true).put("raw", body))
            } catch (e: Exception) {
                call.reject(e.message ?: "Pull failed")
            }
        }
    }

    @PluginMethod
    fun schedulePeriodicSync(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        val workerUrl = call.getString("workerUrl")?.trim()?.trimEnd('/').orEmpty()
        val webClientId = call.getString("webClientId")?.trim().orEmpty()
        prefs().edit()
            .putBoolean(KEY_ENABLED, enabled)
            .apply {
                if (workerUrl.isNotEmpty()) putString(KEY_WORKER_URL, workerUrl)
                if (webClientId.isNotEmpty()) putString(KEY_CLIENT_ID, webClientId)
            }
            .apply()

        val wm = WorkManager.getInstance(context)
        if (!enabled) {
            wm.cancelUniqueWork(WORK_NAME)
            call.resolve(JSObject().put("ok", true).put("enabled", false))
            return
        }

        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val req = PeriodicWorkRequestBuilder<HealthSyncWorker>(6, TimeUnit.HOURS)
            .setConstraints(constraints)
            .build()
        wm.enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.UPDATE, req)
        call.resolve(JSObject().put("ok", true).put("enabled", true))
    }

    companion object {
        const val PREFS = "alifebook_health_mcp_sync"
        const val KEY_ENABLED = "enabled"
        const val KEY_WORKER_URL = "worker_url"
        const val KEY_CLIENT_ID = "client_id"
        const val KEY_EMAIL = "email"
        const val KEY_PAYLOAD = "payload"
        const val KEY_LAST_SYNC_AT = "last_sync_at"
        private const val WORK_NAME = "health_mcp_periodic_sync"
    }
}
