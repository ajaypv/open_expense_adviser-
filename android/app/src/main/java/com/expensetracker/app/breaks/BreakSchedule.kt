package com.expensetracker.app.breaks

import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId

internal fun nextBreak(now: Long, zone: ZoneId, from: Int, to: Int, interval: Int): Long {
    require(from in 0..1439 && to in 1..1440 && from < to && interval > 0)
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    for (offset in 0..2) {
        val date = today.plusDays(offset.toLong())
        for (minute in from until to step interval) {
            val at = date.atTime(LocalTime.of(minute / 60, minute % 60)).atZone(zone).toInstant().toEpochMilli()
            if (at > now) return at
        }
    }
    error("Could not calculate the next reminder.")
}

internal fun withinHours(at: Long, zone: ZoneId, from: Int, to: Int): Boolean {
    val time = Instant.ofEpochMilli(at).atZone(zone).toLocalTime()
    val minute = time.hour * 60 + time.minute
    return minute >= from && minute < to
}

internal fun mealWalkDue(now: Long, mealAt: Long, zone: ZoneId, from: Int, to: Int): Long? {
    if (mealAt > now || now - mealAt >= 10 * 60_000L) return null
    val due = maxOf(mealAt + 10 * 60_000L, now + 30_000L)
    return if (withinHours(due, zone, from, to)) due else null
}
