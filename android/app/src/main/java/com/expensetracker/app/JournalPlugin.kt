package com.expensetracker.app

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.database.sqlite.SQLiteException
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.contracts.ExerciseRouteRequestContract
import androidx.health.connect.client.records.ExerciseRouteResult
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.permission.HealthPermission
import com.expensetracker.app.journal.JOURNAL_TYPES
import com.expensetracker.app.journal.JournalRepository
import com.expensetracker.app.journal.JournalRefreshWorker
import com.expensetracker.app.journal.RoutePoint
import com.getcapacitor.*
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import kotlinx.coroutines.*

@CapacitorPlugin(
    name = "Journal",
    permissions = [
        Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION]),
        Permission(alias = "activityRecognition", strings = [Manifest.permission.ACTIVITY_RECOGNITION]),
        Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS]),
    ],
)
class JournalPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var repository: JournalRepository
    private var receiverRegistered = false
    private val walkReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val event = intent.getStringExtra("event") ?: return
            val data = JSObject().put("event", event)
            for (key in listOf("entryId", "activity", "steps", "distanceM", "durationMs", "startedAt", "tMs", "lat", "lng", "message")) {
                if (intent.hasExtra(key)) data.put(key, intent.extras?.get(key))
            }
            notifyListeners("walkEvent", data)
        }
    }

    override fun load() {
        repository = JournalRepository(context) { updated, removed ->
            notifyListeners("journalChanged", JSObject()
                .put("updated", JSArray(updated.map { JSObject(it.payload) })).put("removedIds", JSArray(removed)))
        }
        JournalRefreshWorker.schedule(context)
        ContextCompat.registerReceiver(context, walkReceiver, IntentFilter(WalkRecorderService.ACTION_EVENT), ContextCompat.RECEIVER_NOT_EXPORTED)
        receiverRegistered = true
    }

    private fun available() = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

    private fun run(call: PluginCall, block: suspend () -> JSObject) {
        scope.launch {
            try {
                call.resolve(block())
            } catch (e: CancellationException) {
                call.reject("Journal refresh paused. Open Journal to try again.", "SYNC_INTERRUPTED")
                throw e
            } catch (e: Exception) {
                Log.e("Journal", "Journal operation failed", e)
                val code = when (e) {
                    is SecurityException -> "NO_PERMISSION"
                    is SQLiteException -> "STORAGE"
                    is IllegalArgumentException -> "INVALID_ARGUMENT"
                    else -> if (!available()) "NO_HEALTH_CONNECT" else "SYNC_FAILED"
                }
                call.reject(e.message ?: "Journal could not be read. Try again.", code, e)
            }
        }
    }

    @PluginMethod
    fun status(call: PluginCall) = run(call) {
        val available = available()
        val granted = if (available) repository.granted() else emptySet()
        JSObject().put("available", available)
            .put("granted", JSArray(JOURNAL_TYPES.filterValues { HealthPermission.getReadPermission(it) in granted }.keys.toList()))
            .put("routeRead", "android.permission.health.READ_EXERCISE_ROUTES" in granted)
            .put("routeWrite", HealthPermission.PERMISSION_WRITE_EXERCISE_ROUTE in granted)
            .put("background", HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND in granted)
            .put("history", HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY in granted)
    }

    @PluginMethod
    fun getEntries(call: PluginCall) = run(call) {
        val offset = call.getInt("offset", 0) ?: 0
        val limit = call.getInt("limit", 20) ?: 20
        require(offset >= 0 && limit in 1..100) { "Offset must be non-negative and limit must be 1 to 100." }
        val kinds = call.getArray("kinds")?.toList<String>() ?: listOf("activity", "sleep", "weight")
        require(kinds.isNotEmpty() && kinds.all { it in listOf("activity", "sleep", "weight") }) { "Unknown Journal kind." }
        val afterId = call.getString("afterId")
        val rows = if (afterId != null) {
            val anchor = repository.dao.entry(afterId)
            require(anchor != null) { "This page changed. Refresh Journal to continue." }
            repository.dao.after(anchor.end_ms, anchor.id, limit + 1, kinds)
        } else repository.dao.page(offset, limit + 1, kinds)
        JSObject().put("entries", JSArray(repository.displayRows(rows.take(limit)).map { JSObject(it.payload) }))
            .put("hasMore", rows.size > limit).put("total", repository.dao.count(kinds))
    }

    @PluginMethod
    fun refresh(call: PluginCall) = run(call) {
        check(available()) { "Health Connect is unavailable. Install or update it to sync Journal." }
        val range = call.getString("scope", "recent")
        require(range == "recent" || range == "range") { "Unknown refresh scope." }
        val start = if (range == "range") call.getLong("start") else null
        val end = if (range == "range") call.getLong("end") else null
        if (range == "range") require(start != null && end != null && start < end && end - start <= 366 * JournalRepository.DAY) {
            "Provide a valid range of at most one year."
        }
        JSObject().apply { repository.refresh(start, end).forEach { (key, value) -> put(key, value) } }
    }

    @PluginMethod
    fun requestHealthPermissions(call: PluginCall) {
        val names = call.getArray("permissions")?.toList<String>() ?: emptyList()
        val permissions = mutableSetOf<String>()
        names.forEach { name ->
            when (name) {
                "readRoute" -> {
                    call.reject("Route access is granted per session when you open its map.", "INVALID_ARGUMENT")
                    return
                }
                "writeRoute" -> {
                    permissions += HealthPermission.PERMISSION_WRITE_EXERCISE_ROUTE
                    permissions += HealthPermission.getWritePermission(ExerciseSessionRecord::class)
                }
                "writeExercise" -> permissions += HealthPermission.getWritePermission(ExerciseSessionRecord::class)
                "background" -> permissions += HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
                "history" -> permissions += HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY
                else -> call.reject("Unknown Journal permission.", "INVALID_ARGUMENT").also { return }
            }
        }
        if (permissions.isEmpty()) {
            call.reject("Choose at least one Journal permission.", "INVALID_ARGUMENT")
            return
        }
        scope.launch {
            try {
                if (!available()) throw IllegalStateException("Health Connect is unavailable.")
                val granted = repository.granted()
                val missing = permissions - granted
                if (missing.isEmpty()) {
                    call.resolve(permissionsReply(granted))
                } else {
                    val contract = PermissionController.createRequestPermissionResultContract()
                    startActivityForResult(call, contract.createIntent(context, missing), "healthPermissionsResult")
                }
            } catch (e: Exception) {
                Log.e("Journal", "Could not request Health Connect permissions", e)
                call.reject(e.message ?: "Health Connect permissions could not be requested.", "PERMISSION_REQUEST_FAILED", e)
            }
        }
    }

    @ActivityCallback
    private fun healthPermissionsResult(call: PluginCall, result: ActivityResult) {
        scope.launch {
            try {
                val contract = PermissionController.createRequestPermissionResultContract()
                val returned = contract.parseResult(result.resultCode, result.data)
                call.resolve(permissionsReply(returned ?: repository.granted()))
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read the Health Connect permission result.", "PERMISSION_REQUEST_FAILED", e)
            }
        }
    }

    private fun permissionsReply(granted: Set<String>) = JSObject()
        .put("granted", JSArray(granted.toList()))
        .put("canWriteExercise", HealthPermission.getWritePermission(ExerciseSessionRecord::class) in granted)
        .put("canWriteRoute", HealthPermission.PERMISSION_WRITE_EXERCISE_ROUTE in granted)

    @PluginMethod
    fun startWalk(call: PluginCall) {
        val activity = call.getString("activity", "walking") ?: "walking"
        if (activity !in listOf("walking", "running", "biking")) {
            call.reject("Choose walking, running or biking.", "INVALID_ARGUMENT")
            return
        }
        val missing = listOf("location", "activityRecognition", "notifications")
            .filter { getPermissionState(it) != PermissionState.GRANTED }
        if (missing.isNotEmpty()) {
            requestPermissionForAliases(missing.toTypedArray(), call, "walkPermissionResult")
        } else beginWalk(call, activity)
    }

    @PermissionCallback
    private fun walkPermissionResult(call: PluginCall) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Precise location is needed to record a route.", "LOCATION_PERMISSION_DENIED")
            return
        }
        beginWalk(call, call.getString("activity", "walking") ?: "walking")
    }

    private fun beginWalk(call: PluginCall, activity: String) {
        try {
            WalkRecorderService.start(context, activity)
            call.resolve(JSObject().put("started", true))
        } catch (e: Exception) {
            Log.e("Journal", "Could not start route recording", e)
            call.reject(e.message ?: "Could not start route recording.", "WALK_START_FAILED", e)
        }
    }

    @PluginMethod
    fun stopWalk(call: PluginCall) {
        try {
            WalkRecorderService.stop(context)
            call.resolve(JSObject().put("stopping", true))
        } catch (e: Exception) {
            call.reject(e.message ?: "Could not stop route recording.", "WALK_STOP_FAILED", e)
        }
    }

    @PluginMethod
    fun automaticActivityStatus(call: PluginCall) {
        val permissionGranted = getPermissionState("activityRecognition") == PermissionState.GRANTED
        call.resolve(JSObject().put("enabled", permissionGranted && AutoActivityTracker.isEnabled(context)))
    }

    @PluginMethod
    fun setAutomaticActivityDetection(call: PluginCall) {
        val enabled = call.getBoolean("enabled")
        if (enabled == null) {
            call.reject("Choose whether automatic activity detection is enabled.", "INVALID_ARGUMENT")
            return
        }
        if (!enabled) {
            AutoActivityTracker.unregister(
                context,
                onSuccess = { call.resolve(JSObject().put("enabled", false)) },
                onFailure = { call.reject(it.message ?: "Could not turn off automatic activity detection.", "AUTO_DETECTION_FAILED", it) },
            )
            return
        }
        if (getPermissionState("activityRecognition") != PermissionState.GRANTED) {
            requestPermissionForAliases(arrayOf("activityRecognition"), call, "automaticActivityPermissionResult")
            return
        }
        enableAutomaticActivityDetection(call)
    }

    @PermissionCallback
    private fun automaticActivityPermissionResult(call: PluginCall) {
        if (getPermissionState("activityRecognition") != PermissionState.GRANTED) {
            call.reject("Activity recognition permission is required for automatic detection.", "ACTIVITY_RECOGNITION_DENIED")
            return
        }
        enableAutomaticActivityDetection(call)
    }

    private fun enableAutomaticActivityDetection(call: PluginCall) {
        AutoActivityTracker.register(
            context,
            onSuccess = { call.resolve(JSObject().put("enabled", true)) },
            onFailure = { call.reject(it.message ?: "Could not start automatic activity detection.", "AUTO_DETECTION_FAILED", it) },
        )
    }

    @PluginMethod
    fun walkStatus(call: PluginCall) = run(call) {
        val walk = repository.dao.activeWalk()
        if (walk == null) JSObject().put("active", false) else JSObject()
            .put("active", true).put("entryId", walk.entry_id).put("activity", walk.activity)
            .put("startedAt", walk.start_ms).put("steps", walk.steps).put("distanceM", walk.distance_m)
            .put("points", JSArray(repository.route(walk.entry_id).map {
                JSObject().put("tMs", it.tMs).put("lat", it.lat).put("lng", it.lng)
                    .put("accM", it.accM).put("speedMps", it.speedMps)
            }))
    }

    @PluginMethod
    fun getRoute(call: PluginCall) {
        val id = call.getString("id")
        if (id.isNullOrBlank()) {
            call.reject("A Journal entry id is required.", "INVALID_ARGUMENT")
            return
        }
        scope.launch {
            try {
                val local = repository.route(id)
                if (local.isNotEmpty()) {
                    call.resolve(routeResult(local))
                    return@launch
                }
                if (repository.routeDeleted(id)) {
                    call.resolve(routeResult(emptyList()))
                    return@launch
                }
                if (!available()) throw IllegalStateException("Health Connect is unavailable.")
                val granted = repository.granted()
                val required = setOf(
                    HealthPermission.getReadPermission(ExerciseSessionRecord::class),
                )
                val missing = required - granted
                if (missing.isNotEmpty()) {
                    val contract = PermissionController.createRequestPermissionResultContract()
                    startActivityForResult(call, contract.createIntent(context, missing), "routePermissionResult")
                    return@launch
                }
                readHealthConnectRoute(call)
            } catch (e: Exception) {
                Log.e("Journal", "Could not read exercise route", e)
                call.reject(e.message ?: "The route could not be read.", "ROUTE_READ_FAILED", e)
            }
        }
    }

    @ActivityCallback
    private fun routePermissionResult(call: PluginCall, result: ActivityResult) {
        scope.launch {
            try {
                val permissions = PermissionController.createRequestPermissionResultContract().parseResult(result.resultCode, result.data)
                    ?: repository.granted()
                readHealthConnectRoute(call)
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read the exercise route.", "ROUTE_READ_FAILED", e)
            }
        }
    }

    private suspend fun readHealthConnectRoute(call: PluginCall) {
        val entryId = call.getString("id") ?: throw IllegalArgumentException("A Journal entry id is required.")
        val recordId = entryId.removePrefix("activity:")
        if (recordId.startsWith("steps:")) {
            call.resolve(routeResult(emptyList()))
            return
        }
        val record = HealthConnectClient.getOrCreate(context).readRecord(ExerciseSessionRecord::class, recordId).record
        when (val result = record.exerciseRouteResult) {
            is ExerciseRouteResult.Data -> call.resolve(routeResult(result.exerciseRoute.route.orEmpty().map {
                RoutePoint(it.time.toEpochMilli(), it.latitude, it.longitude, it.horizontalAccuracy?.inMeters, null)
            }))
            is ExerciseRouteResult.ConsentRequired -> {
                val intent = ExerciseRouteRequestContract().createIntent(context, recordId)
                startActivityForResult(call, intent, "exerciseRouteResult")
            }
            is ExerciseRouteResult.NoData -> call.resolve(routeResult(emptyList()))
            else -> call.resolve(routeResult(emptyList()))
        }
    }

    @ActivityCallback
    private fun exerciseRouteResult(call: PluginCall, result: ActivityResult) {
        val route = ExerciseRouteRequestContract().parseResult(result.resultCode, result.data)
        call.resolve(routeResult(route?.route.orEmpty().map {
            RoutePoint(it.time.toEpochMilli(), it.latitude, it.longitude, it.horizontalAccuracy?.inMeters, null)
        }))
    }

    private fun routeResult(points: List<RoutePoint>) = JSObject().put("points", JSArray(points.map {
        JSObject().put("tMs", it.tMs).put("lat", it.lat).put("lng", it.lng)
            .put("accM", it.accM).put("speedMps", it.speedMps)
    })).put("available", points.isNotEmpty())

    @PluginMethod
    fun applyCorrection(call: PluginCall) = run(call) {
        val id = call.getString("id") ?: throw IllegalArgumentException("A Journal entry id is required.")
        val activity = call.getString("activity")
        if (activity != null && activity !in listOf("walking", "running", "biking", "swimming", "hiking", "yoga", "workout")) {
            throw IllegalArgumentException("Unknown activity type.")
        }
        val hidden = call.getBoolean("hidden", false) ?: false
        val dismiss = call.getBoolean("dismiss", false) ?: false
        repository.applyCorrection(id, activity, hidden, dismiss)
        JSObject().put("saved", true)
    }

    @PluginMethod
    fun deleteRoute(call: PluginCall) = run(call) {
        val id = call.getString("id") ?: throw IllegalArgumentException("A Journal entry id is required.")
        repository.deleteRoute(id)
        JSObject().put("deleted", true)
    }

    @PluginMethod
    fun deleteEntry(call: PluginCall) = run(call) {
        val id = call.getString("id") ?: throw IllegalArgumentException("A Journal entry id is required.")
        repository.deleteEntry(id)
        JSObject().put("deleted", true)
    }

    override fun handleOnPause() {
        scope.coroutineContext.cancelChildren()
    }

    override fun handleOnDestroy() {
        scope.cancel()
        if (receiverRegistered) {
            context.unregisterReceiver(walkReceiver)
            receiverRegistered = false
        }
        // Closing after cancellation completes avoids racing an in-flight Room transaction.
        CoroutineScope(Dispatchers.IO).launch {
            scope.coroutineContext[Job]?.join()
            repository.close()
        }
    }
}
