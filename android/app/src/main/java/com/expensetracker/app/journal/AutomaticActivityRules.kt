package com.expensetracker.app.journal

internal data class AutomaticActivityState(val activity: String, val startMs: Long)

internal data class AutomaticActivitySession(val activity: String, val startMs: Long, val endMs: Long)

internal data class AutomaticActivityResult(
    val state: AutomaticActivityState?,
    val completed: AutomaticActivitySession?,
)

internal object AutomaticActivityRules {
    const val MIN_DURATION_MS = 5 * 60_000L

    fun apply(
        state: AutomaticActivityState?,
        activity: String,
        entering: Boolean,
        atMs: Long,
    ): AutomaticActivityResult {
        if (activity == "still" && entering) return AutomaticActivityResult(null, finish(state, atMs))
        if (activity !in listOf("walking", "running", "biking")) return AutomaticActivityResult(state, null)

        if (entering) {
            if (state == null) return AutomaticActivityResult(AutomaticActivityState(activity, atMs), null)
            if (state.activity == activity || atMs < state.startMs) return AutomaticActivityResult(state, null)
            return AutomaticActivityResult(AutomaticActivityState(activity, atMs), finish(state, atMs))
        }

        if (state?.activity != activity || atMs < state.startMs) return AutomaticActivityResult(state, null)
        return AutomaticActivityResult(null, finish(state, atMs))
    }

    private fun finish(state: AutomaticActivityState?, endMs: Long): AutomaticActivitySession? {
        if (state == null || endMs - state.startMs < MIN_DURATION_MS) return null
        return AutomaticActivitySession(state.activity, state.startMs, endMs)
    }
}
