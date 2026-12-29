package com.expensetracker.app.voice

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.expensetracker.app.MainActivity
import com.expensetracker.app.R
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Voice reminders: a reminder the app wrote and spoke ahead of time (the web side asks the AI for the words and the speech service for the voice
 * while the app is open), kept here with its sound, and delivered when its time comes even if the app is closed and the phone is locked.
 * Nothing here talks to the network: the alarm wakes this code, which posts the notification with the sound as the notification's own sound.
 */
data class VoiceItem(val id: Int, val at: Long, val kind: String, val title: String, val body: String, val audio: String?)

object VoiceStore {
    private const val PREFS = "voice_reminders"
    private const val KEY = "items"

    fun dir(c: Context): File = File(c.filesDir, "voice_reminders").also { it.mkdirs() }

    fun load(c: Context): List<VoiceItem> = try {
        val arr = JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"))
        (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            VoiceItem(o.getInt("id"), o.getLong("at"), o.optString("kind"), o.optString("title"), o.optString("body"), o.optString("audio").ifEmpty { null })
        }
    } catch (e: Exception) {
        emptyList()
    }

    fun save(c: Context, items: List<VoiceItem>) {
        val arr = JSONArray()
        items.forEach {
            arr.put(JSONObject().put("id", it.id).put("at", it.at).put("kind", it.kind).put("title", it.title).put("body", it.body).put("audio", it.audio ?: ""))
        }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, arr.toString()).apply()
    }

    /** Takes away the sound files that no kept reminder uses. */
    fun tidy(c: Context, keep: List<VoiceItem>) {
        val names = keep.mapNotNull { it.audio }.toSet()
        dir(c).listFiles()?.filter { it.name !in names }?.forEach { it.delete() }
    }
}

object VoiceScheduler {
    private const val ACTION = "com.expensetracker.app.VOICE_REMINDER"

    private fun alarms(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun canExact(c: Context): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms(c).canScheduleExactAlarms()

    private fun intentFor(c: Context, id: Int): PendingIntent =
        PendingIntent.getBroadcast(
            c,
            id,
            Intent(c, VoiceReminderReceiver::class.java).setAction(ACTION).putExtra("id", id),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    fun cancel(c: Context, items: List<VoiceItem>) = items.forEach { alarms(c).cancel(intentFor(c, it.id)) }

    /** Sets an alarm for every reminder still to come: to the minute when the phone allows exact alarms, within a few minutes when it does not. */
    fun scheduleAll(c: Context, items: List<VoiceItem>) {
        val now = System.currentTimeMillis()
        val exact = canExact(c)
        for (item in items) {
            if (item.at <= now) continue
            val pi = intentFor(c, item.id)
            try {
                if (exact) alarms(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.at, pi)
                else alarms(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.at, pi)
            } catch (e: SecurityException) {
                alarms(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.at, pi)
            }
        }
    }
}

object VoiceNotifier {
    private const val DEFAULT_CHANNEL = "voice_reminder_default"
    private const val PREFIX = "voice_"

    /**
     * Posts the reminder. Its voice is the sound of a notification channel made for it (a channel's sound is the only sound a notification can have
     * on Android 8 and later), which the system plays when the notification arrives: that is how it speaks with the phone locked and the app closed.
     * The channel is deleted when the next reminder comes, so they do not pile up.
     */
    fun show(c: Context, item: VoiceItem) {
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!nm.areNotificationsEnabled()) return

        val sound: Uri? = item.audio?.let { name ->
            val file = File(VoiceStore.dir(c), name)
            if (!file.exists()) null
            else try {
                val uri = FileProvider.getUriForFile(c, c.packageName + ".fileprovider", file)
                // The notification sound is played by the system's own process, which has to be allowed to read the file.
                c.grantUriPermission("com.android.systemui", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                uri
            } catch (e: Exception) {
                null
            }
        }

        var channelId = DEFAULT_CHANNEL
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // The earlier voices have been played: their channels go.
            nm.notificationChannels.filter { it.id.startsWith(PREFIX) && it.id != DEFAULT_CHANNEL }.forEach { nm.deleteNotificationChannel(it.id) }
            if (sound != null) {
                channelId = PREFIX + item.id
                val ch = NotificationChannel(channelId, "Voice reminders", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Reminders written and spoken by the AI"
                    enableVibration(true)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
                    setSound(
                        sound,
                        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
                    )
                }
                nm.createNotificationChannel(ch)
            } else {
                nm.createNotificationChannel(
                    NotificationChannel(DEFAULT_CHANNEL, "Voice reminders (text only)", NotificationManager.IMPORTANCE_HIGH).apply {
                        description = "Reminders written by the AI, when there is no voice for them"
                        lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
                    },
                )
            }
        }

        val open = PendingIntent.getActivity(
            c,
            item.id,
            Intent(c, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("open_wind_down", item.kind == "winddown"),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val hidden = NotificationCompat.Builder(c, channelId).setSmallIcon(R.drawable.ic_stat_notify).setContentTitle("Reminder").setContentText("Open the app to read it.").build()
        val builder = NotificationCompat.Builder(c, channelId)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle(item.title)
            .setContentText(item.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(item.body))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(hidden)
            .setAutoCancel(true)
            .setContentIntent(open)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O && sound != null) builder.setSound(sound, android.media.AudioManager.STREAM_NOTIFICATION)
        nm.notify(item.id, builder.build())
    }
}

/** The alarm: shows the reminder that was set for it and forgets it. */
class VoiceReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra("id", -1)
        val items = VoiceStore.load(context)
        val item = items.firstOrNull { it.id == id } ?: return
        // If the voice cannot be set up (a missing file, a refused channel), the reminder still comes, as text with the phone's usual sound.
        try {
            VoiceNotifier.show(context, item)
        } catch (e: Exception) {
            try {
                VoiceNotifier.show(context, item.copy(audio = null))
            } catch (e2: Exception) {
                android.util.Log.w("VoiceReminders", "Could not post reminder ${item.id}", e2)
            }
        }
        VoiceStore.save(context, items.filter { it.id != id })
    }
}

/** After a restart or an update the alarms are gone, so the reminders still to come are set again. */
class VoiceReminderBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val items = VoiceStore.load(context).filter { it.at > System.currentTimeMillis() }
        VoiceStore.save(context, items)
        VoiceScheduler.scheduleAll(context, items)
    }
}
