package com.expensetracker.app.overnight

import android.content.Context
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex

class EngineBusy : Exception("The model is busy.")

/**
 * The one model engine on this phone, shared by the night run and the Coach chat. Loading it takes a while and holds several GB, so it is kept for a few
 * minutes after the last use (a conversation is quick after the first answer) and then let go. Only one thing uses it at a time.
 */
object OvernightEngine {
    private val mutex = Mutex()
    // Typed as Any: the annotation processor (kapt) runs on an older Java that cannot read the library's classes in a declaration.
    private var engine: Any? = null
    private var idle: Job? = null
    /** Whether the engine in memory can look at pictures (loading that part costs memory, so it is only done when a document is read). */
    private var hasVision = false
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private const val KEEP_MS = 3 * 60_000L

    fun busy() = mutex.isLocked

    /** Runs `block` with the engine. `wait = false` gives up with [EngineBusy] when something else is using it (the Coach does not queue behind the night run). */
    suspend fun <T> use(ctx: Context, wait: Boolean, vision: Boolean = false, block: suspend (Any) -> T): T {
        if (wait) mutex.lock() else if (!mutex.tryLock()) throw EngineBusy()
        val prefs = OvernightStore.prefs(ctx)
        try {
            idle?.cancel()
            // The process ended while the model was in use last time: do not trust the graphics chip with this phone again.
            if (prefs.getBoolean("engineUp", false) && engine == null) prefs.edit().putBoolean("cpuOnly", true).apply()
            prefs.edit().putBoolean("engineUp", true).apply()
            if (vision && !hasVision) close()
            val e = engine ?: create(ctx, vision).also { engine = it; hasVision = vision }
            val out = block(e)
            prefs.edit().putBoolean("engineUp", false).apply()
            return out
        } catch (t: Throwable) {
            prefs.edit().putBoolean("engineUp", false).apply()
            close()
            throw t
        } finally {
            if (engine != null) idle = scope.launch { delay(KEEP_MS); closeIfFree() }
            mutex.unlock()
        }
    }

    private fun create(ctx: Context, vision: Boolean): Any {
        val prefs = OvernightStore.prefs(ctx)
        fun make(gpu: Boolean) = Engine(
            EngineConfig(
                modelPath = OvernightStore.model(ctx).path,
                backend = if (gpu) Backend.GPU() else Backend.CPU(),
                visionBackend = if (!vision) null else if (gpu) Backend.GPU() else Backend.CPU(),
                maxNumTokens = 8192,
                cacheDir = ctx.cacheDir.path,
            ),
        )
        val gpu = !prefs.getBoolean("cpuOnly", false)
        var e = make(gpu)
        try {
            e.initialize()
        } catch (t: Exception) {
            e.close()
            if (!gpu) throw t
            prefs.edit().putBoolean("cpuOnly", true).apply()
            e = make(false)
            e.initialize()
        }
        return e
    }

    private fun closeIfFree() {
        if (mutex.tryLock()) {
            try { close() } finally { mutex.unlock() }
        }
    }

    fun close() {
        idle?.cancel()
        try { (engine as? Engine)?.close() } catch (e: Exception) { /* already closed */ }
        engine = null
        hasVision = false
    }
}
