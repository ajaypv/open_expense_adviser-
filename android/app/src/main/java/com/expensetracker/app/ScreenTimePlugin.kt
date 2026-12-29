package com.expensetracker.app

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.os.UserManager
import android.provider.Settings
import com.expensetracker.app.screentime.UsageChange
import com.expensetracker.app.screentime.UsageTimeline
import com.expensetracker.app.screentime.ScreenOnTimeline
import com.expensetracker.app.screentime.usageWindow
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.ZoneId

@CapacitorPlugin(name = "ScreenTime")
class ScreenTimePlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Suppress("DEPRECATION")
    private fun hasAccess(): Boolean {
        val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= 29) {
            ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        } else {
            ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    @PluginMethod
    fun status(call: PluginCall) {
        try {
            call.resolve(JSObject().put("supported", true).put("access", hasAccess()))
        } catch (e: RuntimeException) {
            call.reject("Could not check Android Usage Access.", "USAGE_STATUS_FAILED", e)
        }
    }

    @PluginMethod
    fun openAccessSettings(call: PluginCall) {
        activity.runOnUiThread {
            try {
                try {
                    activity.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:${context.packageName}")))
                } catch (_: ActivityNotFoundException) {
                    activity.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                }

                call.resolve()
            } catch (e: RuntimeException) {
                call.reject("Open Android Settings > Special app access > Usage access for Alifebook.", "USAGE_SETTINGS_FAILED", e)
            }
        }
    }

    @PluginMethod
    fun readBeforeSleep(call: PluginCall) {
        val starts = call.getArray("sleepStarts")
        val now = System.currentTimeMillis()
        if (starts == null || starts.length() !in 1..14) {
            call.reject("Choose up to fourteen recent sleep starts.", "INVALID_SLEEP_WINDOWS")
            return
        }
        val sleepStarts = try {
            (0 until starts.length()).map { starts.getLong(it) }
        } catch (e: Exception) {
            call.reject("Invalid sleep start.", "INVALID_SLEEP_WINDOWS", e)
            return
        }
        if (sleepStarts.any { it > now || it < now - 15L * 24 * 60 * 60 * 1000 } ||
            sleepStarts.sorted().zipWithNext().any { (a, b) -> b - a < 60 * 60 * 1000 }) {
            call.reject("Sleep starts must be recent and at least an hour apart.", "INVALID_SLEEP_WINDOWS")
            return
        }
        scope.launch {
            try {
                if (!hasAccess()) throw IllegalStateException("Allow Usage Access to read screen time.")
                if (!(context.getSystemService(Context.USER_SERVICE) as UserManager).isUserUnlocked)
                    throw IllegalStateException("Unlock the phone to read screen time.")
                val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
                val nights = JSArray()
                for (sleepStart in sleepStarts) {
                    val start = sleepStart - 60 * 60 * 1000L
                    val events = manager.queryEvents(start - 24 * 60 * 60 * 1000L, sleepStart)
                        ?: throw IllegalStateException("Android usage history is unavailable.")
                    val screen = ScreenOnTimeline(start, sleepStart)
                    val appsTimeline = UsageTimeline(start, sleepStart, Build.VERSION.SDK_INT >= 29)
                    var appEventsSeen = false
                    val event = UsageEvents.Event()
                    while (events.hasNextEvent()) {
                        events.getNextEvent(event)
                        val change = when (event.eventType) {
                            UsageEvents.Event.ACTIVITY_RESUMED -> UsageChange.RESUME
                            UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED -> UsageChange.PAUSE
                            UsageEvents.Event.SCREEN_INTERACTIVE -> UsageChange.SCREEN_ON
                            UsageEvents.Event.SCREEN_NON_INTERACTIVE -> UsageChange.SCREEN_OFF
                            UsageEvents.Event.KEYGUARD_SHOWN -> UsageChange.LOCK
                            UsageEvents.Event.KEYGUARD_HIDDEN -> UsageChange.UNLOCK
                            UsageEvents.Event.DEVICE_SHUTDOWN, UsageEvents.Event.DEVICE_STARTUP -> UsageChange.RESET
                            else -> null
                        }
                        if (change != null) {
                            if (change == UsageChange.RESUME || change == UsageChange.PAUSE) appEventsSeen = true
                            screen.accept(event.timeStamp, change)
                            appsTimeline.accept(event.timeStamp, change, event.packageName.orEmpty(), event.className.orEmpty())
                        }
                    }
                    appsTimeline.finish()
                    val screenOn = screen.result()
                    val apps = JSArray()
                    for ((pkg, duration) in appsTimeline.apps.entries.filter { it.value > 0 }) {
                        val label = try {
                            val info = context.packageManager.getApplicationInfo(pkg, 0)
                            context.packageManager.getApplicationLabel(info).toString()
                        } catch (_: PackageManager.NameNotFoundException) {
                            pkg
                        }
                        apps.put(JSObject().put("packageName", pkg).put("label", label).put("durationMs", duration))
                    }
                    nights.put(JSObject().put("sleepStart", sleepStart).put("screenOnMs", screenOn ?: JSONObject.NULL)
                        .put("appHistoryAvailable", screenOn != null && (screenOn == 0L || appEventsSeen)).put("apps", apps))
                }
                if (!hasAccess()) throw IllegalStateException("Usage Access was removed. Allow access to read screen time.")
                call.resolve(JSObject().put("nights", nights))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read Android screen time.", "USAGE_READ_FAILED", e)
            }
        }
    }

    @PluginMethod
    fun readDay(call: PluginCall) {
        val daysAgo = call.getInt("daysAgo")
        if (daysAgo == null || daysAgo !in 0..1) {
            call.reject("Choose today or yesterday.", "INVALID_USAGE_DAY")
            return
        }
        scope.launch {
            try {
                if (!hasAccess()) {
                    call.reject("Allow Usage Access to read screen time.", "USAGE_ACCESS_REQUIRED")
                    return@launch
                }
                if (!(context.getSystemService(Context.USER_SERVICE) as UserManager).isUserUnlocked) {
                    call.reject("Unlock the phone to read screen time.", "DEVICE_LOCKED")
                    return@launch
                }
                val now = System.currentTimeMillis()
                val zone = ZoneId.systemDefault()
                val window = usageWindow(daysAgo, now, zone)
                val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
                // Daily UsageStats buckets can extend outside the requested day. Events let us clip at local midnight.
                val events = manager.queryEvents(window.queryStart, window.end)
                    ?: throw IllegalStateException("Android usage history is unavailable. Unlock the phone and try again.")
                val timeline = UsageTimeline(window.start, window.end, Build.VERSION.SDK_INT >= 29)
                val event = UsageEvents.Event()
                while (events.hasNextEvent()) {
                    events.getNextEvent(event)
                    val change = when (event.eventType) {
                        UsageEvents.Event.ACTIVITY_RESUMED -> UsageChange.RESUME
                        UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED -> UsageChange.PAUSE
                        UsageEvents.Event.SCREEN_INTERACTIVE -> UsageChange.SCREEN_ON
                        UsageEvents.Event.SCREEN_NON_INTERACTIVE -> UsageChange.SCREEN_OFF
                        UsageEvents.Event.KEYGUARD_SHOWN -> UsageChange.LOCK
                        UsageEvents.Event.KEYGUARD_HIDDEN -> UsageChange.UNLOCK
                        UsageEvents.Event.DEVICE_SHUTDOWN, UsageEvents.Event.DEVICE_STARTUP -> UsageChange.RESET
                        else -> null
                    }
                    if (change != null) timeline.accept(event.timeStamp, change, event.packageName.orEmpty(), event.className.orEmpty())
                }
                timeline.finish()
                val apps = JSArray()
                for ((pkg, duration) in timeline.apps.entries.filter { it.value > 0 }.sortedWith(
                    compareByDescending<Map.Entry<String, Long>> { it.value }.thenBy { it.key }
                )) {
                    val label = try {
                        val info = context.packageManager.getApplicationInfo(pkg, 0)
                        context.packageManager.getApplicationLabel(info).toString()
                    } catch (_: PackageManager.NameNotFoundException) {
                        // Uninstalled or package-visibility restricted apps still have useful usage history.
                        pkg
                    }
                    apps.put(JSObject().put("packageName", pkg).put("label", label).put("durationMs", duration))
                }
                if (!hasAccess()) {
                    call.reject("Usage Access was removed. Allow access to read screen time.", "USAGE_ACCESS_REQUIRED")
                    return@launch
                }
                call.resolve(JSObject().put("start", window.start).put("end", window.end)
                    .put("timeZone", zone.id).put("totalMs", timeline.totalMs).put("apps", apps))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read Android screen time.", "USAGE_READ_FAILED", e)
            }
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
    }
}
