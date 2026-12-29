package com.expensetracker.app.journal

object SessionRules {
    const val MINUTE = 60_000L
    const val MIN_DURATION = 5 * MINUTE
    const val MAX_GAP = 3 * MINUTE
    const val WALK_CADENCE = 60
    const val RUN_CADENCE = 130
    // The live StepTracker rejects cadence above this too.
    const val MAX_CADENCE = 220
    /** Waking in the night (a drink of water, the toilet, a child) splits one night into several records: stretches up to this far apart are one night. */
    const val SLEEP_GAP = 2 * 60 * MINUTE
    /** A night is never longer than this, so a nap that follows a short morning is not pulled into it. */
    const val MAX_NIGHT = 14 * 60 * MINUTE
}

data class Stage(val stage: String, val start: Long, val end: Long)
data class HeartSample(val at: Long, val bpm: Long)
data class RoutePoint(val tMs: Long, val lat: Double, val lng: Double, val accM: Double?, val speedMps: Double?)

data class SourceRecord(
    val id: String,
    val type: String,
    val start: Long,
    val end: Long,
    val source: String,
    val modified: Long,
    val value: Double = 0.0,
    val activity: String? = null,
    val segments: List<Stage> = emptyList(),
    val hasRoute: Boolean = false,
    val heartSamples: List<HeartSample> = emptyList(),
    val origin: String = "health_connect",
)

data class JournalEntry(
    val id: String,
    val kind: String,
    val start: Long,
    val end: Long,
    val source: String,
    val sources: List<String>,
    val activityType: String? = null,
    val steps: Long? = null,
    val distanceM: Double? = null,
    val kcal: Double? = null,
    val avgHr: Int? = null,
    val value: Double? = null,
    val segments: List<Stage> = emptyList(),
    val inferred: Boolean = false,
    val origin: String = "health_connect",
    val flags: Int = 0,
    val consistency: String? = null,
    val routePreview: List<RoutePoint> = emptyList(),
)

object JournalBuilder {
    private fun overlap(a: SourceRecord, start: Long, end: Long) =
        (minOf(a.end, end) - maxOf(a.start, start)).coerceAtLeast(0)

    // Pick one source for a metric; summing watch and phone would double count.
    private fun metric(records: List<SourceRecord>, type: String, start: Long, end: Long, source: String): Double? {
        val groups = records.filter { it.type == type && overlap(it, start, end) > 0 }.groupBy { it.source }
        val chosen = groups[source] ?: groups.values.maxByOrNull { group -> group.sumOf { overlap(it, start, end) } }
            ?: return null
        return chosen.sumOf { it.value * overlap(it, start, end) / (it.end - it.start).coerceAtLeast(1) }
    }

    private fun heart(records: List<SourceRecord>, start: Long, end: Long, source: String): Int? {
        val groups = records.filter { it.type == "heartRate" }.groupBy { it.source }
            .mapValues { (_, records) -> records.flatMap { it.heartSamples }.filter { it.at in start until end && it.bpm > 0 } }
            .filterValues { it.isNotEmpty() }
        val chosen = groups[source] ?: groups.values.maxByOrNull { it.size } ?: return null
        return chosen.map { it.bpm }.average().toInt()
    }

