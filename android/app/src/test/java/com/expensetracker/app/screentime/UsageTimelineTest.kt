package com.expensetracker.app.screentime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class UsageTimelineTest {
    @Test fun screenOnTimeNeedsKnownStateAcrossTheWholeWindow() {
        val known = ScreenOnTimeline(100, 200)
        known.accept(50, UsageChange.SCREEN_OFF)
        known.accept(120, UsageChange.SCREEN_ON)
        known.accept(170, UsageChange.SCREEN_OFF)
        assertEquals(50L, known.result())

        val missingStart = ScreenOnTimeline(100, 200)
        missingStart.accept(120, UsageChange.SCREEN_ON)
        assertNull(missingStart.result())

        val restart = ScreenOnTimeline(100, 200)
        restart.accept(50, UsageChange.SCREEN_OFF)
        restart.accept(150, UsageChange.RESET)
        restart.accept(160, UsageChange.SCREEN_ON)
        assertNull(restart.result())
    }

    @Test fun clipsCarryOverAndUnfinishedActivityToDay() {
        val usage = UsageTimeline(100, 200, true)
        usage.accept(80, UsageChange.RESUME, "browser", "Main")
        usage.accept(140, UsageChange.PAUSE, "browser", "Main")
        usage.accept(160, UsageChange.RESUME, "chat", "Main")
        usage.finish()
        assertEquals(mapOf("browser" to 40L, "chat" to 40L), usage.apps)
        assertEquals(80L, usage.totalMs)
    }

    @Test fun ignoresScreenOffAndLockScreenTime() {
        val usage = UsageTimeline(0, 100, true)
        usage.accept(0, UsageChange.RESUME, "video", "Main")
        usage.accept(10, UsageChange.SCREEN_OFF)
        usage.accept(20, UsageChange.LOCK)
        usage.accept(50, UsageChange.SCREEN_ON)
        usage.accept(70, UsageChange.UNLOCK)
        usage.accept(90, UsageChange.PAUSE, "video", "Main")
        usage.finish()
        assertEquals(30L, usage.totalMs)
        assertEquals(30L, usage.apps["video"])
    }

    @Test fun countsMultipleActivitiesOnceAndSplitScreenAsUnion() {
        val usage = UsageTimeline(0, 100, true)
        usage.accept(0, UsageChange.RESUME, "browser", "A")
        usage.accept(10, UsageChange.RESUME, "browser", "B")
        usage.accept(20, UsageChange.PAUSE, "browser", "A")
        usage.accept(30, UsageChange.RESUME, "chat", "Main")
        usage.accept(60, UsageChange.PAUSE, "browser", "B")
        usage.accept(80, UsageChange.PAUSE, "chat", "Main")
        usage.finish()
        assertEquals(mapOf("browser" to 60L, "chat" to 50L), usage.apps)
        assertEquals(80L, usage.totalMs)
    }

    @Test fun resetsAtShutdownAndDoesNotInferUnmatchedPauses() {
        val usage = UsageTimeline(0, 100, true)
        usage.accept(10, UsageChange.PAUSE, "unknown", "Main")
        usage.accept(20, UsageChange.RESUME, "chat", "Main")
        usage.accept(30, UsageChange.RESET)
        usage.accept(60, UsageChange.RESET)
        usage.accept(65, UsageChange.SCREEN_ON)
        usage.accept(70, UsageChange.UNLOCK)
        usage.accept(80, UsageChange.RESUME, "browser", "Main")
        usage.finish()
        assertEquals(mapOf("chat" to 10L, "browser" to 20L), usage.apps)
        assertEquals(30L, usage.totalMs)
    }

    @Test fun duplicateEventsDoNotDoubleCountAndLegacyForegroundReplacesApp() {
        val usage = UsageTimeline(0, 100, false)
        usage.accept(0, UsageChange.RESUME, "chat", "Main")
        usage.accept(10, UsageChange.RESUME, "chat", "Main")
        usage.accept(50, UsageChange.RESUME, "browser", "Main")
        usage.accept(60, UsageChange.PAUSE, "chat", "Main")
        usage.finish()
        assertEquals(mapOf("chat" to 50L, "browser" to 50L), usage.apps)
        assertEquals(100L, usage.totalMs)
    }

    @Test fun localDaysRespectDaylightSavingAndTodayStopsAtNow() {
        val zone = ZoneId.of("America/New_York")
        val spring = usageWindow(1, Instant.parse("2026-03-09T16:00:00Z").toEpochMilli(), zone)
        val fall = usageWindow(1, Instant.parse("2026-11-02T17:00:00Z").toEpochMilli(), zone)
        assertEquals(23 * 3_600_000L, spring.end - spring.start)
        assertEquals(25 * 3_600_000L, fall.end - fall.start)
        val now = Instant.parse("2026-12-13T04:00:00Z").toEpochMilli()
        val today = usageWindow(0, now, ZoneId.of("Asia/Kolkata"))
        assertEquals(Instant.parse("2026-12-12T18:30:00Z").toEpochMilli(), today.start)
        assertEquals(now, today.end)
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsUnsupportedDays() {
        usageWindow(2, 0, ZoneId.of("UTC"))
    }
}
