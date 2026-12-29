package com.expensetracker.app.breaks

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import com.expensetracker.app.MainActivity
import com.expensetracker.app.R
import java.time.ZoneId

internal object BreakReminders {
    private const val PREFS = "health_break_reminders"
    private const val CHANNEL = "health_break_reminders"
    private const val SIT = 101
    private const val EYES = 102
    private const val MEAL = 103

    fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun alarms(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    private fun intent(c: Context, id: Int) = PendingIntent.getBroadcast(
        c, id, Intent(c, BreakReceiver::class.java).putExtra("kind", id),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    private fun set(c: Context, id: Int, at: Long) {
        val manager = alarms(c)
        val pending = intent(c, id)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()) {
            try {
                manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
                return
            } catch (_: SecurityException) {
                // Permission may have been revoked since checking it.
            }
        }
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }

    private fun cancel(c: Context, id: Int) = alarms(c).cancel(intent(c, id))

    private fun voiceSound(c: Context, id: Int): Pair<String, Uri> {
        val voice = checkNotNull(BreakVoiceStore.current(c)) { "Prepared reminder sounds are unavailable." }
        val kind = if (id == SIT) "sit" else "meal"
        val file = BreakVoiceStore.file(c, if (id == SIT) voice.sit else voice.meal)
        val uri = FileProvider.getUriForFile(c, c.packageName + ".fileprovider", file)
        c.grantUriPermission("com.android.systemui", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        val channel = "health_break_voice_${kind}_${voice.revision}"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
            manager.createNotificationChannel(NotificationChannel(channel, "Spoken movement reminders", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "Prepared spoken movement and walk reminders"
                lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
                setSound(uri, attributes)
            })
        }
        return channel to uri
    }

    fun schedule(c: Context) {
        val p = prefs(c)
        val from = p.getInt("from", 480)
        val to = p.getInt("to", 1260)
        cancel(c, SIT)
        cancel(c, EYES)
        if (p.getBoolean("sit", false)) set(c, SIT, nextBreak(System.currentTimeMillis(), ZoneId.systemDefault(), from, to, 30))
        if (p.getBoolean("eyes", false)) set(c, EYES, nextBreak(System.currentTimeMillis(), ZoneId.systemDefault(), from, to, 20))
        val mealAt = p.getLong("mealAt", 0)
        if (p.getBoolean("meal", false) && mealAt > System.currentTimeMillis() && withinHours(mealAt, ZoneId.systemDefault(), from, to)) set(c, MEAL, mealAt)
        else clearMeal(c)
    }

    fun clearMeal(c: Context) {
        cancel(c, MEAL)
        check(prefs(c).edit().remove("mealId").remove("mealAt").commit()) { "Could not clear the meal reminder." }
    }

    fun mealChanged(c: Context, action: String, id: String, at: Long): Boolean {
        val p = prefs(c)
        if (action != "added" && p.getString("mealId", null) != id) return false
        if (action != "added") clearMeal(c)
        if (action == "removed" || !p.getBoolean("meal", false)) return false
        val now = System.currentTimeMillis()
        val due = mealWalkDue(now, at, ZoneId.systemDefault(), p.getInt("from", 480), p.getInt("to", 1260)) ?: return false
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        check(nm.areNotificationsEnabled()) { "Notifications are blocked; the walk reminder was not set." }
        set(c, MEAL, due)
        check(p.edit().putString("mealId", id).putLong("mealAt", due).commit()) { "Could not save the meal reminder." }
        return true
    }

    fun deliver(c: Context, id: Int) {
        val p = prefs(c)
        val now = System.currentTimeMillis()
        val from = p.getInt("from", 480)
        val to = p.getInt("to", 1260)
        if (id == MEAL && p.getLong("mealAt", 0) > now + 5_000L) return
        val enabled = when (id) {
            SIT -> p.getBoolean("sit", false)
            EYES -> p.getBoolean("eyes", false)
            MEAL -> p.getBoolean("meal", false) && p.getLong("mealAt", 0) > 0
            else -> false
        }
        if (id == MEAL) clearMeal(c)
        else if (enabled) set(c, id, nextBreak(now, ZoneId.systemDefault(), from, to, if (id == SIT) 30 else 20))
        if (!enabled || !withinHours(now, ZoneId.systemDefault(), from, to)) return
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!nm.areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) nm.createNotificationChannel(
            NotificationChannel(CHANNEL, "Movement and eye breaks", NotificationManager.IMPORTANCE_DEFAULT),
        )
        val title = when (id) { SIT -> "Time to move"; EYES -> "Eye break"; else -> "A short walk" }
        val text = when (id) {
            SIT -> "Change position or move for a few minutes, if comfortable."
            EYES -> "Look about 20 feet away for 20 seconds."
            else -> "If comfortable, consider a 10-minute walk after your meal."
        }
        val voice = if (id != EYES && p.getBoolean("speak", false)) {
            try { voiceSound(c, id) }
            catch (e: Exception) {
                p.edit().putBoolean("applied", false).apply()
                android.util.Log.e("BreakReminders", "Could not play the prepared reminder voice", e)
                null
            }
        } else null
        val open = PendingIntent.getActivity(c, 900_000_000 + id, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = NotificationCompat.Builder(c, voice?.first ?: CHANNEL).setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle(title).setContentText(text).setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(NotificationCompat.CATEGORY_REMINDER).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true).setContentIntent(open)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O && voice != null) builder.setSound(voice.second, AudioManager.STREAM_NOTIFICATION)
        nm.notify(900_000_000 + id, builder.build())
    }
}

class BreakReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        try { BreakReminders.deliver(context, intent.getIntExtra("kind", -1)) }
        catch (e: Exception) {
            BreakReminders.prefs(context).edit().putBoolean("applied", false).apply()
            android.util.Log.e("BreakReminders", "Could not deliver or schedule a reminder", e)
        }
    }
}

class BreakRestoreReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        try { BreakReminders.schedule(context) }
        catch (e: Exception) {
            BreakReminders.prefs(context).edit().putBoolean("applied", false).apply()
            android.util.Log.e("BreakReminders", "Could not restore reminders", e)
        }
    }
}
