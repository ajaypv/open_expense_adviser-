# Demo hourly steps do not reconcile with the daily total

- **Kind:** bug
- **Severity:** medium
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/data/demo.ts:23`, `src/health/data/demo.ts:61`

## What is wrong or missing

On Activity > Today, the demo showed 3,682 “Steps today” but only 521 “Steps by hour … (so far)” at the same time. The daily total comes from `dayTotal()`, while hourly buckets are generated independently with a different random formula, so the hourly chart cannot add up to its headline total.

## Suggested change (optional)

Generate both daily and hourly demo values from one consistent set of hourly steps, so the current-day hourly sum agrees with the daily total at the same timestamp.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true. `dayTotal()` gave steps a daily figure, and the hourly buckets in `queryAggregated` were drawn from a separate random formula, so they could not add up to it. Demo only: the Android app never uses `demo.ts`.
- **Result:** fixed.
- **What changed:** `src/health/data/demo.ts`. A day's steps are now made hour by hour (`stepsByHour`, shaped like a day and scaled to that day's total); the hourly query and the daily total both read those same hours (`stepsInHour`, `stepsSoFar`), and an hour still going counts for the whole minutes gone.
- **How it was checked:** type-check clean. In the preview (Sunday, 7:58 am) the day strip, the Activity headline and "Steps by hour (so far)" all read 554.
