package com.expensetracker.app

import com.expensetracker.app.breaks.BreakReminders
import com.expensetracker.app.breaks.BreakVoiceStore
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "BreakReminders")
class BreakRemindersPlugin : Plugin() {
    @PluginMethod
    fun settings(call: PluginCall) {
        val p = BreakReminders.prefs(context)
        call.resolve(JSObject().put("sit", p.getBoolean("sit", false)).put("eyes", p.getBoolean("eyes", false))
            .put("meal", p.getBoolean("meal", false)).put("from", p.getInt("from", 480))
            .put("to", p.getInt("to", 1260)).put("applied", p.getBoolean("applied", true))
            .put("speak", p.getBoolean("speak", false)).put("voiceReady", BreakVoiceStore.current(context) != null))
    }

    @PluginMethod
    fun configure(call: PluginCall) {
        val sit = call.getBoolean("sit")
        val eyes = call.getBoolean("eyes")
        val meal = call.getBoolean("meal")
        val speak = call.getBoolean("speak")
        val from = call.getInt("from")
        val to = call.getInt("to")
        if (sit == null || eyes == null || meal == null || speak == null || from == null || to == null ||
            from !in 0..1439 || to !in 1..1439 || from >= to) {
            call.reject("Choose an end time after the start time on the same day.", "INVALID_BREAK_SETTINGS")
            return
        }
        try {
            val p = BreakReminders.prefs(context)
            val previousVoice = BreakVoiceStore.current(context)
            val clips = call.getObject("voiceClips")
            val voice = if (clips != null) BreakVoiceStore.create(context, clips) else previousVoice
            check(!speak || voice != null) { "Prepare the voice clips before enabling spoken reminders." }
            val editor = p.edit().putBoolean("sit", sit).putBoolean("eyes", eyes).putBoolean("meal", meal)
                .putBoolean("speak", speak).putInt("from", from).putInt("to", to).putBoolean("applied", false)
            if (voice != null) editor.putString("voiceRevision", voice.revision).putString("voiceSit", voice.sit).putString("voiceMeal", voice.meal)
            if (!editor.commit()) {
                if (clips != null && voice != null) BreakVoiceStore.remove(context, voice)
                error("Could not save reminder settings.")
            }
            if (clips != null && previousVoice != null) BreakVoiceStore.remove(context, previousVoice)
            BreakReminders.schedule(context)
            check(p.edit().putBoolean("applied", true).commit()) { "Could not confirm reminder settings." }
            call.resolve()
        } catch (e: Exception) {
            call.reject(e.message ?: "Could not apply reminder settings.", "BREAK_SCHEDULE_FAILED", e)
        }
    }

    @PluginMethod
    fun mealChanged(call: PluginCall) {
        val action = call.getString("action")
        val id = call.getString("id")
        val at = call.getLong("at")
        if (action !in listOf("added", "removed", "updated") || id.isNullOrEmpty() || at == null) {
            call.reject("Invalid meal change.", "INVALID_MEAL_CHANGE")
            return
        }
        try {
            call.resolve(JSObject().put("scheduled", BreakReminders.mealChanged(context, action!!, id, at)))
        } catch (e: Exception) {
            call.reject(e.message ?: "Could not set the walk reminder.", "MEAL_REMINDER_FAILED", e)
        }
    }
}
