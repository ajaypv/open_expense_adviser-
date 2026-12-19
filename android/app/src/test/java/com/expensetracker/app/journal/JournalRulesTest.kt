package com.expensetracker.app.journal

import org.junit.Assert.*
import org.junit.Test
import kotlin.math.sin

class JournalRulesTest {
    private val minute = 60_000L

    private fun entry(
        id: String,
        kind: String,
        start: Long,
        end: Long,
        activity: String? = null,
        steps: Long? = null,
        distance: Double? = null,
    ) = JournalEntry(id, kind, start, end, "watch", listOf("watch"),
        activityType = activity, steps = steps, distanceM = distance)

    @Test
    fun flagsLowCadenceAndBikingStepsWithoutChangingTheSourceEntry() {
        val walk = entry("walk", "activity", 0, 20 * minute, activity = "walking", steps = 400)
        val bike = entry("bike", "activity", 30 * minute, 60 * minute, activity = "biking", steps = 500)
        val issues = ConsistencyRules.inspect(listOf(walk, bike))
        assertTrue(issues.getValue("walk").contains("60 steps per minute"))
        assertTrue(issues.getValue("bike").contains("includes steps"))
        assertEquals(400L, walk.steps)
        assertEquals("biking", bike.activityType)
    }

    @Test
    fun flagsSleepThatOverlapsWithStepsButDoesNotFlagOrdinarySleep() {
        val sleep = entry("sleep", "sleep", 0, 8 * 60 * minute)
        val steps = SourceRecord("steps", "steps", 2 * 60 * minute, 3 * 60 * minute, "watch", 1, 250.0)
        val normalSleep = entry("normal", "sleep", 10 * 60 * minute, 18 * 60 * minute)
        val issues = ConsistencyRules.inspect(listOf(sleep, normalSleep), listOf(steps))
        assertTrue(issues.getValue("sleep").contains("overlaps with steps"))
        assertFalse(issues.containsKey("normal"))
    }

    @Test
    fun flagsShortDistanceAndOverlappingActivitySessions() {
        val first = entry("first", "activity", 0, 30 * minute, activity = "walking", steps = 3000, distance = 100.0)
        val duplicate = entry("duplicate", "activity", 5 * minute, 35 * minute, activity = "running", steps = 4000, distance = 3000.0)
        val issues = ConsistencyRules.inspect(listOf(first, duplicate))
        assertTrue(issues.getValue("first").contains("distance seems short"))
        assertTrue(issues.getValue("duplicate").contains("overlaps another session"))
    }

    @Test
    fun routeMinimapIsBoundedAndKeepsItsEndpoints() {
        val points = (0..500).map { index ->
            RoutePoint(index.toLong(), 37.0 + sin(index / 8.0) * 0.001, -122.0 + index * 0.00001, 4.0, 1.0)
        }
        val simplified = RouteRules.simplify(points)
        assertTrue(simplified.size <= 60)
        assertEquals(points.first(), simplified.first())
        assertEquals(points.last(), simplified.last())
        assertNotNull(RouteRules.bounds(simplified))
    }
}
