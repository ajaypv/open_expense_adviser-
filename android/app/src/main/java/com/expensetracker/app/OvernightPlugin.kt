package com.expensetracker.app

import androidx.work.WorkManager
import com.expensetracker.app.overnight.ModelDownloadWorker
import com.expensetracker.app.overnight.OvernightRunWorker
import com.expensetracker.app.overnight.OvernightStore
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * The bridge to the overnight insights beta (see overnight/): the web side shows the settings and the morning feed; the phone checks itself, downloads
 * the model and runs it. Every method refuses on a phone that does not meet the requirements, whatever the web side asks.
 */
@CapacitorPlugin(name = "OvernightInsights")
class OvernightPlugin : Plugin() {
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
