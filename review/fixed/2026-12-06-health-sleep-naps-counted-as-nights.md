# Sleep calculations treat every sleep session as a night

- **Kind:** bug
- **Severity:** medium
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/data/health.ts:102`, `src/health/data/insights.ts:57`, `src/health/data/sleepNeed.ts:28`

## What is wrong or missing

`readSleep()` maps each returned sleep sample to a session without distinguishing naps from overnight sleep. `readSleepInsight()` then uses the newest session as “last night” and the first seven sessions for the seven-night average and sleep debt; bedtime regularity also includes sessions indiscriminately. `sleepNeed.ts` says “Naps are not counted,” but its wake-time average and the upstream debt calculation can include naps.

The demo generates overnight sessions only, so this is not visually reproducible with `?demo`; it is a code-path issue that will surface when Health Connect returns naps.

## Suggested change (optional)

Classify or group sessions so nap records are excluded from night-specific score, bedtime, average, and debt calculations, and ensure the latest nap cannot be presented as last night.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true for the score, the seven-night average, sleep debt and bedtime (all read `sleep30` as returned). Partly true for `sleepNeed.ts`: its wake-up average already skips sessions under 3 hours, so it was less exposed than described.
- **Result:** fixed.
- **What changed:** `src/health/data/health.ts`. New `isNap()`: under 3 hours asleep and started between 9 am and 8 pm. `readSleep()` drops naps, so every consumer (the hero, last night, the score, average, debt, bedtime, the recovery estimate) works from nights only, as the screens already promise ("Naps are not counted").
- **Limits:** a short night's sleep that starts in the daytime (a night-shift worker's two-hour sleep) counts as a nap. Naps are not shown anywhere now.
- **How it was checked:** type-check clean. The demo has no naps, so this could not be seen in the preview; the demo's nights are unchanged.
