package com.expensetracker.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.UUID

/**
 * Implements OpenAI's Sign in with ChatGPT (Open-Source Plan Usage) flow on Android:
 * - Zero backend / zero client secret.
 * - Dynamic registration via `client_id=dynamic_agent_client` on first sign-in.
 * - Persistent `ext_agent_host_id` (`urn:uuid:...`) per installation.
 * - Temporary loopback listener on `http://127.0.0.1:<free-port>/auth/callback`.
 * - Chrome Custom Tabs + PKCE (`S256`).
 */
@CapacitorPlugin(name = "ChatGptAuth")
class ChatGptAuthPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    @Volatile private var activeSocket: ServerSocket? = null

    private fun prefs() = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun hostId(): String {
        val existing = prefs().getString(KEY_HOST_ID, null)
        if (!existing.isNullOrBlank()) return existing
        val created = "urn:uuid:${UUID.randomUUID()}"
        prefs().edit().putString(KEY_HOST_ID, created).apply()
        return created
    }

    private fun randomUrlSafe(bytes: Int): String {
        val buf = ByteArray(bytes)
        SecureRandom().nextBytes(buf)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(buf)
    }

    private fun pkceChallenge(verifier: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
        return Base64.getUrlEncoder().withoutPadding().encodeToString(digest)
    }

    private fun parseQuery(query: String?): Map<String, String> {
        if (query.isNullOrBlank()) return emptyMap()
        return query.split("&").mapNotNull { pair ->
            val idx = pair.indexOf("=")
            if (idx <= 0) return@mapNotNull null
            val k = URLDecoder.decode(pair.substring(0, idx), "UTF-8")
            val v = URLDecoder.decode(pair.substring(idx + 1), "UTF-8")
            k to v
        }.toMap()
    }

    private fun writeHtmlResponse(socket: java.net.Socket, title: String, message: String) {
        val html = """
            <!doctype html>
            <html><head><meta name="viewport" content="width=device-width,initial-scale=1"/>
            <title>$title</title>
            <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#fafafa;font-family:system-ui,sans-serif;padding:20px;text-align:center}
            .card{max-width:360px;background:#18181b;border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:24px}
            p{color:#a1a1aa;font-size:14px;line-height:1.5}</style></head>
            <body><div class="card"><h2>$title</h2><p>$message</p></div></body></html>
        """.trimIndent()
        val body = html.toByteArray(Charsets.UTF_8)
        val header = ("HTTP/1.1 200 OK\r\n" +
            "Content-Type: text/html; charset=utf-8\r\n" +
            "Content-Length: ${body.size}\r\n" +
            "Connection: close\r\n\r\n").toByteArray(Charsets.UTF_8)
        socket.getOutputStream().use { out ->
            out.write(header)
            out.write(body)
            out.flush()
        }
    }

    private data class TokenResponse(val json: JSONObject, val requestId: String?)

    private fun postFormToken(params: Map<String, String>): TokenResponse {
        val bodyBytes = params.entries.joinToString("&") { (k, v) ->
            "${URLEncoder.encode(k, "UTF-8")}=${URLEncoder.encode(v, "UTF-8")}"
        }.toByteArray(Charsets.UTF_8)
        val conn = (URL(TOKEN_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 20_000
            doOutput = true
            useCaches = false
            setFixedLengthStreamingMode(bodyBytes.size)
            setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            setRequestProperty("Accept", "application/json")
        }
        return try {
            conn.outputStream.use { it.write(bodyBytes); it.flush() }
            val code = conn.responseCode
            val reqId = conn.getHeaderField("x-request-id") ?: conn.getHeaderField("cf-ray")
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let { s -> BufferedReader(InputStreamReader(s, Charsets.UTF_8)).use { it.readText() } }.orEmpty()
            if (code !in 200..299) {
                val reqPart = if (reqId != null) ", req $reqId" else ""
                throw IllegalStateException("Token exchange failed (HTTP $code$reqPart): $text")
            }
            TokenResponse(JSONObject(text), reqId)
        } finally {
            conn.disconnect()
        }
    }

    private fun saveTokenPayload(json: JSONObject, fallbackClientId: String): JSObject {
        val accessToken = json.optString("access_token", "")
        val refreshToken = json.optString("refresh_token", prefs().getString(KEY_REFRESH, "") ?: "")
        val expiresInSec = json.optLong("expires_in", 3600L)
        val expiresAt = System.currentTimeMillis() + expiresInSec * 1000L
        val clientId = json.optString("client_id", fallbackClientId).ifBlank { fallbackClientId }
        val email = extractEmailFromJwt(json.optString("id_token", "")) ?: prefs().getString(KEY_EMAIL, "") ?: ""

        prefs().edit()
            .putString(KEY_ACCESS, accessToken)
            .putString(KEY_REFRESH, refreshToken)
            .putLong(KEY_EXPIRES_AT, expiresAt)
            .putString(KEY_CLIENT_ID, clientId)
            .putString(KEY_EMAIL, email)
            .apply()

        return JSObject()
            .put("connected", accessToken.isNotBlank())
            .put("accessToken", accessToken)
            .put("expiresAt", expiresAt)
            .put("clientId", clientId)
            .put("email", email)
    }

    private fun extractEmailFromJwt(jwt: String): String? {
        return try {
            val parts = jwt.split(".")
            if (parts.size < 2) return null
            val payload = String(Base64.getUrlDecoder().decode(parts[1]), Charsets.UTF_8)
            val json = JSONObject(payload)
            json.optString("email", "").ifBlank { null }
        } catch (_: Exception) {
            null
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val p = prefs()
        val access = p.getString(KEY_ACCESS, "") ?: ""
        val refresh = p.getString(KEY_REFRESH, "") ?: ""
        call.resolve(
            JSObject()
                .put("connected", access.isNotBlank() || refresh.isNotBlank())
                .put("email", p.getString(KEY_EMAIL, "") ?: "")
                .put("expiresAt", p.getLong(KEY_EXPIRES_AT, 0L))
                .put("clientId", p.getString(KEY_CLIENT_ID, "") ?: ""),
        )
    }

    @PluginMethod
    fun signIn(call: PluginCall) {
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("No active Android activity")
            return
        }

        // Close any previous abandoned listener.
        runCatching { activeSocket?.close() }
        activeSocket = null

        scope.launch {
            var server: ServerSocket? = null
            try {
                server = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
                server.soTimeout = 180_000 // 3 minutes to finish sign-in
                activeSocket = server
                val port = server.localPort
                val redirectUri = "http://127.0.0.1:$port/auth/callback"
                val verifier = randomUrlSafe(32)
                val challenge = pkceChallenge(verifier)
                val state = randomUrlSafe(24)
                val nonce = randomUrlSafe(16)
                val savedClient = prefs().getString(KEY_CLIENT_ID, null)?.takeIf { it.isNotBlank() && it != DYNAMIC_CLIENT_ID }
                val isNewRegistration = savedClient == null
                val initialClientId = savedClient ?: DYNAMIC_CLIENT_ID
                val startedAtMs = System.currentTimeMillis()

                val authBuilder = Uri.parse(AUTHORIZE_URL).buildUpon()
                    .appendQueryParameter("response_type", "code")
                    .appendQueryParameter("client_id", initialClientId)
                    .appendQueryParameter("redirect_uri", redirectUri)
                    .appendQueryParameter("scope", SCOPES)
                    .appendQueryParameter("resource", RESOURCE)
                    .appendQueryParameter("code_challenge", challenge)
                    .appendQueryParameter("code_challenge_method", "S256")
                    .appendQueryParameter("state", state)
                    .appendQueryParameter("nonce", nonce)
                    .appendQueryParameter("ext_agent_host_id", hostId())
                // Per OpenAI SIWC docs, include agent_name_hint ONLY on initial dynamic registration.
                if (isNewRegistration) {
                    authBuilder.appendQueryParameter("agent_name_hint", AGENT_NAME_HINT)
                }
                val authUri = authBuilder.build()

                launch(Dispatchers.Main) {
                    val customTabs = CustomTabsIntent.Builder().build()
                    customTabs.launchUrl(currentActivity, authUri)
                }

                // Wait for OpenAI's loopback callback.
                var code: String? = null
                var issuedClientId: String? = null
                var errorDesc: String? = null
                var callbackSocket: java.net.Socket? = null

                while (true) {
                    val client = server.accept()
                    val reader = BufferedReader(InputStreamReader(client.getInputStream(), Charsets.UTF_8))
                    val requestLine = reader.readLine().orEmpty()
                    // Drain HTTP request headers cleanly so Chrome does not reset or retry the socket.
                    while (true) {
                        val headerLine = reader.readLine() ?: break
                        if (headerLine.isEmpty()) break
                    }
                    val parts = requestLine.split(" ")
                    val method = parts.getOrNull(0).orEmpty()
                    val rawTarget = parts.getOrNull(1).orEmpty()
                    val targetUri = Uri.parse("http://127.0.0.1:$port$rawTarget")

                    // Match OpenAI's official devkit: ignore non-GET (e.g. HEAD/OPTIONS) and non-callback paths.
                    if (method != "GET" || targetUri.path != "/auth/callback") {
                        client.close()
                        continue
                    }

                    val q = parseQuery(targetUri.encodedQuery)
                    if (q["error"] != null) {
                        errorDesc = q["error_description"] ?: q["error"]
                        writeHtmlResponse(client, "Sign-in cancelled", "Return to Alifebook to try again.")
                        client.close()
                    } else if (q["state"] != state) {
                        errorDesc = "Invalid OAuth state received"
                        writeHtmlResponse(client, "Security check failed", "Please return to Alifebook and try signing in again.")
                        client.close()
                    } else {
                        val returnedClient = q["client_id"]?.takeIf { it.isNotBlank() && it != DYNAMIC_CLIENT_ID }
                        if (isNewRegistration && returnedClient == null) {
                            errorDesc = "Registration incomplete: missing issued client_id"
                            writeHtmlResponse(client, "Registration incomplete", errorDesc)
                            client.close()
                        } else if (!isNewRegistration && returnedClient != null && returnedClient != initialClientId) {
                            errorDesc = "Client ID mismatch on reauthorization"
                            writeHtmlResponse(client, "Security check failed", errorDesc)
                            client.close()
                        } else {
                            code = q["code"]
                            issuedClientId = returnedClient ?: initialClientId
                            // Retain issued client_id per OpenAI SIWC docs BEFORE exchanging the code.
                            if (issuedClientId != DYNAMIC_CLIENT_ID) {
                                prefs().edit().putString(KEY_CLIENT_ID, issuedClientId).apply()
                            }
                            // Keep the socket open until token exchange succeeds or fails.
                            callbackSocket = client
                        }
                    }
                    break
                }

                if (errorDesc != null) {
                    call.reject(errorDesc)
                    return@launch
                }
                if (code.isNullOrBlank()) {
                    callbackSocket?.let { s ->
                        runCatching { writeHtmlResponse(s, "Missing code", "Return to Alifebook and try again.") }
                        runCatching { s.close() }
                    }
                    call.reject("Missing authorization code")
                    return@launch
                }

                val finalClientId = issuedClientId ?: initialClientId
                val elapsedSec = (System.currentTimeMillis() - startedAtMs) / 1000L
                val tokenResp = try {
                    postFormToken(
                        linkedMapOf(
                            "grant_type" to "authorization_code",
                            "client_id" to finalClientId,
                            "code" to code,
                            "code_verifier" to verifier,
                            "redirect_uri" to redirectUri,
                            "resource" to RESOURCE,
                        ),
                    )
                } catch (tokenErr: Exception) {
                    val diag = "init=$initialClientId final=$finalClientId port=$port dt=${elapsedSec}s vLen=${verifier.length} cLen=${challenge.length} codeLen=${code.length} new=$isNewRegistration"
                    val msg = "${tokenErr.message ?: "Token exchange failed"} [$diag]"
                    callbackSocket?.let { s ->
                        runCatching {
                            writeHtmlResponse(s, "Could not finish linking", msg.take(400))
                        }
                        runCatching { s.close() }
                    }
                    call.reject(msg)
                    return@launch
                }

                val payload = saveTokenPayload(tokenResp.json, finalClientId)
                notifyListeners("statusChanged", payload)

                callbackSocket?.let { s ->
                    runCatching {
                        writeHtmlResponse(
                            s,
                            "Connected to Alifebook",
                            "Your ChatGPT plan is linked. Returning to Alifebook…",
                        )
                    }
                    runCatching { s.close() }
                }

                // Bring Alifebook back to the foreground over the Custom Tab.
                launch(Dispatchers.Main) {
                    runCatching {
                        val back = Intent(currentActivity, MainActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        }
                        currentActivity.startActivity(back)
                    }
                }

                call.resolve(payload)
            } catch (e: Exception) {
                call.reject(e.message ?: "ChatGPT sign-in failed")
            } finally {
                runCatching { server?.close() }
                if (activeSocket === server) activeSocket = null
            }
        }
    }

    @PluginMethod
    fun getAccessToken(call: PluginCall) {
        val p = prefs()
        val access = p.getString(KEY_ACCESS, "") ?: ""
        val refresh = p.getString(KEY_REFRESH, "") ?: ""
        val expiresAt = p.getLong(KEY_EXPIRES_AT, 0L)
        val clientId = p.getString(KEY_CLIENT_ID, DYNAMIC_CLIENT_ID) ?: DYNAMIC_CLIENT_ID

        if (access.isNotBlank() && expiresAt - System.currentTimeMillis() > 60_000L) {
            call.resolve(JSObject().put("accessToken", access).put("expiresAt", expiresAt))
            return
        }
        if (refresh.isBlank()) {
            call.reject("ChatGPT session expired. Please sign in again.")
            return
        }

        scope.launch {
            try {
                val tokenResp = postFormToken(
                    mapOf(
                        "grant_type" to "refresh_token",
                        "refresh_token" to refresh,
                        "client_id" to clientId,
                        "resource" to RESOURCE,
                    ),
                )
                call.resolve(saveTokenPayload(tokenResp.json, clientId))
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not refresh ChatGPT token")
            }
        }
    }

    @PluginMethod
    fun signOut(call: PluginCall) {
        runCatching { activeSocket?.close() }
        activeSocket = null
        prefs().edit()
            .remove(KEY_ACCESS)
            .remove(KEY_REFRESH)
            .remove(KEY_EXPIRES_AT)
            .remove(KEY_EMAIL)
            .apply()
        call.resolve(JSObject().put("ok", true))
    }

    companion object {
        const val PREFS = "alifebook_chatgpt_siwc"
        private const val KEY_HOST_ID = "ext_agent_host_id"
        private const val KEY_CLIENT_ID = "client_id"
        private const val KEY_ACCESS = "access_token"
        private const val KEY_REFRESH = "refresh_token"
        private const val KEY_EXPIRES_AT = "expires_at"
        private const val KEY_EMAIL = "email"

        private const val AUTHORIZE_URL = "https://auth.openai.com/api/accounts/authorize"
        private const val TOKEN_URL = "https://auth.openai.com/api/accounts/oauth/token"
        private const val DYNAMIC_CLIENT_ID = "dynamic_agent_client"
        private const val RESOURCE = "https://api.openai.com/v1"
        private const val SCOPES = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"
        private const val AGENT_NAME_HINT = "Alifebook"
    }
}
