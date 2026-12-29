# Historical sleep selection leaves the score on the latest night

- **Kind:** bug
- **Severity:** medium
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/react/screens/sleep/NightDetail.tsx:37`, `src/health/react/screens/Sleep.tsx:41`, `src/health/data/insights.ts:57`

## What is wrong or missing

Selecting an older night updates the night detail, but the Sleep score card below it still shows the score and weekly summary calculated from `sleep30[0]` (the latest session). Reproduced by selecting “5 Sat”: the detail changed to 6h 52m while the score remained 94/100 and 7h 13m from the latest session. The page gives no indication that the score refers to a different night.

## Suggested change (optional)

Either calculate the score for the selected session and clearly distinguish its associated week, or label the card explicitly as the latest-night score and keep historical detail from implying that the score changes with the selection.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true. `readSleepInsight()` scores `sleep30[0]` (the latest night) and the card sits under `NightDetail`, whose picker changes only the detail above it. Nothing said so.
- **Result:** fixed, by the reviewer's second suggestion (name it) rather than the first (rescore the picked night).
- **What changed:** `src/health/react/kit/insights.tsx`. The card is now titled "Sleep score · latest night · estimated" and says "For the night that ended <day>. It does not change when you pick another night above." The weekly lines under it already say "Last 7 nights".
- **Not done:** scoring the picked night. That needs the picked night lifted out of `NightDetail` and a score that works for any session. Say so if you want it.
- **How it was checked:** type-check clean. In the preview, picking another night leaves the card at 94 / 100 and it names Sunday, Dec 6.
