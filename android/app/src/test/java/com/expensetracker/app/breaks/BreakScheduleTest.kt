package com.expensetracker.app.breaks

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class BreakScheduleTest {
    private val zone = ZoneId.of("UTC")
    private fun time(value: String) = Instant.parse(value).toEpochMilli()

    @Test fun schedulesAtTwentyAndThirtyMinuteIntervalsOnlyDuringActiveHours() {
        val now = time("2026-01-01T08:01:00Z")
        assertEquals(time("2026-01-01T08:20:00Z"), nextBreak(now, zone, 480, 1260, 20))
        assertEquals(time("2026-01-01T08:30:00Z"), nextBreak(now, zone, 480, 1260, 30))
        assertEquals(time("2026-01-02T08:00:00Z"), nextBreak(time("2026-01-01T20:50:00Z"), zone, 480, 1260, 30))
        assertTrue(withinHours(time("2026-01-01T20:59:00Z"), zone, 480, 1260))
        assertFalse(withinHours(time("2026-01-01T21:00:00Z"), zone, 480, 1260))
    }

    @Test fun schedulesByLocalTimeAcrossDaylightSaving() {
        val ny = ZoneId.of("America/New_York")
        assertEquals(time("2026-03-08T12:00:00Z"), nextBreak(time("2026-03-08T03:00:00Z"), ny, 480, 1260, 30))
    }

    @Test fun skipsOldFutureAndQuietHourMeals() {
        val now = time("2026-01-01T20:45:00Z")
        assertEquals(time("2026-01-01T20:55:00Z"), mealWalkDue(now, now, zone, 480, 1260))
        assertNull(mealWalkDue(now, now - 10 * 60_000, zone, 480, 1260))
        assertNull(mealWalkDue(now, now + 1, zone, 480, 1260))
        assertNull(mealWalkDue(time("2026-01-01T20:55:00Z"), time("2026-01-01T20:55:00Z"), zone, 480, 1260))
    }
}
