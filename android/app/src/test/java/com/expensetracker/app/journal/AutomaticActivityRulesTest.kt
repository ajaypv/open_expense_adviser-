package com.expensetracker.app.journal

import org.junit.Assert.*
import org.junit.Test

class AutomaticActivityRulesTest {
    @Test
    fun recordsOnlyActivitiesThatReachFiveMinutes() {
        val started = AutomaticActivityRules.apply(null, "walking", true, 1_000L).state
        val short = AutomaticActivityRules.apply(started, "walking", false, 1_000L + 4 * 60_000L)
        assertNull(short.completed)
        assertNull(short.state)

        val resumed = AutomaticActivityRules.apply(null, "running", true, 10_000L).state
        val sustained = AutomaticActivityRules.apply(resumed, "running", false, 10_000L + 5 * 60_000L)
        assertEquals(AutomaticActivitySession("running", 10_000L, 310_000L), sustained.completed)
        assertNull(sustained.state)
    }

    @Test
    fun stillAndActivityChangesCloseThePreviousSessionAndDuplicateEntersDoNotResetIt() {
        val start = AutomaticActivityRules.apply(null, "walking", true, 1_000L).state
        val duplicate = AutomaticActivityRules.apply(start, "walking", true, 60_000L)
        assertEquals(start, duplicate.state)

        val switched = AutomaticActivityRules.apply(duplicate.state, "biking", true, 301_000L)
        assertEquals(AutomaticActivitySession("walking", 1_000L, 301_000L), switched.completed)
        assertEquals(AutomaticActivityState("biking", 301_000L), switched.state)

        val stopped = AutomaticActivityRules.apply(switched.state, "still", true, 601_000L)
        assertEquals(AutomaticActivitySession("biking", 301_000L, 601_000L), stopped.completed)
        assertNull(stopped.state)
    }

    @Test
    fun unrelatedOrOutOfOrderExitsDoNotEndTheCurrentActivity() {
        val start = AutomaticActivityState("walking", 100_000L)

        assertEquals(start, AutomaticActivityRules.apply(start, "running", false, 500_000L).state)
        assertEquals(start, AutomaticActivityRules.apply(start, "walking", false, 99_999L).state)
    }
}
