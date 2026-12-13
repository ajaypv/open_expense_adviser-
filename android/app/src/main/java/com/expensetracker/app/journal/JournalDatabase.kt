package com.expensetracker.app.journal

import android.content.Context
import androidx.room.*
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import org.json.JSONArray
import org.json.JSONObject

@Entity(tableName = "journal_entries", indices = [Index(value = ["end_ms"])])
data class EntryRow(
    @PrimaryKey val id: String,
    val kind: String,
    val end_ms: Long,
    val payload: String,
    @ColumnInfo(defaultValue = "0") val hidden: Boolean = false,
)

// Source IDs must survive merging: HC deletions contain only the original record ID.
@Entity(tableName = "source_records", primaryKeys = ["type", "id"])
data class SourceRow(val type: String, val id: String, val start_ms: Long, val end_ms: Long, val payload: String)

@Entity(tableName = "synced_ranges", primaryKeys = ["data_type", "start_ms", "end_ms"])
data class RangeRow(val data_type: String, val start_ms: Long, val end_ms: Long, val read_ms: Long)

@Entity(tableName = "change_tokens")
data class TokenRow(@PrimaryKey val data_type: String, val token: String, val saved_ms: Long, val initialized: Boolean = true)

@Entity(tableName = "walk_points", primaryKeys = ["entry_id", "t_ms"], indices = [Index(value = ["entry_id"])])
data class WalkPointRow(val entry_id: String, val t_ms: Long, val lat: Double, val lng: Double, val acc_m: Double?, val speed_mps: Double?)

@Entity(tableName = "active_walk")
data class ActiveWalkRow(
    @PrimaryKey val id: String = "active",
    val entry_id: String,
    val start_ms: Long,
    val activity: String,
    val steps: Long = 0,
    val distance_m: Double = 0.0,
    val sensor_base: Float? = null,
    val sensor_last: Float? = null,
)

@Entity(tableName = "walk_minimaps")
data class WalkMinimapRow(@PrimaryKey val entry_id: String, val points_json: String, val bounds_json: String)

@Entity(tableName = "entry_corrections")
data class EntryCorrectionRow(
    @PrimaryKey val entry_id: String,
    val activity: String?,
    val flags: Int,
    val hidden: Boolean,
    val route_deleted: Boolean,
)

@Entity(tableName = "entry_tombstones")
data class EntryTombstoneRow(@PrimaryKey val entry_id: String, val deleted_ms: Long)

@Dao
interface JournalDao {
    @Query("SELECT * FROM journal_entries WHERE hidden = 0 AND kind IN (:kinds) ORDER BY end_ms DESC, id ASC LIMIT :limit OFFSET :offset")
    suspend fun page(offset: Int, limit: Int, kinds: List<String>): List<EntryRow>
    @Query("SELECT * FROM journal_entries WHERE id = :id")
    suspend fun entry(id: String): EntryRow?
    @Query("SELECT * FROM journal_entries WHERE hidden = 0 AND kind IN (:kinds) AND (end_ms < :end OR (end_ms = :end AND id > :id)) ORDER BY end_ms DESC, id ASC LIMIT :limit")
    suspend fun after(end: Long, id: String, limit: Int, kinds: List<String>): List<EntryRow>
    @Query("SELECT * FROM journal_entries")
    suspend fun entries(): List<EntryRow>
    @Query("SELECT COUNT(*) FROM journal_entries WHERE hidden = 0 AND kind IN (:kinds)")
    suspend fun count(kinds: List<String>): Int
    @Query("SELECT * FROM source_records")
    suspend fun sources(): List<SourceRow>
    @Query("SELECT * FROM change_tokens WHERE data_type = :type")
    suspend fun token(type: String): TokenRow?
    @Query("SELECT * FROM synced_ranges WHERE data_type = :type ORDER BY start_ms")
    suspend fun ranges(type: String): List<RangeRow>
    @Query("SELECT * FROM walk_points WHERE entry_id = :id ORDER BY t_ms")
    suspend fun walkPoints(id: String): List<WalkPointRow>
    @Query("SELECT * FROM active_walk WHERE id = 'active'")
    suspend fun activeWalk(): ActiveWalkRow?
    @Query("SELECT * FROM entry_corrections")
    suspend fun corrections(): List<EntryCorrectionRow>
    @Query("SELECT * FROM entry_tombstones")
    suspend fun tombstones(): List<EntryTombstoneRow>
    @Query("SELECT * FROM walk_minimaps WHERE entry_id = :id")
    suspend fun minimap(id: String): WalkMinimapRow?
    @Query("SELECT DISTINCT p.entry_id FROM walk_points p INNER JOIN journal_entries e ON e.id = p.entry_id WHERE e.end_ms < :cutoff")
    suspend fun expiredWalkRoutes(cutoff: Long): List<String>
    @Upsert suspend fun putEntries(rows: List<EntryRow>)
    @Upsert suspend fun putSources(rows: List<SourceRow>)
    @Upsert suspend fun putRange(row: RangeRow)
    @Upsert suspend fun putToken(row: TokenRow)
    @Upsert suspend fun putWalk(row: ActiveWalkRow)
    @Upsert suspend fun putWalkPoints(rows: List<WalkPointRow>)
    @Upsert suspend fun putMinimap(row: WalkMinimapRow)
    @Upsert suspend fun putCorrection(row: EntryCorrectionRow)
    @Upsert suspend fun putTombstone(row: EntryTombstoneRow)
    @Query("DELETE FROM active_walk WHERE id = 'active'")
    suspend fun deleteActiveWalk()
    @Query("DELETE FROM walk_points WHERE entry_id = :id")
    suspend fun deleteWalkPoints(id: String)
    @Query("DELETE FROM walk_minimaps WHERE entry_id = :id")
    suspend fun deleteMinimap(id: String)
    @Query("DELETE FROM journal_entries WHERE id IN (:ids)")
    suspend fun deleteEntries(ids: List<String>)
    @Query("DELETE FROM source_records WHERE type = :type AND id = :id")
    suspend fun deleteSource(type: String, id: String)
    @Query("DELETE FROM source_records WHERE type = :type AND start_ms < :end AND (end_ms > :start OR (start_ms = end_ms AND start_ms >= :start))")
    suspend fun deleteRange(type: String, start: Long, end: Long)
    @Query("DELETE FROM change_tokens WHERE data_type = :type")
    suspend fun deleteToken(type: String)
    @Query("DELETE FROM synced_ranges WHERE data_type = :type")
    suspend fun deleteRanges(type: String)
}

