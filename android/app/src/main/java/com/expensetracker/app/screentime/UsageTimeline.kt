package com.expensetracker.app.screentime

import java.time.LocalDate
import java.time.ZoneId

internal data class UsageWindow(val start: Long, val end: Long, val queryStart: Long)

internal fun usageWindow(daysAgo: Int, now: Long, zone: ZoneId): UsageWindow {
    require(daysAgo in 0..1) { "Choose today or yesterday." }
    val date = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate().minusDays(daysAgo.toLong())
    fun midnight(day: LocalDate) = day.atStartOfDay(zone).toInstant().toEpochMilli()
    return UsageWindow(midnight(date), minOf(now, midnight(date.plusDays(1))), midnight(date.minusDays(1)))
}

internal enum class UsageChange { RESUME, PAUSE, SCREEN_ON, SCREEN_OFF, LOCK, UNLOCK, RESET }

internal class ScreenOnTimeline(private val start: Long, private val end: Long) {
    private var state: Boolean? = null
    private var cursor = start
    private var complete = true
    private var onMs = 0L

    private fun advance(time: Long) {
        val until = time.coerceIn(start, end)
        val elapsed = (until - cursor).coerceAtLeast(0)
        if (elapsed > 0) {
            when (state) {
                true -> onMs += elapsed
                null -> complete = false
                false -> Unit
            }
        }
        cursor = maxOf(cursor, until)
    }

    fun accept(time: Long, change: UsageChange) {
        if (time > end) return
        advance(time)
        when (change) {
            UsageChange.SCREEN_ON -> state = true
            UsageChange.SCREEN_OFF -> state = false
            UsageChange.RESET -> state = null
            else -> Unit
        }
    }

    fun result(): Long? {
        advance(end)
        return if (complete) onMs else null
    }
}

internal class UsageTimeline(private val start: Long, private val end: Long, private val multiResume: Boolean) {
    private val active = mutableMapOf<String, MutableSet<String>>()
    private var interactive = true
    private var unlocked = true
    private var cursor = start
    val apps = mutableMapOf<String, Long>()
    var totalMs = 0L
        private set

    private fun advance(time: Long) {
        val until = time.coerceIn(start, end)
        val elapsed = (until - cursor).coerceAtLeast(0)
        if (interactive && unlocked && active.isNotEmpty()) {
            totalMs += elapsed
            for (app in active.keys) apps[app] = (apps[app] ?: 0L) + elapsed
        }
        cursor = maxOf(cursor, until)
    }

    fun accept(time: Long, change: UsageChange, app: String = "", activity: String = "") {
        if (time > end) return
        advance(time)
        when (change) {
            UsageChange.RESUME -> if (app.isNotEmpty()) {
                if (!multiResume) active.clear()
                active.getOrPut(app) { mutableSetOf() }.add(activity)
            }
            UsageChange.PAUSE -> {
                active[app]?.remove(activity)
                if (active[app]?.isEmpty() == true) active.remove(app)
            }
            UsageChange.SCREEN_ON -> interactive = true
            UsageChange.SCREEN_OFF -> interactive = false
            UsageChange.LOCK -> unlocked = false
            UsageChange.UNLOCK -> unlocked = true
            UsageChange.RESET -> {
                active.clear()
                interactive = false
                unlocked = false
            }
        }
    }

    fun finish() = advance(end)
}
