package com.expensetracker.app.journal

import kotlin.math.*

internal data class RouteBounds(val south: Double, val west: Double, val north: Double, val east: Double)

internal object RouteRules {
    fun simplify(points: List<RoutePoint>, maxPoints: Int = 60): List<RoutePoint> {
        require(maxPoints >= 2)
        if (points.size <= maxPoints) return points
        val meanLat = points.map { it.lat }.average() * Math.PI / 180.0
        fun distance(point: RoutePoint, start: RoutePoint, end: RoutePoint): Double {
            val scaleX = 111_320.0 * cos(meanLat)
            val scaleY = 111_320.0
            val px = point.lng * scaleX
            val py = point.lat * scaleY
            val sx = start.lng * scaleX
            val sy = start.lat * scaleY
            val ex = end.lng * scaleX
            val ey = end.lat * scaleY
            val dx = ex - sx
            val dy = ey - sy
            if (dx == 0.0 && dy == 0.0) return hypot(px - sx, py - sy)
            val t = (((px - sx) * dx + (py - sy) * dy) / (dx * dx + dy * dy)).coerceIn(0.0, 1.0)
            return hypot(px - (sx + t * dx), py - (sy + t * dy))
        }
        fun rdp(start: Int, end: Int, tolerance: Double, keep: BooleanArray) {
            if (end <= start + 1) return
            var farthest = -1
            var distance = tolerance
            for (i in start + 1 until end) {
                val next = distance(points[i], points[start], points[end])
                if (next > distance) {
                    distance = next
                    farthest = i
                }
            }
            if (farthest >= 0) {
                keep[farthest] = true
                rdp(start, farthest, tolerance, keep)
                rdp(farthest, end, tolerance, keep)
            }
        }

        var low = 0.0
        var high = 20_000.0
        var best = listOf(points.first(), points.last())
        repeat(24) {
            val tolerance = (low + high) / 2
            val keep = BooleanArray(points.size)
            keep[0] = true
            keep[points.lastIndex] = true
            rdp(0, points.lastIndex, tolerance, keep)
            val simplified = points.filterIndexed { index, _ -> keep[index] }
            if (simplified.size > maxPoints) low = tolerance else {
                best = simplified
                high = tolerance
            }
        }
        if (best.size <= maxPoints) return best
        return (0 until maxPoints).map { index ->
            points[(index.toLong() * (points.lastIndex) / (maxPoints - 1)).toInt()]
        }
    }

    fun bounds(points: List<RoutePoint>): RouteBounds? {
        if (points.isEmpty()) return null
        return RouteBounds(
            south = points.minOf { it.lat },
            west = points.minOf { it.lng },
            north = points.maxOf { it.lat },
            east = points.maxOf { it.lng },
        )
    }
}

internal object ConsistencyRules {
    const val MIN_WALK_CADENCE = 60.0
    const val MIN_RUN_CADENCE = 130.0
    const val MIN_DISTANCE_RATIO = 0.4
    const val BIKE_STEPS_THRESHOLD = 50L
    const val SLEEP_STEPS_THRESHOLD = 100.0

    fun inspect(entries: List<JournalEntry>, records: List<SourceRecord> = emptyList()): Map<String, String> {
        val issues = mutableMapOf<String, String>()
        entries.filter { it.kind == "activity" }.forEach { entry ->
            val duration = entry.end - entry.start
            val minutes = duration / 60_000.0
            val cadence = entry.steps?.let { it / minutes.coerceAtLeast(1.0) }
            val type = entry.activityType
            when {
                type == "walking" && cadence != null && cadence < MIN_WALK_CADENCE ->
                    issues[entry.id] = "This walk has fewer than 60 steps per minute. Check the activity type."
                type == "running" && cadence != null && cadence < MIN_RUN_CADENCE ->
                    issues[entry.id] = "This run has fewer than 130 steps per minute. Check the activity type."
                type == "biking" && (entry.steps ?: 0) > BIKE_STEPS_THRESHOLD ->
                    issues[entry.id] = "This bike ride includes steps. Check the activity type."
                entry.steps != null && entry.distanceM != null &&
                    entry.distanceM < entry.steps * 0.75 * MIN_DISTANCE_RATIO ->
                    issues[entry.id] = "This activity's distance seems short for its step count. Check it."
                duration > 12 * 60 * 60_000L -> issues[entry.id] = "This activity lasts over 12 hours. Check its times."
                (entry.steps ?: 0) > 200_000 -> issues[entry.id] = "This activity has an unusually high step count. Check it."
                entry.distanceM != null && duration > 0 && entry.distanceM / (duration / 1_000.0) > 25 ->
                    issues[entry.id] = "This activity's distance and duration do not match. Check them."
            }
        }
        entries.filter { it.kind == "sleep" }.forEach { sleep ->
            val steps = records.filter { it.type == "steps" }
                .sumOf { record -> record.value * overlap(record.start, record.end, sleep.start, sleep.end) / (record.end - record.start).coerceAtLeast(1) }
            val distance = records.filter { it.type == "distance" }
                .sumOf { record -> record.value * overlap(record.start, record.end, sleep.start, sleep.end) / (record.end - record.start).coerceAtLeast(1) }
            val movementOverlap = entries.any { it.kind == "activity" && overlap(it.start, it.end, sleep.start, sleep.end) >= 10 * 60_000L }
            when {
                steps >= SLEEP_STEPS_THRESHOLD -> issues.putIfAbsent(sleep.id, "This sleep session overlaps with steps. Check the session.")
                distance >= 100 -> issues.putIfAbsent(sleep.id, "This sleep session overlaps with recorded movement. Check the session.")
                movementOverlap -> issues.putIfAbsent(sleep.id, "This sleep session overlaps with an activity. Check the session.")
                sleep.end - sleep.start > 24 * 60 * 60_000L ->
                    issues.putIfAbsent(sleep.id, "This sleep session lasts over 24 hours. Check its times.")
            }
        }
        val activities = entries.filter { it.kind == "activity" }.sortedBy { it.start }
        for (i in activities.indices) {
            val current = activities[i]
            for (j in i + 1 until activities.size) {
                val other = activities[j]
                if (other.start >= current.end) break
                val overlap = minOf(current.end, other.end) - maxOf(current.start, other.start)
                if (overlap >= 20 * 60_000L && current.id != other.id) {
                    issues.putIfAbsent(current.id, "This activity overlaps another session. Check for a duplicate.")
                    issues.putIfAbsent(other.id, "This activity overlaps another session. Check for a duplicate.")
                }
            }
        }
        return issues
    }

    private fun overlap(aStart: Long, aEnd: Long, bStart: Long, bEnd: Long) =
        (minOf(aEnd, bEnd) - maxOf(aStart, bStart)).coerceAtLeast(0)
}
