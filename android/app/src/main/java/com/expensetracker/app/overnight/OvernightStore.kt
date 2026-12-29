package com.expensetracker.app.overnight

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.StatFs
import java.io.File

/**
 * Overnight insights (beta): MedGemma 2 E4B running on this phone through LiteRT-LM. Nothing here leaves the phone except the one model download
 * from Hugging Face. This file holds the numbers the app promises (what the phone needs, how big the model is), the phone check, and the few
 * things kept between runs. The web side only shows and asks; everything that runs lives in this package.
 */
object OvernightStore {
    /** The model as Google publishes it for LiteRT-LM (4.69 GB). The repository asks for the licence to be accepted, so the download needs a read token. */
    const val MODEL_URL = "https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm/resolve/main/medgemma-2-e4b-it.litertlm"
    const val MODEL_FILE = "medgemma-2-e4b-it.litertlm"
    const val MODEL_BYTES = 4_690_000_000L

    /** Memory class (as printed on the box). Google needs 4 to 5 GB for the model alone and advises 12 GB or more for a full app; below 8 GB it does not fit with Android. */
    const val MIN_RAM_GB = 8
    const val RECOMMENDED_RAM_GB = 12

    /** The model plus room to work: the download needs this much free before it starts. */
    const val NEED_STORAGE_BYTES = MODEL_BYTES + 2_000_000_000L

    private const val PREFS = "overnight"
    private val BOX_SIZES = intArrayOf(2, 3, 4, 6, 8, 12, 16, 24, 32)

    fun dir(context: Context): File = File(context.filesDir, "overnight").also { it.mkdirs() }
    fun model(context: Context): File = File(dir(context), MODEL_FILE)
    fun part(context: Context): File = File(dir(context), "$MODEL_FILE.part")
    fun contextFile(context: Context): File = File(dir(context), "context.txt")
    fun resultFile(context: Context): File = File(dir(context), "result.json")

    fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    class Device(
        val ramGb: Int,
        val freeBytes: Long,
        val sdk: Int,
        val arm64: Boolean,
        val reasons: List<String>,
    ) {
        val supported get() = reasons.isEmpty()
    }

    /** The phone check. `ramGb` is the size on the box: Android reports a little less than that, so the figure is rounded up to the next size sold. */
    fun device(context: Context): Device {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        val gib = info.totalMem / 1_073_741_824.0
        val ram = BOX_SIZES.firstOrNull { it >= gib - 0.05 } ?: Math.ceil(gib).toInt()
        val free = try { StatFs(context.filesDir.path).availableBytes } catch (e: Exception) { 0L }
        val arm64 = Build.SUPPORTED_64_BIT_ABIS.any { it == "arm64-v8a" }
        val reasons = ArrayList<String>()
        if (ram < MIN_RAM_GB) reasons.add("ram")
        if (!arm64) reasons.add("cpu")
        return Device(ram, free, Build.VERSION.SDK_INT, arm64, reasons)
    }

    fun hasModel(context: Context): Boolean = model(context).let { it.exists() && it.length() > MODEL_BYTES * 0.9 }

    fun removeModel(context: Context) {
        model(context).delete()
        part(context).delete()
        prefs(context).edit().remove("downloaded").remove("total").remove("state").apply()
    }

    fun setError(context: Context, text: String?) {
        prefs(context).edit().apply { if (text == null) remove("error") else putString("error", text) }.apply()
    }
}
