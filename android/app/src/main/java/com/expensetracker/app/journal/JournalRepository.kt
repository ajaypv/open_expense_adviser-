package com.expensetracker.app.journal

import android.content.Context
import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.changes.DeletionChange
import androidx.health.connect.client.changes.UpsertionChange
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseRoute
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Length
import androidx.health.connect.client.request.ChangesTokenRequest
import androidx.room.withTransaction
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId

private data class CacheChange(val updated: List<EntryRow>, val removed: List<String>)

class JournalRepository(context: Context, private val changed: (List<EntryRow>, List<String>) -> Unit) {
    private val context = context.applicationContext
    private val database = JournalDatabase.open(context)
    val dao = database.dao()
    private val mutex = Mutex()
    private val client by lazy { HealthConnectClient.getOrCreate(context) }

    suspend fun granted(): Set<String> = client.permissionController.getGrantedPermissions()

    suspend fun displayRows(rows: List<EntryRow>): List<EntryRow> = rows.map { row ->
        val minimap = dao.minimap(row.id) ?: return@map row
        val points = JSONArray(minimap.points_json)
        val preview = (0 until points.length()).map { index ->
            val point = points.getJSONObject(index)
            RoutePoint(point.getLong("tMs"), point.getDouble("lat"), point.getDouble("lng"), null, null)
        }
        row.withPreview(preview)
    }

    suspend fun route(id: String): List<RoutePoint> = dao.walkPoints(id).map {
        RoutePoint(it.t_ms, it.lat, it.lng, it.acc_m, it.speed_mps)
    }

    suspend fun routeDeleted(id: String): Boolean = dao.corrections().firstOrNull { it.entry_id == id }?.route_deleted == true

    suspend fun finishWalk(walk: ActiveWalkRow) {
        val points = dao.walkPoints(walk.entry_id).map {
            RoutePoint(it.t_ms, it.lat, it.lng, it.acc_m, it.speed_mps)
        }
        val sourceId = walk.entry_id.removePrefix("activity:")
        val now = System.currentTimeMillis()
        val source = context.packageName
        val records = mutableListOf(
            SourceRecord(sourceId, "exercise", walk.start_ms, now, source, now,
                activity = walk.activity, hasRoute = points.isNotEmpty(), origin = "recorded"),
        )
        if (walk.steps > 0) records += SourceRecord("$sourceId:steps", "steps", walk.start_ms, now, source, now, walk.steps.toDouble(), origin = "recorded")
        if (walk.distance_m > 0) records += SourceRecord("$sourceId:distance", "distance", walk.start_ms, now, source, now, walk.distance_m, origin = "recorded")
        val compact = RouteRules.simplify(points)
        val bounds = RouteRules.bounds(compact)
        writeHealthConnectSession(walk, points)
        val change = database.withTransaction {
            dao.putSources(records.map { it.row() })
            if (bounds != null) {
                dao.putMinimap(WalkMinimapRow(walk.entry_id, JSONArray().apply {
                    compact.forEach { put(JSONObject().put("tMs", it.tMs).put("lat", it.lat).put("lng", it.lng)) }
                }.toString(), JSONObject().put("south", bounds.south).put("west", bounds.west)
                    .put("north", bounds.north).put("east", bounds.east).toString()))
            }
            val updated = rebuild()
            dao.deleteActiveWalk()
            updated
        }
        publish(change)
    }

    internal suspend fun recordAutomaticActivity(session: AutomaticActivitySession) {
        val record = SourceRecord(
            id = "automatic:${session.startMs}",
            type = "exercise",
            start = session.startMs,
            end = session.endMs,
            source = "Automatic activity detection",
            modified = session.endMs,
            activity = session.activity,
            origin = "automatic",
        )
        val change = database.withTransaction {
            dao.putSources(listOf(record.row()))
            rebuild()
        }
        publish(change)
    }

