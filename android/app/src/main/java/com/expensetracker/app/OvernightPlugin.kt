package com.expensetracker.app

import androidx.work.WorkManager
import com.expensetracker.app.overnight.DocPages
import com.expensetracker.app.overnight.EngineBusy
import com.expensetracker.app.overnight.ModelDownloadWorker
import com.expensetracker.app.overnight.OvernightEngine
import com.expensetracker.app.overnight.OvernightRunWorker
import com.expensetracker.app.overnight.OvernightStore
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * The bridge to the overnight insights beta (see overnight/): the web side shows the settings and the morning feed; the phone checks itself, downloads
 * the model and runs it. Every method refuses on a phone that does not meet the requirements, whatever the web side asks.
 */
@CapacitorPlugin(name = "OvernightInsights")
class OvernightPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val chats = HashMap<String, Job>()

    private fun refuseUnsupported(call: PluginCall): Boolean {
        if (OvernightStore.device(context).supported) return false
        call.reject("This phone does not meet the requirements for overnight insights.", "OVERNIGHT_UNSUPPORTED")
        return true
    }

    /** What the phone has against what the feature needs, so the web side can show both and switch itself off when short. */
    @PluginMethod
    fun device(call: PluginCall) {
        val d = OvernightStore.device(context)
        call.resolve(
            JSObject()
                .put("ramGb", d.ramGb)
                .put("minRamGb", OvernightStore.MIN_RAM_GB)
                .put("recommendedRamGb", OvernightStore.RECOMMENDED_RAM_GB)
                .put("freeStorageGb", Math.round(d.freeBytes / 1e8) / 10.0)
                .put("needStorageGb", Math.round(OvernightStore.NEED_STORAGE_BYTES / 1e8) / 10.0)
                .put("modelGb", Math.round(OvernightStore.MODEL_BYTES / 1e8) / 10.0)
                .put("arm64", d.arm64)
                .put("supported", d.supported)
                .put("reasons", JSArray(d.reasons)),
        )
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val p = OvernightStore.prefs(context)
        val installed = OvernightStore.hasModel(context)
        val part = OvernightStore.part(context)
        val state = if (installed) "ready" else p.getString("state", "none") ?: "none"
        val result = OvernightStore.resultFile(context)
        call.resolve(
            JSObject()
                .put("state", state)
                .put("downloaded", if (installed) OvernightStore.MODEL_BYTES else if (part.exists()) part.length() else 0L)
                .put("total", p.getLong("total", OvernightStore.MODEL_BYTES))
                .put("hasToken", !p.getString("token", null).isNullOrBlank())
                .put("enabled", p.getBoolean("enabled", false))
                .put("hour", p.getInt("hour", 2))
                .put("lastRun", p.getLong("lastRun", 0L))
                .put("running", p.getBoolean("running", false))
                .put("cpuOnly", p.getBoolean("cpuOnly", false))
                .put("hasResult", result.exists())
                .put("hasContext", OvernightStore.contextFile(context).exists())
                .put("error", p.getString("error", null))
                .put("runError", p.getString("runError", null)),
        )
    }

    /** The Hugging Face read token, kept in this app's private storage and used for the one download. */
    @PluginMethod
    fun saveToken(call: PluginCall) {
        val token = call.getString("token")?.trim().orEmpty()
        if (!token.startsWith("hf_") || token.length < 20) { call.reject("That does not look like a Hugging Face token. It starts with hf_.", "OVERNIGHT_TOKEN"); return }
        OvernightStore.prefs(context).edit().putString("token", token).apply()
        OvernightStore.setError(context, null)
        call.resolve()
    }

    @PluginMethod
    fun clearToken(call: PluginCall) {
        OvernightStore.prefs(context).edit().remove("token").apply()
        call.resolve()
    }

    @PluginMethod
    fun download(call: PluginCall) {
        if (refuseUnsupported(call)) return
        if (OvernightStore.prefs(context).getString("token", null).isNullOrBlank()) { call.reject("Add your Hugging Face token first.", "OVERNIGHT_TOKEN"); return }
        ModelDownloadWorker.start(context)
        call.resolve()
    }

    @PluginMethod
    fun cancelDownload(call: PluginCall) {
        ModelDownloadWorker.cancel(context)
        call.resolve()
    }

    @PluginMethod
    fun removeModel(call: PluginCall) {
        ModelDownloadWorker.cancel(context)
        OvernightRunWorker.cancel(context)
        OvernightStore.prefs(context).edit().putBoolean("enabled", false).apply()
        chats.values.forEach { it.cancel() }
        OvernightEngine.close()
        OvernightStore.removeModel(context)
        OvernightStore.resultFile(context).delete()
        call.resolve()
    }

    /** Turns the nightly run on, at this hour (0 to 23). It then runs when that hour comes, if the phone is charging. */
    @PluginMethod
    fun enable(call: PluginCall) {
        if (refuseUnsupported(call)) return
        if (!OvernightStore.hasModel(context)) { call.reject("Download the model first.", "OVERNIGHT_NO_MODEL"); return }
        val hour = (call.getInt("hour", 2) ?: 2).coerceIn(0, 23)
        OvernightStore.prefs(context).edit().putBoolean("enabled", true).putInt("hour", hour).apply()
        OvernightRunWorker.scheduleNext(context)
        call.resolve()
    }

    @PluginMethod
    fun disable(call: PluginCall) {
        OvernightStore.prefs(context).edit().putBoolean("enabled", false).apply()
        OvernightRunWorker.cancel(context)
        call.resolve()
    }

    /** What to ask: the whole prompt, written by the app from the person's data. It stays on the phone, in the app's private folder. */
    @PluginMethod
    fun setPrompt(call: PluginCall) {
        val text = call.getString("prompt").orEmpty()
        val f = OvernightStore.contextFile(context)
        if (text.isBlank()) f.delete() else f.writeText(text)
        call.resolve()
    }

    @PluginMethod
    fun runNow(call: PluginCall) {
        if (refuseUnsupported(call)) return
        if (!OvernightStore.hasModel(context)) { call.reject("Download the model first.", "OVERNIGHT_NO_MODEL"); return }
        OvernightStore.prefs(context).edit().remove("runError").apply()
        OvernightRunWorker.runNow(context)
        call.resolve()
    }

    /**
     * One answer for the Coach chat, written on this phone. `id` names the question; the words so far come back through the `token` event as `{ id, text }`
     * and the call resolves with the whole text. It does not wait behind the night run: if the model is busy it says so.
     */
    @PluginMethod
    fun chat(call: PluginCall) {
        if (refuseUnsupported(call)) return
        if (!OvernightStore.hasModel(context)) { call.reject("Download the model first.", "OVERNIGHT_NO_MODEL"); return }
        val id = call.getString("id") ?: "chat"
        val prompt = (call.getString("prompt") ?: "").take(14_000)
        if (prompt.isBlank()) { call.reject("Nothing to answer.", "OVERNIGHT_EMPTY"); return }
        chats[id] = scope.launch {
            try {
                val text = OvernightEngine.use(context, wait = false) { any ->
                    val eng = any as Engine
                    val sb = StringBuilder()
                    withTimeout(10 * 60_000L) {
                        eng.createConversation(ConversationConfig(systemInstruction = Contents.of("You are a warm, careful health coach inside a personal health app. Follow the instructions in the message exactly."), samplerConfig = SamplerConfig(topK = 20, topP = 0.9, temperature = 0.6))).use { conversation ->
                            conversation.sendMessageAsync(prompt).collect {
                                sb.append(it.toString())
                                notifyListeners("token", JSObject().put("id", id).put("text", sb.toString()))
                            }
                        }
                    }
                    sb.toString().trim()
                }
                call.resolve(JSObject().put("text", text))
            } catch (e: EngineBusy) {
                call.reject("The phone is busy writing your morning note. Try again in a few minutes.", "OVERNIGHT_BUSY")
            } catch (e: CancellationException) {
                call.reject("Stopped.", "OVERNIGHT_STOPPED")
            } catch (e: Exception) {
                call.reject("The on-phone model could not answer. " + (e.message ?: ""), "OVERNIGHT_CHAT_FAILED")
            } finally {
                chats.remove(id)
            }
        }
    }

    /**
     * Reads a document (a photo, or the first pages of a PDF) with the model, on this phone. `prompt` is what to extract; it is asked once for each page and the
     * answers come back as `pages`, to be put together on the web side. Progress arrives as `doc` events `{ id, page, pages }`.
     */
    @PluginMethod
    fun readDocument(call: PluginCall) {
        if (refuseUnsupported(call)) return
        if (!OvernightStore.hasModel(context)) { call.reject("Download the model first.", "OVERNIGHT_NO_MODEL"); return }
        val id = call.getString("id") ?: "doc"
        val prompt = call.getString("prompt").orEmpty()
        val mime = call.getString("mime") ?: "image/jpeg"
        val data = call.getString("data").orEmpty()
        if (prompt.isBlank() || data.isBlank()) { call.reject("Nothing to read.", "OVERNIGHT_EMPTY"); return }
        chats[id] = scope.launch {
            try {
                val bytes = android.util.Base64.decode(data, android.util.Base64.DEFAULT)
                val pages = DocPages.pages(context, bytes, mime)
                if (pages.isEmpty()) { call.reject("That file could not be opened.", "OVERNIGHT_BAD_FILE"); return@launch }
                val answers = JSArray()
                OvernightEngine.use(context, wait = false, vision = true) { any ->
                    val eng = any as Engine
                    pages.forEachIndexed { n, jpg ->
                        notifyListeners("doc", JSObject().put("id", id).put("page", n + 1).put("pages", pages.size))
                        val sb = StringBuilder()
                        withTimeout(10 * 60_000L) {
                            eng.createConversation(ConversationConfig(systemInstruction = Contents.of("You read medical documents carefully. Copy what is printed exactly; never guess or calculate. Reply with the JSON asked for and nothing else."), samplerConfig = SamplerConfig(topK = 10, topP = 0.8, temperature = 0.1))).use { conversation ->
                                conversation.sendMessageAsync(Contents.of(Content.ImageBytes(jpg), Content.Text(prompt + "\n\n(This is page " + (n + 1) + " of " + pages.size + " of the document.)"))).collect { sb.append(it.toString()) }
                            }
                        }
                        answers.put(sb.toString().trim())
                    }
                }
                call.resolve(JSObject().put("pages", answers).put("pageCount", DocPages.pageCount(context, bytes, mime)))
            } catch (e: EngineBusy) {
                call.reject("The phone is busy writing your morning note. Try again in a few minutes.", "OVERNIGHT_BUSY")
            } catch (e: CancellationException) {
                call.reject("Stopped.", "OVERNIGHT_STOPPED")
            } catch (e: Exception) {
                call.reject("The on-phone model could not read that. " + (e.message ?: ""), "OVERNIGHT_READ_FAILED")
            } finally {
                chats.remove(id)
            }
        }
    }

    @PluginMethod
    fun cancelChat(call: PluginCall) {
        chats[call.getString("id") ?: "chat"]?.cancel()
        call.resolve()
    }

    /** The newest answer: `{ at, text }`, or nothing yet. */
    @PluginMethod
    fun result(call: PluginCall) {
        val f = OvernightStore.resultFile(context)
        if (!f.exists()) { call.resolve(JSObject()); return }
        try {
            val o = JSONObject(f.readText())
            call.resolve(JSObject().put("at", o.optLong("at")).put("text", o.optString("text")))
        } catch (e: Exception) {
            call.resolve(JSObject())
        }
    }

    @PluginMethod
    fun clearResult(call: PluginCall) {
        OvernightStore.resultFile(context).delete()
        call.resolve()
    }
}
