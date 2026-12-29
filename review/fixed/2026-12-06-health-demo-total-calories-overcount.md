# Demo total calories are summed as repeated full-day values

- **Kind:** bug
- **Severity:** medium
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/data/demo.ts:130`, `src/health/data/demo.ts:163`, `src/health/data/health.ts:28`, `src/health/data/metrics.ts:37`

## What is wrong or missing

Activity > Today showed 27,291 kcal for “Total calories”, an implausible daily figure. The demo emits 12 `totalCalories` samples, each independently valued between 1,800 and 2,600 kcal; `totalCalories` is configured as a non-aggregated sum, so `samplesDaily()` adds all 12 full-day-looking values together.

## Suggested change (optional)

Make the demo generate interval calories whose sum is a plausible daily total, or supply a single appropriate daily total sample. Keep the demo’s sample shape consistent with the production aggregation path.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true. The demo returned 12 `totalCalories` readings each worth a whole day (1,800 to 2,600 kcal), and `samplesDaily()` adds a day's readings, so one day showed about 27,000 kcal. Demo only. The real path is fine: Health Connect's total-calories records are intervals that are meant to be summed.
- **Result:** fixed.
- **What changed:** `src/health/data/demo.ts`. `totalCalories` is now one reading per day, from the same per-day totals as the other metrics (today's cut down to the part of the day gone), and is no longer in the generic twelve-readings table.
- **How it was checked:** type-check clean. In the preview at 7:58 am, "Total calories" reads 739 kcal for today.
