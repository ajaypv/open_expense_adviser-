package com.expensetracker.app.journal

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import kotlin.reflect.KClass

internal val JOURNAL_TYPES: Map<String, KClass<out Record>> = linkedMapOf(
    "exercise" to ExerciseSessionRecord::class,
    "steps" to StepsRecord::class,
    "sleep" to SleepSessionRecord::class,
    "weight" to WeightRecord::class,
    "distance" to DistanceRecord::class,
    "calories" to TotalCaloriesBurnedRecord::class,
    "heartRate" to HeartRateRecord::class,
)

internal suspend fun <T : Record> readWindow(
    client: HealthConnectClient, type: KClass<T>, start: Long, end: Long,
): List<SourceRow> {
    val rows = mutableListOf<SourceRow>()
    var token: String? = null
    do {
        val response = client.readRecords(ReadRecordsRequest(
            recordType = type, timeRangeFilter = TimeRangeFilter.between(Instant.ofEpochMilli(start), Instant.ofEpochMilli(end)),
            pageSize = 1000, pageToken = token,
        ))
        rows += response.records.mapNotNull { normalize(it)?.row() }
        token = response.pageToken
    } while (!token.isNullOrEmpty())
    return rows
}

internal fun normalize(record: Record): SourceRecord? {
    val meta = record.metadata
    // Recorded Journal workouts already have a durable local source row.
    if (meta.dataOrigin.packageName == "com.opendots.lifebook") return null
    fun sample(type: String, start: Instant, end: Instant, value: Double = 0.0, activity: String? = null,
               segments: List<Stage> = emptyList(), route: Boolean = false) =
        SourceRecord(meta.id, type, start.toEpochMilli(), end.toEpochMilli(), meta.dataOrigin.packageName,
            meta.lastModifiedTime.toEpochMilli(), value, activity, segments, route)
    return when (record) {
        is ExerciseSessionRecord -> sample("exercise", record.startTime, record.endTime,
            activity = when (record.exerciseType) {
                ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
                ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "running"
                ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "biking"
                ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming"
                ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
                ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
                else -> "workout"
            }, route = record.exerciseRouteResult !is ExerciseRouteResult.NoData)
        is StepsRecord -> sample("steps", record.startTime, record.endTime, record.count.toDouble())
        is DistanceRecord -> sample("distance", record.startTime, record.endTime, record.distance.inMeters)
        is TotalCaloriesBurnedRecord -> sample("calories", record.startTime, record.endTime, record.energy.inKilocalories)
        is HeartRateRecord -> sample("heartRate", record.startTime, record.endTime)
            .copy(heartSamples = record.samples.map { HeartSample(it.time.toEpochMilli(), it.beatsPerMinute) })
        is WeightRecord -> sample("weight", record.time, record.time, record.weight.inKilograms)
        is SleepSessionRecord -> sample("sleep", record.startTime, record.endTime,
            segments = record.stages.map {
                Stage(when (it.stage) {
                    SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED -> "awake"
                    SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "out_of_bed"
                    SleepSessionRecord.STAGE_TYPE_LIGHT -> "light"
                    SleepSessionRecord.STAGE_TYPE_DEEP -> "deep"
                    SleepSessionRecord.STAGE_TYPE_REM -> "rem"
                    else -> "sleeping"
                }, it.startTime.toEpochMilli(), it.endTime.toEpochMilli())
            })
        else -> null
    }
}
