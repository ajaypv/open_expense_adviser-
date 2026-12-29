package com.expensetracker.app.breaks

import android.content.Context
import android.app.NotificationManager
import android.os.Build
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.util.UUID

internal data class BreakVoice(val revision: String, val sit: String, val meal: String)

internal object BreakVoiceStore {
    private val namePattern = Regex("^(sit|meal)-[a-f0-9-]+\\.(mp3|wav|ogg|m4a|flac)$")
    private fun directory(c: Context) = File(c.filesDir, "break_reminder_audio")

    fun file(c: Context, name: String): File {
        require(namePattern.matches(name)) { "Invalid reminder sound name." }
        return File(directory(c), name)
    }

    fun current(c: Context): BreakVoice? {
        val p = BreakReminders.prefs(c)
        val revision = p.getString("voiceRevision", null) ?: return null
        val sit = p.getString("voiceSit", null) ?: return null
        val meal = p.getString("voiceMeal", null) ?: return null
        if (!Regex("^[a-f0-9-]{36}$").matches(revision) || !namePattern.matches(sit) || !namePattern.matches(meal) ||
            !sit.startsWith("sit-$revision.") || !meal.startsWith("meal-$revision.")) return null
        if (!file(c, sit).isFile || !file(c, meal).isFile) return null
        return BreakVoice(revision, sit, meal)
    }

    fun create(c: Context, clips: JSONObject): BreakVoice {
        val revision = UUID.randomUUID().toString()
        val dir = directory(c)
        check(dir.isDirectory || dir.mkdirs()) { "Could not create the reminder sound folder." }
        val written = mutableListOf<File>()
        try {
            fun write(kind: String): String {
                val clip = clips.getJSONObject(kind)
                val ext = clip.getString("ext")
                require(ext in setOf("mp3", "wav", "ogg", "m4a", "flac")) { "Unsupported reminder sound format." }
                val encoded = clip.getString("audio")
                require(encoded.length in 1..2_800_000) { "Reminder sound is empty or too large." }
                val bytes = Base64.decode(encoded, Base64.DEFAULT)
                require(bytes.isNotEmpty() && bytes.size <= 2_000_000) { "Reminder sound is empty or too large." }
                val name = "$kind-$revision.$ext"
                val target = file(c, name)
                written.add(target)
                target.writeBytes(bytes)
                return name
            }
            return BreakVoice(revision, write("sit"), write("meal"))
        } catch (e: Exception) {
            written.forEach { if (it.exists() && !it.delete()) android.util.Log.w("BreakReminders", "Could not remove incomplete reminder sound") }
            throw e
        }
    }

    fun remove(c: Context, voice: BreakVoice) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.deleteNotificationChannel("health_break_voice_sit_${voice.revision}")
            manager.deleteNotificationChannel("health_break_voice_meal_${voice.revision}")
        }
        listOf(voice.sit, voice.meal).forEach {
            val sound = file(c, it)
            if (sound.exists() && !sound.delete()) android.util.Log.w("BreakReminders", "Could not remove old reminder sound")
        }
    }
}