@Database(
    entities = [EntryRow::class, SourceRow::class, RangeRow::class, TokenRow::class, WalkPointRow::class,
        ActiveWalkRow::class, WalkMinimapRow::class, EntryCorrectionRow::class, EntryTombstoneRow::class],
    version = 2,
    exportSchema = false,
)
abstract class JournalDatabase : RoomDatabase() {
    abstract fun dao(): JournalDao
    companion object {
        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE journal_entries ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0")
                db.execSQL("CREATE TABLE IF NOT EXISTS walk_points (entry_id TEXT NOT NULL, t_ms INTEGER NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, acc_m REAL, speed_mps REAL, PRIMARY KEY(entry_id, t_ms))")
                db.execSQL("CREATE INDEX IF NOT EXISTS index_walk_points_entry_id ON walk_points(entry_id)")
                db.execSQL("CREATE TABLE IF NOT EXISTS active_walk (id TEXT NOT NULL PRIMARY KEY, entry_id TEXT NOT NULL, start_ms INTEGER NOT NULL, activity TEXT NOT NULL, steps INTEGER NOT NULL, distance_m REAL NOT NULL, sensor_base REAL, sensor_last REAL)")
                db.execSQL("CREATE TABLE IF NOT EXISTS walk_minimaps (entry_id TEXT NOT NULL PRIMARY KEY, points_json TEXT NOT NULL, bounds_json TEXT NOT NULL)")
                db.execSQL("CREATE TABLE IF NOT EXISTS entry_corrections (entry_id TEXT NOT NULL PRIMARY KEY, activity TEXT, flags INTEGER NOT NULL, hidden INTEGER NOT NULL, route_deleted INTEGER NOT NULL)")
                db.execSQL("CREATE TABLE IF NOT EXISTS entry_tombstones (entry_id TEXT NOT NULL PRIMARY KEY, deleted_ms INTEGER NOT NULL)")
            }
        }

        fun open(context: Context) = Room.databaseBuilder(context, JournalDatabase::class.java, "journal.db")
            .addMigrations(MIGRATION_1_2)
            .build()
    }
}

internal fun stagesJson(segments: List<Stage>) = JSONArray().apply {
    segments.forEach { put(JSONObject().put("stage", it.stage).put("start", it.start).put("end", it.end)) }
}

internal fun SourceRecord.row() = SourceRow(type, id, start, end, JSONObject()
    .put("source", source).put("modified", modified).put("value", value).put("activity", activity)
    .put("segments", stagesJson(segments)).put("hasRoute", hasRoute)
    .put("heartSamples", JSONArray().apply {
        heartSamples.forEach { put(JSONObject().put("at", it.at).put("bpm", it.bpm)) }
    }).put("origin", origin).toString())

internal fun SourceRow.record(): SourceRecord {
    val json = JSONObject(payload)
    val stages = json.getJSONArray("segments")
    val heart = json.getJSONArray("heartSamples")
    return SourceRecord(id, type, start_ms, end_ms, json.getString("source"), json.getLong("modified"),
        json.getDouble("value"), if (json.has("activity")) json.getString("activity") else null,
        (0 until stages.length()).map {
            val stage = stages.getJSONObject(it)
            Stage(stage.getString("stage"), stage.getLong("start"), stage.getLong("end"))
        }, json.getBoolean("hasRoute"), (0 until heart.length()).map {
            HeartSample(heart.getJSONObject(it).getLong("at"), heart.getJSONObject(it).getLong("bpm"))
        }, if (json.has("origin")) json.getString("origin") else "health_connect")
}

internal fun JournalEntry.row(flags: Int = this.flags, hidden: Boolean = false) = EntryRow(id, kind, end, JSONObject()
    .put("id", id).put("kind", kind).put("start", start).put("end", end).put("source", source)
    .put("sources", JSONArray(sources)).put("activityType", activityType).put("steps", steps)
    .put("distanceM", distanceM).put("kcal", kcal).put("avgHr", avgHr).put("value", value)
    .put("segments", stagesJson(segments)).put("inferred", inferred).put("origin", origin).put("flags", flags)
    .put("routePreview", JSONArray().apply {
        routePreview.forEach { put(JSONObject().put("tMs", it.tMs).put("lat", it.lat).put("lng", it.lng)) }
    }).put("consistency", consistency).toString(), hidden)

internal fun EntryRow.withPreview(points: List<RoutePoint>): EntryRow {
    val json = JSONObject(payload)
    json.put("routePreview", JSONArray().apply {
        points.forEach { put(JSONObject().put("tMs", it.tMs).put("lat", it.lat).put("lng", it.lng)) }
    })
    return copy(payload = json.toString())
}