    fun build(records: List<SourceRecord>): List<JournalEntry> {
        val exercises = records.filter { it.type == "exercise" && it.end - it.start >= SessionRules.MIN_DURATION }
        val generated = mutableListOf<SourceRecord>()
        records.filter { it.type == "steps" && it.end > it.start }
            .groupBy { it.source }.values.forEach { steps ->
                var group = mutableListOf<SourceRecord>()
                fun flush() {
                    if (group.isNotEmpty()) {
                        val start = group.first().start
                        val end = group.maxOf { it.end }
                        val count = group.sumOf { it.value }
                        val cadence = count * SessionRules.MINUTE / (end - start)
                        if (end - start >= SessionRules.MIN_DURATION && cadence >= SessionRules.WALK_CADENCE) {
                            generated += group.first().copy(
                                id = "steps:${group.first().id}", type = "exercise", end = end,
                                activity = if (cadence >= SessionRules.RUN_CADENCE) "running" else "walking",
                            )
                        }
                    }
                    group = mutableListOf()
                }
                steps.sortedBy { it.start }.forEach { step ->
                    val cadence = step.value * SessionRules.MINUTE / (step.end - step.start)
                    // Do not invent the unobserved part of a step bucket spanning a real workout.
                    if (exercises.any { overlap(step, it.start, it.end) > 0 } ||
                        cadence < SessionRules.WALK_CADENCE || cadence > SessionRules.MAX_CADENCE) {
                        flush()
                    } else {
                        if (group.isNotEmpty() && step.start - group.maxOf { it.end } > SessionRules.MAX_GAP) flush()
                        // Same-source overlapping step buckets are not additive.
                        if (group.isEmpty() || step.start >= group.maxOf { it.end }) group += step
                    }
                }
                flush()
            }

        val result = mutableListOf<JournalEntry>()
        val activities = (exercises + generated).sortedWith(
            compareByDescending<SourceRecord> { it.origin == "health_connect" }
                .thenByDescending { it.origin == "recorded" }
                .thenByDescending { it.hasRoute }
                .thenByDescending { it.end - it.start }
                .thenBy { it.id }
        ).toMutableList()
        while (activities.isNotEmpty()) {
            val chosen = activities.removeAt(0)
            val duplicates = activities.filter {
                it.source != chosen.source && overlap(it, chosen.start, chosen.end) > 0
            }
            activities.removeAll(duplicates.toSet())
            result += JournalEntry(
                "activity:${chosen.id}", "activity", chosen.start, chosen.end, chosen.source,
                (listOf(chosen.source) + duplicates.map { it.source }).distinct(),
                activityType = chosen.activity ?: "workout",
                steps = metric(records, "steps", chosen.start, chosen.end, chosen.source)?.toLong(),
                distanceM = metric(records, "distance", chosen.start, chosen.end, chosen.source),
                kcal = metric(records, "calories", chosen.start, chosen.end, chosen.source),
                avgHr = heart(records, chosen.start, chosen.end, chosen.source),
                inferred = chosen.id.startsWith("steps:") || chosen.origin == "automatic",
                origin = chosen.origin,
            )
        }

        val sleeps = records.filter { it.type == "sleep" && it.end > it.start }.sortedBy { it.start }
        val groups = mutableListOf<MutableList<SourceRecord>>()
        for (sleep in sleeps) {
            val last = groups.lastOrNull()
            if (last != null && sleep.start <= last.maxOf { it.end } + SessionRules.SLEEP_GAP && maxOf(sleep.end, last.maxOf { it.end }) - last.minOf { it.start } <= SessionRules.MAX_NIGHT) last += sleep
            else groups += mutableListOf(sleep)
        }
        for (group in groups) {
            val start = group.minOf { it.start }
            val end = group.maxOf { it.end }
            val preferred = group.sortedWith(compareByDescending<SourceRecord> { it.segments.isNotEmpty() }
                .thenByDescending { it.end - it.start }.thenByDescending { it.modified }.thenBy { it.id })
            // Cut at every boundary, then choose one stage per interval; overlapping watches never double sleep.
            val boundaries = group.flatMap { listOf(it.start, it.end) + it.segments.flatMap { s -> listOf(s.start, s.end) } }
                .distinct().sorted()
            val segments = boundaries.zipWithNext().mapNotNull { (a, b) ->
                // Between two records of one night the person was awake: drawn as awake, never counted as sleep.
                val owner = preferred.firstOrNull { it.start <= a && it.end >= b } ?: return@mapNotNull Stage("awake", a, b)
                val stage = owner.segments.firstOrNull { it.start <= a && it.end >= b }?.stage ?: "sleeping"
                Stage(stage, a, b)
            }
            val asleep = segments.filter { it.stage != "awake" && it.stage != "out_of_bed" }
                .sumOf { it.end - it.start } / 60_000.0
            val chosen = preferred.first()
            result += JournalEntry("sleep:${chosen.id}", "sleep", start, end, chosen.source,
                group.map { it.source }.distinct(), value = asleep, segments = segments,
                avgHr = heart(records, start, end, chosen.source))
        }
        records.filter { it.type == "weight" }.groupBy { it.start }.values.forEach { group ->
            val chosen = group.sortedWith(compareByDescending<SourceRecord> { it.modified }.thenBy { it.id }).first()
            result += JournalEntry("weight:${chosen.id}", "weight", chosen.start, chosen.end,
                chosen.source, group.map { it.source }.distinct(), value = chosen.value)
        }
        return result.sortedWith(compareByDescending<JournalEntry> { it.end }.thenBy { it.id })
    }
}
