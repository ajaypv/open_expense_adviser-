package com.expensetracker.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import com.expensetracker.app.voice.VoiceItem
import com.expensetracker.app.voice.VoiceNotifier
import com.expensetracker.app.voice.VoiceScheduler
import com.expensetracker.app.voice.VoiceStore
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

/** The bridge to the voice reminders (see voice/VoiceReminders.kt): the web side hands over the reminders, their words and their sound; this sets the alarms. */
@CapacitorPlugin(name = "VoiceReminders")
class VoiceRemindersPlugin : Plugin() {
    fun notifyWindDownLaunch() {
        notifyListeners("windDownLaunch", JSObject(), true)
    }

    @PluginMethod
    fun takeWindDownLaunch(call: PluginCall) {
        call.resolve(JSObject().put("pending", MainActivity.takeWindDownLaunch()))
    }

    private fun write(name: String, base64: String?): String? {
        if (base64.isNullOrEmpty()) return null
        return try {
            File(VoiceStore.dir(context), name).writeBytes(Base64.decode(base64, Base64.DEFAULT))
            name
        } catch (e: Exception) {
            null
        }
    }

    /** Replaces every reminder not yet delivered with these: `items` are `{ id, at, kind, title, body, audio (base64), ext }`. */
    @PluginMethod
    fun schedule(call: PluginCall) {
        try {
            VoiceScheduler.cancel(context, VoiceStore.load(context))
            val arr = call.getArray("items")
            val items = ArrayList<VoiceItem>()
            for (i in 0 until (arr?.length() ?: 0)) {
                val o = arr!!.getJSONObject(i)
                val id = o.getInt("id")
                val ext = o.optString("ext", "mp3").ifEmpty { "mp3" }
                val name = write("v$id.$ext", o.optString("audio"))
                items.add(VoiceItem(id, o.getLong("at"), o.optString("kind"), o.optString("title"), o.optString("body"), name))
            }
            VoiceStore.save(context, items)
            VoiceStore.tidy(context, items)
            VoiceScheduler.scheduleAll(context, items)
            call.resolve(JSObject().put("scheduled", items.count { it.at > System.currentTimeMillis() }))
        } catch (e: Exception) {
            call.reject("Could not set the reminders.", "VOICE_SCHEDULE_FAILED", e)
        }
    }

    @PluginMethod
    fun cancelAll(call: PluginCall) {
        VoiceScheduler.cancel(context, VoiceStore.load(context))
        VoiceStore.save(context, emptyList())
        VoiceStore.tidy(context, emptyList())
        call.resolve()
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val items = VoiceStore.load(context).filter { it.at > System.currentTimeMillis() }
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        call.resolve(
            JSObject()
                .put("exactAlarms", VoiceScheduler.canExact(context))
                .put("notifications", nm.areNotificationsEnabled())
                .put("scheduled", items.size)
                .put("next", items.minOfOrNull { it.at } ?: 0L),
        )
    }

    /** Opens the phone's own page for allowing exact alarms (Android 12 and later), where the person can turn it on for this app. */
    @PluginMethod
    fun openExactAlarmSettings(call: PluginCall) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val i = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + context.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(i)
            }
            call.resolve()
        } catch (e: Exception) {
            call.reject("Could not open the alarm settings.", "VOICE_SETTINGS_FAILED", e)
        }
    }

    /** Posts a reminder at once, with the same sound path as a real one, so the person can hear what it will be like. */
    @PluginMethod
    fun test(call: PluginCall) {
        try {
            val id = 999_000_001
            val name = write("v$id.${call.getString("ext", "mp3")}", call.getString("audio"))
            VoiceNotifier.show(context, VoiceItem(id, System.currentTimeMillis(), "test", call.getString("title", "Reminder") ?: "Reminder", call.getString("body", "") ?: "", name))
            call.resolve()
        } catch (e: Exception) {
            call.reject("Could not show the test.", "VOICE_TEST_FAILED", e)
        }
    }
}
