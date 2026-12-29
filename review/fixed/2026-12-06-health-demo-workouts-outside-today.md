# Demo labels previous-day workouts as today

- **Kind:** bug
- **Severity:** medium
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/data/demo.ts:173`, `src/health/react/kit/insights.tsx:265`

## What is wrong or missing

The Activity screen is on Today, but its workout section says “3 workouts”, “2h 35m” and “1210 kcal burned in workouts”; the listed sessions are dated Dec 5, Dec 3 and Dec 1. The hero and Today detail correctly show zero workouts today. `fetchAll()` passes a date range to `queryWorkouts()`, but the demo implementation ignores its arguments and always returns all three fixed-relative workouts.

## Suggested change (optional)

Have the demo query honor its requested start/end dates, and keep the summary and list limited to the same range as the selected Activity view.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true. `demoHealth.queryWorkouts()` took no arguments and always returned all three workouts, whatever dates `fetchAll()` asked for. The real plugin honours the dates. Demo only.
- **Result:** fixed.
- **What changed:** `src/health/data/demo.ts`. `queryWorkouts(o)` keeps the workouts that started between `startDate` and `endDate`, newest first, and applies `limit`. The summary in `insights.tsx` already follows the range (`Workouts today` or `Workouts, last N days`), so it needed no change.
- **How it was checked:** type-check clean. In the preview on Today there is no workouts card; on 7 days it reads "Workouts, last 7 days".
