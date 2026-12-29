package com.expensetracker.app.overnight

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.ForegroundInfo
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.concurrent.TimeUnit

private const val TAG = "Overnight"
private const val CHANNEL = "overnight"

private fun foreground(context: Context, id: Int, title: String, text: String, progress: Int = -1): ForegroundInfo {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL) == null) {
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Overnight insights", NotificationManager.IMPORTANCE_LOW))
    }
    val n = NotificationCompat.Builder(context, CHANNEL)
        .setSmallIcon(com.expensetracker.app.R.drawable.ic_stat_notify)
        .setContentTitle(title)
        .setContentText(text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .apply { if (progress >= 0) setProgress(100, progress, false) else setProgress(0, 0, true) }
        .build()
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ForegroundInfo(id, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else ForegroundInfo(id, n)
}

/**
 * Downloads the model, on Wi-Fi (an unmetered network) only, and carries on where it stopped if the connection drops or the phone restarts.
 * The Hugging Face token is sent to huggingface.co only, never to the file server it hands the download over to.
 */
class ModelDownloadWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val ctx = applicationContext
        val prefs = OvernightStore.prefs(ctx)
        val dev = OvernightStore.device(ctx)
        if (!dev.supported) { fail(ctx, "This phone does not meet the requirements."); return@withContext Result.failure() }
        val token = prefs.getString("token", null)
        if (token.isNullOrBlank()) { fail(ctx, "Add your Hugging Face token first."); return@withContext Result.failure() }
        val part = OvernightStore.part(ctx)
        val have = if (part.exists()) part.length() else 0L
        if (dev.freeBytes + have < OvernightStore.NEED_STORAGE_BYTES) { fail(ctx, "Not enough free storage."); return@withContext Result.failure() }
        OvernightStore.setError(ctx, null)
        prefs.edit().putString("state", "downloading").apply()
        try {
            setForeground(foreground(ctx, 7301, "Downloading the overnight model", "On Wi-Fi, carries on if interrupted"))
            download(ctx, token, part)
            val model = OvernightStore.model(ctx)
            model.delete()
            if (!part.renameTo(model)) throw IllegalStateException("Could not save the model.")
            prefs.edit().putString("state", "ready").apply()
            Result.success()
        } catch (e: CancellationException) {
            prefs.edit().putString("state", "paused").apply()
            throw e
        } catch (e: HttpFailure) {
            Log.w(TAG, "download refused: ${e.code}")
            if (e.code == 401 || e.code == 403) { part.delete(); fail(ctx, "Hugging Face did not accept the token. Accept the licence on the model page, then use a read token.") ; Result.failure() }
            else { prefs.edit().putString("state", "paused").apply(); Result.retry() }
        } catch (e: Exception) {
            Log.w(TAG, "download interrupted", e)
            prefs.edit().putString("state", "paused").apply()
            Result.retry()
        }
    }

    private class HttpFailure(val code: Int) : Exception("HTTP $code")

    private fun fail(ctx: Context, text: String) {
        OvernightStore.prefs(ctx).edit().putString("state", "error").putString("error", text).apply()
    }

    private suspend fun open(url: String, token: String, from: Long): HttpURLConnection {
        var u = URL(url)
        repeat(6) {
            val c = u.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 20_000
            c.readTimeout = 30_000
            if (u.host.endsWith("huggingface.co")) c.setRequestProperty("Authorization", "Bearer $token")
            if (from > 0) c.setRequestProperty("Range", "bytes=$from-")
            val code = c.responseCode
            if (code in 300..399) { u = URL(u, c.getHeaderField("Location") ?: throw HttpFailure(code)); c.disconnect(); return@repeat }
            if (code != 200 && code != 206) { c.disconnect(); throw HttpFailure(code) }
            return c
        }
        throw HttpFailure(310)
    }

    private suspend fun download(ctx: Context, token: String, part: File) {
        val prefs = OvernightStore.prefs(ctx)
        var from = if (part.exists()) part.length() else 0L
        val c = open(OvernightStore.MODEL_URL, token, from)
        // A server that ignored the range sends the whole file again.
        if (c.responseCode == 200 && from > 0) { part.delete(); from = 0 }
        val total = from + c.contentLengthLong
        prefs.edit().putLong("total", total).apply()
        var done = from
        var lastTick = 0L
        c.inputStream.use { input ->
            RandomAccessFile(part, "rw").use { out ->
                out.seek(from)
                val buf = ByteArray(256 * 1024)
                while (true) {
                    if (isStopped) throw CancellationException("stopped")
                    val n = input.read(buf)
                    if (n < 0) break
                    out.write(buf, 0, n)
                    done += n
                    val now = System.currentTimeMillis()
                    if (now - lastTick > 1000) {
                        lastTick = now
                        prefs.edit().putLong("downloaded", done).apply()
                        setForeground(foreground(ctx, 7301, "Downloading the overnight model", "${done * 100 / total}% on Wi-Fi", (done * 100 / total).toInt()))
                    }
                }
            }
        }
        c.disconnect()
        prefs.edit().putLong("downloaded", done).apply()
        if (done < total || done < OvernightStore.MODEL_BYTES * 0.9) throw java.io.IOException("Download stopped early.")
    }

    companion object {
        const val NAME = "overnight-model-download"
        fun start(context: Context) {
            val request = OneTimeWorkRequestBuilder<ModelDownloadWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.UNMETERED).setRequiresStorageNotLow(true).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            OvernightStore.prefs(context).edit().putString("state", "downloading").remove("error").apply()
            WorkManager.getInstance(context).enqueueUniqueWork(NAME, ExistingWorkPolicy.KEEP, request)
        }
        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(NAME)
            OvernightStore.prefs(context).edit().putString("state", if (OvernightStore.part(context).exists()) "paused" else "none").apply()
        }
    }
}

