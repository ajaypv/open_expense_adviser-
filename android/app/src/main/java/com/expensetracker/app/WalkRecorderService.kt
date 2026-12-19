package com.expensetracker.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.room.withTransaction
import com.expensetracker.app.journal.ActiveWalkRow
import com.expensetracker.app.journal.JournalDatabase
import com.expensetracker.app.journal.JournalRepository
import com.expensetracker.app.journal.WalkPointRow
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.math.*

class WalkRecorderService : Service(), LocationListener, SensorEventListener {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var database: JournalDatabase
    private lateinit var sensorManager: SensorManager
    private lateinit var locationManager: LocationManager
    private var walk: ActiveWalkRow? = null
    private var previousLocation: Location? = null
    private var lastPointAt = 0L
    private val pointWriteMutex = Mutex()
    private val pendingPoints = mutableListOf<WalkPointRow>()
    private var pendingDistanceM = 0.0
    private var lastPointFlushAt = 0L
    private var locationIntervalMs = 1_000L

    override fun onCreate() {
        super.onCreate()
        database = JournalDatabase.open(applicationContext)
        sensorManager = getSystemService(SENSOR_SERVICE) as SensorManager
        locationManager = getSystemService(LOCATION_SERVICE) as LocationManager
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> finishWalk()
            ACTION_START -> {
                startForeground(NOTIFICATION_ID, notification("Preparing walk…"))
                serviceScope.launch {
                    val activity = intent.getStringExtra(EXTRA_ACTIVITY) ?: "walking"
                    val now = System.currentTimeMillis()
                    val current = database.dao().activeWalk() ?: ActiveWalkRow(
                        entry_id = "activity:${java.util.UUID.randomUUID()}",
                        start_ms = now,
                        activity = activity,
                    ).also { database.dao().putWalk(it) }
                    walk = current
                    lastPointFlushAt = now
                    beginSensors()
                    broadcastTick(null)
                }
            }
            else -> {
                startForeground(NOTIFICATION_ID, notification("Resuming walk…"))
                serviceScope.launch {
                    walk = database.dao().activeWalk()
                    if (walk == null) stopSelf() else {
                        lastPointFlushAt = System.currentTimeMillis()
                        beginSensors()
                        broadcastTick(null)
                    }
                }
            }
        }
        return START_STICKY
    }

    private fun beginSensors() {
        val active = walk ?: return
        val canReadSteps = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
        if (canReadSteps) {
            val stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
            if (stepSensor != null) {
                if (!sensorManager.registerListener(this, stepSensor, SensorManager.SENSOR_DELAY_NORMAL)) {
                    Log.w(TAG, "Step sensor could not be registered; continuing route-only recording")
                }
            } else {
                Log.i(TAG, "No step counter sensor is available; continuing route-only recording")
            }
        } else {
            Log.i(TAG, "Activity-recognition permission is unavailable; continuing route-only recording")
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "Precise location was revoked while recording")
            finishWalk()
            return
        }
        try {
            requestLocationUpdates(locationIntervalMs)
        } catch (e: SecurityException) {
            Log.w(TAG, "Location permission was revoked while recording", e)
            finishWalk()
        }
        val title = if (active.activity == "running") "Run in progress" else if (active.activity == "biking") "Bike ride in progress" else "Walk in progress"
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification(title))
    }

    override fun onLocationChanged(location: Location) {
        val active = walk ?: return
        if (location.time < active.start_ms || location.time <= lastPointAt) return
        if (!location.hasAccuracy() || location.accuracy > MAX_ACCURACY_M || location.isFromMockProvider) return
        val previous = previousLocation
        var addedDistance = 0.0
        var measuredSpeed = if (location.hasSpeed()) location.speed.toDouble() else 0.0
        if (previous != null) {
            val distance = previous.distanceTo(location).toDouble()
            val maxSpeed = if (active.activity == "biking") MAX_BIKE_SPEED_MPS else MAX_WALK_SPEED_MPS
            val elapsed = (location.time - previous.time).coerceAtLeast(1L) / 1_000.0
            if (distance > MAX_POINT_GAP_M || distance / elapsed > maxSpeed) return
            addedDistance = distance
            if (!location.hasSpeed()) measuredSpeed = distance / elapsed
        }
        previousLocation = location
        lastPointAt = location.time
        val nextInterval = if (measuredSpeed < STATIONARY_SPEED_MPS) 5_000L else 1_000L
        if (nextInterval != locationIntervalMs) {
            locationIntervalMs = nextInterval
            requestLocationUpdates(nextInterval)
        }
        val row = WalkPointRow(active.entry_id, location.time, location.latitude, location.longitude,
            location.accuracy.toDouble(), if (location.hasSpeed()) location.speed.toDouble() else null)
        pendingPoints += row
        pendingDistanceM += addedDistance
        if (pendingPoints.size >= POINT_BATCH_SIZE || System.currentTimeMillis() - lastPointFlushAt >= POINT_FLUSH_MS) {
            flushPendingPoints()
        }
        broadcastTick(location)
    }

    override fun onSensorChanged(event: SensorEvent) {
        val current = event.values.firstOrNull() ?: return
        serviceScope.launch {
            val latest = database.dao().activeWalk() ?: return@launch
            val base = latest.sensor_base ?: current
            val adjustedBase = if (latest.sensor_last != null && current < latest.sensor_last) current - latest.steps else base
            val steps = max(latest.steps, (current - adjustedBase).toLong().coerceAtLeast(0L))
            val updated = latest.copy(steps = steps, sensor_base = adjustedBase, sensor_last = current)
            database.dao().putWalk(updated)
            walk = updated
            broadcastTick(null)
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    @Suppress("DEPRECATION")
    override fun onProviderEnabled(provider: String) = Unit
    @Suppress("DEPRECATION")
    override fun onProviderDisabled(provider: String) = Unit

    private fun broadcastTick(location: Location?) {
        val active = walk ?: return
        val intent = Intent(ACTION_EVENT).setPackage(packageName)
            .putExtra("event", "walkTick")
            .putExtra("entryId", active.entry_id)
            .putExtra("activity", active.activity)
            .putExtra("steps", active.steps)
            .putExtra("distanceM", active.distance_m + pendingDistanceM)
            .putExtra("startedAt", active.start_ms)
            .putExtra("durationMs", System.currentTimeMillis() - active.start_ms)
        if (location != null) {
            intent.putExtra("tMs", location.time).putExtra("lat", location.latitude).putExtra("lng", location.longitude)
        }
        sendBroadcast(intent)
    }

    private fun finishWalk() {
        sensorManager.unregisterListener(this)
        locationManager.removeUpdates(this)
        val finalPoints = pendingPoints.toList()
        val finalDistance = pendingDistanceM
        pendingPoints.clear()
        pendingDistanceM = 0.0
        serviceScope.launch {
            try {
                pointWriteMutex.withLock { writePointBatch(finalPoints, finalDistance) }
                val active = database.dao().activeWalk()
                if (active != null) {
                    val repository = JournalRepository(applicationContext) { _, _ -> }
                    try {
                        repository.finishWalk(active)
                    } finally {
                        repository.close()
                    }
                    sendBroadcast(Intent(ACTION_EVENT).setPackage(packageName)
                        .putExtra("event", "walkStopped").putExtra("entryId", active.entry_id))
                }
            } catch (e: Exception) {
                Log.e(TAG, "Could not save recorded walk", e)
                sendBroadcast(Intent(ACTION_EVENT).setPackage(packageName)
                    .putExtra("event", "walkError").putExtra("message", e.message ?: "Could not save the walk."))
            } finally {
                stopForeground(true)
                stopSelf()
            }
        }
    }

    private fun flushPendingPoints() {
        if (pendingPoints.isEmpty()) return
        val points = pendingPoints.toList()
        val distance = pendingDistanceM
        pendingPoints.clear()
        pendingDistanceM = 0.0
        lastPointFlushAt = System.currentTimeMillis()
        serviceScope.launch {
            pointWriteMutex.withLock { writePointBatch(points, distance) }
            broadcastTick(null)
        }
    }

    private suspend fun writePointBatch(points: List<WalkPointRow>, distanceM: Double) {
        if (points.isEmpty()) return
        database.withTransaction {
            database.dao().putWalkPoints(points)
            val latest = database.dao().activeWalk() ?: return@withTransaction
            val updated = latest.copy(distance_m = latest.distance_m + distanceM)
            database.dao().putWalk(updated)
            walk = updated
        }
    }

    @Suppress("MissingPermission")
    private fun requestLocationUpdates(intervalMs: Long) {
        try {
            locationManager.removeUpdates(this)
            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, intervalMs, 5f, this, Looper.getMainLooper())
            }
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, maxOf(5_000L, intervalMs), 10f, this, Looper.getMainLooper())
            }
        } catch (e: SecurityException) {
            Log.w(TAG, "Location permission was revoked while recording", e)
            finishWalk()
        }
    }

    private fun notification(title: String): Notification {
        val stop = Intent(this, WalkRecorderService::class.java).setAction(ACTION_STOP)
        val pending = PendingIntent.getService(this, 1, stop,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle(title)
            .setContentText("Route and steps are saved on this device.")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(0, "Stop", pending)
            .build()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Walk recording", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "Shows when a walk or run is being recorded."
                },
            )
        }
    }

    override fun onDestroy() {
        sensorManager.unregisterListener(this)
        locationManager.removeUpdates(this)
        serviceScope.cancel()
        database.close()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_EVENT = "com.opendots.lifebook.JOURNAL_WALK"
        const val ACTION_START = "com.opendots.lifebook.JOURNAL_WALK_START"
        const val ACTION_STOP = "com.opendots.lifebook.JOURNAL_WALK_STOP"
        const val EXTRA_ACTIVITY = "activity"
        private const val CHANNEL_ID = "journal_walk"
        private const val NOTIFICATION_ID = 4211
        private const val TAG = "JournalWalk"
        private const val MAX_ACCURACY_M = 30f
        private const val STATIONARY_SPEED_MPS = 0.5
        private const val MAX_POINT_GAP_M = 100.0
        private const val MAX_WALK_SPEED_MPS = 12.0
        private const val MAX_BIKE_SPEED_MPS = 40.0
        private const val POINT_BATCH_SIZE = 10
        private const val POINT_FLUSH_MS = 10_000L

        fun start(context: Context, activity: String) {
            val intent = Intent(context, WalkRecorderService::class.java)
                .setAction(ACTION_START).putExtra(EXTRA_ACTIVITY, activity)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.startService(Intent(context, WalkRecorderService::class.java).setAction(ACTION_STOP))
        }
    }
}