    private suspend fun writeHealthConnectSession(walk: ActiveWalkRow, points: List<RoutePoint>) {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) return
        val granted = try {
            client.permissionController.getGrantedPermissions()
        } catch (e: Exception) {
            Log.w("Journal", "Could not check Health Connect write permissions; keeping the walk on this device", e)
            return
        }
        val sessionPermission = HealthPermission.getWritePermission(ExerciseSessionRecord::class)
        if (sessionPermission !in granted) return
        val start = Instant.ofEpochMilli(walk.start_ms)
        val end = Instant.ofEpochMilli(System.currentTimeMillis())
        val routePermission = HealthPermission.PERMISSION_WRITE_EXERCISE_ROUTE in granted
        val routeCandidates = if (routePermission && points.size >= 2) {
            listOf(RouteRules.simplify(points, 1_000), RouteRules.simplify(points, 60), emptyList())
                .distinctBy { it.size }
        } else listOf(emptyList())
        val exerciseType = when (walk.activity) {
            "running" -> ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
            "biking" -> ExerciseSessionRecord.EXERCISE_TYPE_BIKING
            else -> ExerciseSessionRecord.EXERCISE_TYPE_WALKING
        }
        val sourceId = walk.entry_id.removePrefix("activity:")
        val metadata = Metadata.activelyRecorded(
            device = Device(type = Device.TYPE_PHONE),
            clientRecordId = sourceId,
            clientRecordVersion = 0L,
        )
        for (routePoints in routeCandidates) {
            val route = if (routePoints.size >= 2) ExerciseRoute(routePoints.map {
                ExerciseRoute.Location(
                    time = Instant.ofEpochMilli(it.tMs),
                    latitude = it.lat,
                    longitude = it.lng,
                    horizontalAccuracy = it.accM?.let { accuracy -> Length.meters(accuracy) },
                    verticalAccuracy = null,
                    altitude = null,
                )
            }) else null
            try {
                client.insertRecords(listOf(ExerciseSessionRecord(
                    startTime = start,
                    startZoneOffset = ZoneId.systemDefault().rules.getOffset(start),
                    endTime = end,
                    endZoneOffset = ZoneId.systemDefault().rules.getOffset(end),
                    exerciseType = exerciseType,
                    title = when (walk.activity) {
                        "running" -> "Run"
                        "biking" -> "Bike ride"
                        else -> "Walk"
                    },
                    exerciseRoute = route,
                    metadata = metadata,
                )))
                return
            } catch (e: Exception) {
                Log.w("Journal", "Health Connect walk write failed with ${routePoints.size} route points", e)
            }
        }
        Log.w("Journal", "Could not save walk to Health Connect; the local Journal entry is retained")
    }

    suspend fun applyCorrection(id: String, activity: String?, hidden: Boolean, dismiss: Boolean) {
        val row = dao.entry(id) ?: throw IllegalArgumentException("Journal entry was not found.")
        val old = dao.corrections().firstOrNull { it.entry_id == id }
        val json = JSONObject(row.payload)
        val correction = EntryCorrectionRow(
            id, activity ?: old?.activity, if (dismiss) 0 else old?.flags ?: json.optInt("flags"),
            hidden, hidden || (old?.route_deleted ?: false),
        )
        val change = database.withTransaction {
            if (hidden) {
                dao.deleteWalkPoints(id)
                dao.deleteMinimap(id)
            }
            dao.putCorrection(correction)
            rebuild()
        }
        publish(change)
    }

    suspend fun deleteEntry(id: String) {
        if (dao.entry(id) == null) throw IllegalArgumentException("Journal entry was not found.")
        val change = database.withTransaction {
            dao.putTombstone(EntryTombstoneRow(id, System.currentTimeMillis()))
            dao.deleteWalkPoints(id)
            dao.deleteMinimap(id)
            rebuild()
        }
        publish(change)
    }

    suspend fun deleteRoute(id: String) {
        if (dao.entry(id) == null) throw IllegalArgumentException("Journal entry was not found.")
        val old = dao.corrections().firstOrNull { it.entry_id == id }
        val change = database.withTransaction {
            dao.deleteWalkPoints(id)
            dao.deleteMinimap(id)
            dao.putCorrection(EntryCorrectionRow(id, old?.activity, old?.flags ?: 0, old?.hidden ?: false, true))
            dao.entry(id)?.let { CacheChange(listOf(it), emptyList()) }
        }
        if (change != null) publish(change)
    }

    private suspend fun pruneExpiredRoutes() {
        val cutoff = System.currentTimeMillis() - ROUTE_RETENTION_DAYS * DAY
        val ids = dao.expiredWalkRoutes(cutoff)
        if (ids.isEmpty()) return
        val corrections = dao.corrections().associateBy { it.entry_id }
        database.withTransaction {
            for (id in ids) {
                val old = corrections[id]
                val row = dao.entry(id) ?: continue
                val payload = JSONObject(row.payload)
                dao.putCorrection(EntryCorrectionRow(
                    id,
                    old?.activity ?: payload.optString("activityType").takeIf { it.isNotEmpty() },
                    old?.flags ?: payload.optInt("flags"),
                    old?.hidden ?: false,
                    true,
                ))
                dao.deleteWalkPoints(id)
            }
        }
    }

    suspend fun refresh(start: Long?, end: Long?): Map<String, Int> = mutex.withLock {
        pruneExpiredRoutes()
        val granted = granted()
        val types = JOURNAL_TYPES.filterValues { HealthPermission.getReadPermission(it) in granted }
        if (types.isEmpty()) throw SecurityException("Allow activity, sleep or weight access in Health Connect.")
        val before = dao.entries().associate { it.id to it.payload }
        val now = Instant.now().toEpochMilli()
        // Revoked types retain their offline entries, but must be re-read if access is later restored.
        for (type in JOURNAL_TYPES.keys - types.keys) {
            dao.deleteToken(type)
            dao.deleteRanges(type)
        }
        for ((name, type) in types) {
            val stored = dao.token(name)
            if (start != null && end != null) {
                fill(name, start, end)
            }
            if (stored == null || !stored.initialized) {
                val pending = if (stored == null || now - stored.saved_ms >= 29 * DAY) {
                    val token = client.getChangesToken(ChangesTokenRequest(setOf(type)))
                    database.withTransaction {
                        dao.deleteRanges(name)
                        dao.putToken(TokenRow(name, token, now, initialized = false))
                    }
                    TokenRow(name, token, now, initialized = false)
                } else stored
                fill(name, pending.saved_ms - 30 * DAY, pending.saved_ms, resume = true)
                dao.putToken(pending.copy(initialized = true))
            } else {
                var token = stored.token
                var more: Boolean
                do {
                    val response = try {
                        client.getChanges(token)
                    } catch (invalid: IllegalArgumentException) {
                        Log.w("Journal", "Invalid changes token for $name; rebuilding recent cache", invalid)
                        null
                    }
                    if (response == null || response.changesTokenExpired) {
                        val fresh = client.getChangesToken(ChangesTokenRequest(setOf(type)))
                        // Reconcile the accessible 30-day range, including deletions, without touching older cache.
                        fill(name, now - 30 * DAY, now)
                        dao.putToken(TokenRow(name, fresh, now))
                        break
                    }
                    var delta: CacheChange? = null
                    database.withTransaction {
                        for (change in response.changes) {
                            when (change) {
                                is UpsertionChange -> normalize(change.record)?.let { dao.putSources(listOf(it.row())) }
                                is DeletionChange -> dao.deleteSource(name, change.recordId)
                            }
                        }
                        if (response.changes.isNotEmpty()) delta = rebuild()
                        dao.putToken(TokenRow(name, response.nextChangesToken, now))
                    }
                    publish(delta)
                    token = response.nextChangesToken
                    more = response.hasMore
                } while (more)
            }
        }
        val after = dao.entries().associate { it.id to it.payload }
        mapOf(
            "added" to (after.keys - before.keys).size,
            "updated" to after.count { (id, payload) -> before.containsKey(id) && before[id] != payload },
            "removed" to (before.keys - after.keys).size,
        )
    }

    private suspend fun fill(name: String, start: Long, end: Long, resume: Boolean = false) {
        val completed = if (resume) dao.ranges(name).map { it.start_ms to it.end_ms }.toSet() else emptySet()
        var until = end
        while (until > start) {
            val from = maxOf(start, until - 7 * DAY)
            if (from to until in completed) {
                until = from
                continue
            }
            val rows = readWindow(client, JOURNAL_TYPES.getValue(name), from, until)
            var delta: CacheChange? = null
            database.withTransaction {
                dao.deleteRange(name, from, until)
                dao.putSources(rows)
                dao.putRange(RangeRow(name, from, until, System.currentTimeMillis()))
                delta = rebuild()
            }
            publish(delta)
            until = from
        }
    }

    private fun publish(delta: CacheChange?) {
        if (delta != null && (delta.updated.isNotEmpty() || delta.removed.isNotEmpty())) {
            changed(delta.updated, delta.removed)
        }
    }

    private suspend fun rebuild(): CacheChange {
        val old = dao.entries().associateBy { it.id }
        val records = dao.sources().map { it.record() }
        val built = JournalBuilder.build(records)
        val recent = built.filter { it.end >= System.currentTimeMillis() - 7 * DAY }
        val findings = ConsistencyRules.inspect(recent, records)
        val corrections = dao.corrections().associateBy { it.entry_id }
        val tombstones = dao.tombstones().map { it.entry_id }.toSet()
        val entries = built.filterNot { it.id in tombstones }.map { entry ->
            val correction = corrections[entry.id]
            val finding = findings[entry.id]
            val flags = correction?.flags ?: if (finding != null) 1 else 0
            val previousIssue = old[entry.id]?.payload?.let { JSONObject(it).optString("consistency").takeIf(String::isNotEmpty) }
            entry.copy(
                activityType = correction?.activity ?: entry.activityType,
                flags = flags,
                consistency = if (flags > 0) finding ?: previousIssue else null,
            ).row(flags, correction?.hidden ?: false)
        }
        val filtered = records.count { it.type == "exercise" && it.end - it.start < SessionRules.MIN_DURATION }
        val ids = entries.map { it.id }.toSet()
        val deleted = old.keys - ids
        val updates = entries.filter { old[it.id] != it }
        // Keep SQLite's parameter count bounded for long histories.
        deleted.toList().chunked(500).forEach { dao.deleteEntries(it) }
        dao.putEntries(updates)
        Log.d("Journal", "Built ${entries.size} entries; ${updates.size} changed; filtered $filtered short sessions")
        return CacheChange(updates, deleted.toList())
    }

    fun close() = database.close()

    companion object {
        const val DAY = 86_400_000L
        private const val ROUTE_RETENTION_DAYS = 90L
    }
}