/**
 * The night run: once a day at the hour the person chose, only while the phone is charging and its battery is not low, it reads what the app last
 * handed over, asks the model for the morning feed and keeps the answer for the app to show. The prompt is written on the web side (it knows the
 * data); this only runs it. If the phone died in the middle of a run on the graphics chip, the next run uses the processor instead.
 */
class OvernightRunWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.Default) {
        val ctx = applicationContext
        val prefs = OvernightStore.prefs(ctx)
        try {
            if (!prefs.getBoolean("enabled", false) && !inputData.getBoolean("now", false)) return@withContext Result.success()
            if (!OvernightStore.device(ctx).supported || !OvernightStore.hasModel(ctx)) return@withContext Result.success()
            val prompt = OvernightStore.contextFile(ctx).takeIf { it.exists() }?.readText()?.trim().orEmpty()
            if (prompt.isEmpty()) { prefs.edit().putString("runError", "Open the app once so there is something to read.").apply(); return@withContext Result.success() }
            setForeground(foreground(ctx, 7302, "Preparing your morning insights", "Running on this phone, nothing is sent"))
            val text = run(ctx, prompt.take(MAX_PROMPT))
            val out = JSONObject().put("at", System.currentTimeMillis()).put("text", text)
            val tmp = File(OvernightStore.dir(ctx), "result.json.tmp")
            FileOutputStream(tmp).use { it.write(out.toString().toByteArray()) }
            tmp.renameTo(OvernightStore.resultFile(ctx))
            prefs.edit().putLong("lastRun", System.currentTimeMillis()).remove("runError").apply()
            Result.success()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "night run failed", e)
            prefs.edit().putString("runError", "The last run did not finish. It will try again tonight.").apply()
            Result.success()
        } finally {
            prefs.edit().putBoolean("running", false).apply()
            if (prefs.getBoolean("enabled", false)) scheduleNext(ctx, ExistingWorkPolicy.APPEND_OR_REPLACE)
        }
    }

    private suspend fun run(ctx: Context, prompt: String): String {
        val prefs = OvernightStore.prefs(ctx)
        // The process ended during the last run: do not trust the graphics chip with this phone again.
        if (prefs.getBoolean("running", false)) prefs.edit().putBoolean("cpuOnly", true).apply()
        prefs.edit().putBoolean("running", true).apply()
        val gpu = !prefs.getBoolean("cpuOnly", false)
        fun engine(useGpu: Boolean) = Engine(
            EngineConfig(
                modelPath = OvernightStore.model(ctx).path,
                backend = if (useGpu) Backend.GPU() else Backend.CPU(),
                maxNumTokens = 8192,
                cacheDir = ctx.cacheDir.path,
            ),
        )
        var eng = engine(gpu)
        try {
            try { eng.initialize() } catch (e: Exception) {
                if (!gpu) throw e
                eng.close()
                prefs.edit().putBoolean("cpuOnly", true).apply()
                eng = engine(false)
                eng.initialize()
            }
            val sb = StringBuilder()
            withTimeout(TimeUnit.MINUTES.toMillis(45)) {
                eng.createConversation(ConversationConfig(systemInstruction = Contents.of(SYSTEM), samplerConfig = SamplerConfig(topK = 20, topP = 0.9, temperature = 0.4))).use { conversation ->
                    conversation.sendMessageAsync(prompt).collect { sb.append(it.toString()) }
                }
            }
            return sb.toString().trim()
        } finally {
            eng.close()
        }
    }

    companion object {
        const val NAME = "overnight-run"
        private const val MAX_PROMPT = 14_000
        private const val SYSTEM = "You write short, calm wellness notes from a person's own health data. You are not a doctor and never diagnose or advise on medicines. Use only the data given. Reply with the JSON asked for and nothing else."

        /** The next time the chosen hour comes round, from now. */
        fun delayToHour(hour: Int): Long {
            val now = Calendar.getInstance()
            val at = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
            if (!at.after(now)) at.add(Calendar.DAY_OF_MONTH, 1)
            return at.timeInMillis - now.timeInMillis
        }

        fun scheduleNext(context: Context, policy: ExistingWorkPolicy = ExistingWorkPolicy.REPLACE) {
            val hour = OvernightStore.prefs(context).getInt("hour", 2)
            val request = OneTimeWorkRequestBuilder<OvernightRunWorker>()
                .setInitialDelay(delayToHour(hour), TimeUnit.MILLISECONDS)
                .setConstraints(Constraints.Builder().setRequiresCharging(true).setRequiresBatteryNotLow(true).build())
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(NAME, policy, request)
        }

        /** Runs once now, whatever the hour and the charger (for the "Run once now" test button). */
        fun runNow(context: Context) {
            val request = OneTimeWorkRequestBuilder<OvernightRunWorker>().setInputData(androidx.work.workDataOf("now" to true)).build()
            WorkManager.getInstance(context).enqueueUniqueWork("$NAME-now", ExistingWorkPolicy.KEEP, request)
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(NAME)
        }
    }
}
