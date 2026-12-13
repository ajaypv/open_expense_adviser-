package com.expensetracker.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.util.Log
import com.google.android.gms.location.ActivityRecognition
import com.google.android.gms.location.ActivityTransition
import com.google.android.gms.location.ActivityTransitionEvent
import com.google.android.gms.location.ActivityTransitionResult
import com.google.android.gms.location.DetectedActivity
import com.expensetracker.app.journal.AutomaticActivityRules
import com.expensetracker.app.journal.AutomaticActivitySession
import com.expensetracker.app.journal.AutomaticActivityState
import com.expensetracker.app.journal.JournalRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class AutoActivityTransitionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (!ActivityTransitionResult.hasResult(intent)) return
        val result = ActivityTransitionResult.extractResult(intent) ?: return
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                AutoActivityTracker.processingMutex.withLock {
                    process(context.applicationContext, result.transitionEvents)
                }
            } catch (e: Exception) {
                Log.e(TAG, "Could not save an automatically detected activity", e)
            } finally {
                pending.finish()
            }
        }
    }

    private suspend fun process(context: Context, events: List<ActivityTransitionEvent>) {
        val preferences = context.getSharedPreferences(AutoActivityTracker.PREFERENCES, Context.MODE_PRIVATE)
        if (!preferences.getBoolean(AutoActivityTracker.KEY_ENABLED, false)) return

        var state = preferences.getString(AutoActivityTracker.KEY_ACTIVITY, null)?.let { activity ->
            val start = preferences.getLong(AutoActivityTracker.KEY_START, 0L)
            if (start > 0) AutomaticActivityState(activity, start) else null
        }
        val completed = mutableListOf<AutomaticActivitySession>()
        val nowElapsed = SystemClock.elapsedRealtimeNanos()
        val nowWall = System.currentTimeMillis()
        for (event in events.sortedBy { it.elapsedRealTimeNanos }) {
            val activity = when (event.activityType) {
                DetectedActivity.WALKING -> "walking"
                DetectedActivity.RUNNING -> "running"
                DetectedActivity.ON_BICYCLE -> "biking"
                DetectedActivity.STILL -> "still"
                else -> continue
            }
            val eventAt = nowWall - ((nowElapsed - event.elapsedRealTimeNanos).coerceAtLeast(0L) / 1_000_000L)
            val transition = AutomaticActivityRules.apply(
                state,
                activity,
                event.transitionType == ActivityTransition.ACTIVITY_TRANSITION_ENTER,
                eventAt,
            )
            state = transition.state
            transition.completed?.let(completed::add)
        }

        if (completed.isNotEmpty()) {
            val repository = JournalRepository(context) { _, _ -> }
            try {
                completed.forEach { repository.recordAutomaticActivity(it) }
            } finally {
                repository.close()
            }
        }

        val editor = preferences.edit()
        if (state == null) {
            editor.remove(AutoActivityTracker.KEY_ACTIVITY).remove(AutoActivityTracker.KEY_START)
        } else {
            editor.putString(AutoActivityTracker.KEY_ACTIVITY, state.activity)
                .putLong(AutoActivityTracker.KEY_START, state.startMs)
        }
        check(editor.commit()) { "Could not persist automatic activity state." }
    }

    companion object {
        private const val TAG = "JournalAutoActivity"
    }
}

class AutoActivityBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val preferences = context.getSharedPreferences(AutoActivityTracker.PREFERENCES, Context.MODE_PRIVATE)
        if (!preferences.getBoolean(AutoActivityTracker.KEY_ENABLED, false)) return
        AutoActivityTracker.register(context.applicationContext,
            onSuccess = {},
            onFailure = { Log.e("JournalAutoActivity", "Could not restore activity detection after reboot", it) },
        )
    }
}

internal object AutoActivityTracker {
    const val PREFERENCES = "journal_auto_activity"
    const val KEY_ENABLED = "enabled"
    const val KEY_ACTIVITY = "activity"
    const val KEY_START = "start_ms"
    val processingMutex = Mutex()

    fun isEnabled(context: Context) =
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, false)

    fun register(context: Context, onSuccess: () -> Unit, onFailure: (Exception) -> Unit) {
        val request = com.google.android.gms.location.ActivityTransitionRequest(listOf(
            ActivityTransition.Builder().setActivityType(DetectedActivity.WALKING)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER).build(),
            ActivityTransition.Builder().setActivityType(DetectedActivity.WALKING)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_EXIT).build(),
            ActivityTransition.Builder().setActivityType(DetectedActivity.RUNNING)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER).build(),
            ActivityTransition.Builder().setActivityType(DetectedActivity.RUNNING)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_EXIT).build(),
            ActivityTransition.Builder().setActivityType(DetectedActivity.ON_BICYCLE)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER).build(),
            ActivityTransition.Builder().setActivityType(DetectedActivity.ON_BICYCLE)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_EXIT).build(),
            ActivityTransition.Builder().setActivityType(DetectedActivity.STILL)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER).build(),
        ))
        ActivityRecognition.getClient(context).requestActivityTransitionUpdates(request, pendingIntent(context))
            .addOnSuccessListener {
                val saved = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                    .edit().putBoolean(KEY_ENABLED, true).commit()
                if (saved) onSuccess() else onFailure(IllegalStateException("Could not save the activity detection setting."))
            }
            .addOnFailureListener(onFailure)
    }

    fun unregister(context: Context, onSuccess: () -> Unit, onFailure: (Exception) -> Unit) {
        ActivityRecognition.getClient(context).removeActivityTransitionUpdates(pendingIntent(context))
            .addOnSuccessListener {
                CoroutineScope(Dispatchers.IO).launch {
                    processingMutex.withLock {
                        val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                        val activity = preferences.getString(KEY_ACTIVITY, null)
                        val start = preferences.getLong(KEY_START, 0L)
                        if (activity != null && start > 0L) {
                            val session = AutomaticActivityRules.apply(
                                AutomaticActivityState(activity, start), "still", true, System.currentTimeMillis(),
                            ).completed
                            if (session != null) {
                                val repository = JournalRepository(context) { _, _ -> }
                                try {
                                    repository.recordAutomaticActivity(session)
                                } catch (e: Exception) {
                                    onFailure(e)
                                    return@withLock
                                } finally {
                                    repository.close()
                                }
                            }
                        }
                        val editor = preferences.edit().putBoolean(KEY_ENABLED, false)
                            .remove(KEY_ACTIVITY).remove(KEY_START)
                        if (!editor.commit()) {
                            onFailure(IllegalStateException("Could not save the activity detection setting."))
                            return@withLock
                        }
                        onSuccess()
                    }
                }
            }
            .addOnFailureListener(onFailure)
    }

    private fun pendingIntent(context: Context) = android.app.PendingIntent.getBroadcast(
        context,
        REQUEST_CODE,
        Intent(context, AutoActivityTransitionReceiver::class.java).setPackage(context.packageName),
        android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE,
    )

    private const val REQUEST_CODE = 4212
}
