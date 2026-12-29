package com.expensetracker.app.journal

import org.junit.Assert.*
import org.junit.Test

class JournalBuilderTest {
    private val minute = 60_000L
    private fun record(id: String, type: String, start: Int, end: Int, value: Double = 0.0, source: String = "watch") =
        SourceRecord(id, type, start * minute, end * minute, source, 1, value)

    @Test fun buildsOnlySustainedPlausibleStepsAndSplitsLongGaps() {
        val entries = JournalBuilder.build(listOf(
            record("a", "steps", 0, 5, 300.0),
            record("b", "steps", 9, 14, 650.0),
            record("short", "steps", 20, 24, 400.0),
            record("slow", "steps", 30, 35, 299.0),
            record("glitch", "steps", 40, 45, 1101.0),
        ))
        assertEquals(listOf("running", "walking"), entries.map { it.activityType })
        assertEquals(listOf(650L, 300L), entries.map { it.steps })
        assertTrue(entries.all { it.inferred })
    }

    @Test fun realSessionsWinAndMetricsDoNotDoubleCountSources() {
        val entries = JournalBuilder.build(listOf(
            record("exercise", "exercise", 0, 10).copy(activity = "walking"),
            record("phone-exercise", "exercise", 1, 9, source = "phone").copy(activity = "walking"),
            record("watch-steps", "steps", 0, 10, 800.0),
            record("phone-steps", "steps", 0, 10, 900.0, "phone"),
            record("distance", "distance", 0, 20, 1000.0),
            record("hr", "heartRate", 0, 20).copy(heartSamples = listOf(HeartSample(2 * minute, 90), HeartSample(8 * minute, 110), HeartSample(12 * minute, 200))),
        ))
        assertEquals(1, entries.size)
        assertEquals(800L, entries.single().steps)
        assertEquals(500.0, entries.single().distanceM!!, 0.001)
        assertEquals(100, entries.single().avgHr)
        assertEquals(setOf("watch", "phone"), entries.single().sources.toSet())
        assertFalse(entries.single().inferred)
    }

    @Test fun routeWinsAndDeletionRestoresTheOtherSource() {
        val plain = record("plain", "exercise", 0, 20).copy(activity = "walking")
        val routed = record("route", "exercise", 1, 18, source = "phone").copy(activity = "walking", hasRoute = true)
        assertEquals("activity:route", JournalBuilder.build(listOf(plain, routed)).single().id)
        assertEquals("activity:plain", JournalBuilder.build(listOf(plain)).single().id)
    }

    @Test fun healthConnectSessionTakesPrecedenceOverAutomaticDetection() {
        val automatic = record("automatic:1", "exercise", 0, 30, source = "Automatic activity detection")
            .copy(activity = "walking", origin = "automatic")
        val imported = record("watch-workout", "exercise", 5, 15, source = "watch")
            .copy(activity = "walking")

        val entry = JournalBuilder.build(listOf(automatic, imported)).single()

        assertEquals("activity:watch-workout", entry.id)
        assertFalse(entry.inferred)
    }

    @Test fun automaticDetectionIsClearlyInferredAndDoesNotInventWorkoutMetrics() {
        val automatic = record("automatic:1", "exercise", 0, 10, source = "Automatic activity detection")
            .copy(activity = "walking", origin = "automatic")

        val entry = JournalBuilder.build(listOf(automatic)).single()

        assertTrue(entry.inferred)
        assertEquals("automatic", entry.origin)
        assertNull(entry.steps)
        assertNull(entry.distanceM)
        assertNull(entry.kcal)
    }

    @Test fun sleepMergesWithoutCountingOverlapOrTheGapAsSleep() {
        val entries = JournalBuilder.build(listOf(
            record("night", "sleep", 0, 60).copy(segments = listOf(Stage("deep", 0, 50 * minute), Stage("awake", 50 * minute, 60 * minute))),
            record("duplicate", "sleep", 0, 60, source = "phone"),
            record("later", "sleep", 80, 100),
        ))
        assertEquals(1, entries.size)
        val sleep = entries.single()
        assertEquals("sleep", sleep.kind)
        assertNull(sleep.activityType)
        assertEquals(70.0, sleep.value!!, 0.001)
        assertEquals(100 * minute, sleep.end)
    }

    @Test fun aNightBrokenByWakingForAnHourIsOneNight() {
        val entries = JournalBuilder.build(listOf(
            record("first", "sleep", 0, 244),
            record("second", "sleep", 300, 360),
        ))
        val sleep = entries.single()
        assertEquals(0L, sleep.start)
        assertEquals(360 * minute, sleep.end)
        // the hour awake in between is not sleep
        assertEquals(304.0, sleep.value!!, 0.001)
    }

    @Test fun aSleepMoreThanTwoHoursLaterIsNotPartOfTheNight() {
        val entries = JournalBuilder.build(listOf(
            record("night", "sleep", 0, 420),
            record("nap", "sleep", 600, 660),
        ))
        assertEquals(2, entries.size)
    }

    @Test fun sameTimeWeightUsesLatestWriteAndRetainsBothSources() {
        val entries = JournalBuilder.build(listOf(
            record("old", "weight", 0, 0, 70.0),
            record("new", "weight", 0, 0, 71.0, "scale").copy(modified = 2),
        ))
        assertEquals(71.0, entries.single().value!!, 0.001)
        assertEquals(2, entries.single().sources.size)
    }

    @Test fun exactGapBoundaryAndShortExerciseFiltering() {
        val entries = JournalBuilder.build(listOf(
            record("a", "steps", 0, 5, 500.0),
            record("b", "steps", 8, 13, 500.0),
            record("short-workout", "exercise", 20, 24),
        ))
        assertEquals(1, entries.size)
        assertEquals(13 * minute, entries.single().end)
        assertEquals(1000L, entries.single().steps)
    }
}
