# Vitals screens repeat readings without clarifying their time window

- **Kind:** improvement
- **Severity:** low
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/react/kit/SectionHero.tsx:120`, `src/health/react/kit/HealthMonitorCard.tsx:75`, `src/health/react/screens/Heart.tsx:38`, `src/health/react/screens/Activity.tsx:35`, `src/health/react/screens/vitals/ActivityDetail.tsx:28`

## What is wrong or missing

The Vitals pages repeat the same headline readings across several consecutive sections. Activity repeats steps, distance, active calories and workouts in the hero and Today detail, then repeats several again in the Walking and Activity sections. Heart repeats resting heart rate, HRV and blood oxygen in the hero, Health Monitor and Details. These repetitions take substantial vertical space without adding much context.

The repeated Heart values also have unclear semantics: the hero uses a raw latest sample (“latest reading”), while the Health Monitor uses daily trend averages (“Latest readings…”). In the demo these displayed resting-heart-rate values differed (62 vs 57 bpm), with no label explaining why.

## Suggested change (optional)

Give each section a distinct purpose: keep a concise headline summary, use detail sections for trends or breakdowns not already shown, and label the time window and statistic (latest sample vs daily average) wherever the same vital appears more than once.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true, in two parts. (1) The Heart hero shows the latest single reading (`byId.get('restingHeartRate').latest`, "latest reading") and the Health Monitor shows the latest day of the 30-day trend, a daily average (`vitals()` in `data/vitals.ts`), so 62 and 57 bpm are both right and the page did not say why. (2) The same headline figures do repeat across consecutive sections of Heart and Activity.
- **Result:** part (1) fixed; part (2) waiting for the owner, as which sections to keep is a design choice.
- **What changed:** `src/health/react/kit/HealthMonitorCard.tsx`. The line under the title now reads "Each figure is the latest day (a daily average) against your own usual range over the last 30 days. The single latest reading at the top of the page can differ."
- **How it was checked:** type-check clean; the new text shows on Heart in the preview.

**Options for part (2), for the owner**

1. **Trim the repeats (recommended).** Keep the hero as the one headline. On Activity, drop steps, distance and calories from the Today detail where the hero already has them, keeping only the hourly chart and what the hero lacks. On Heart, keep Health Monitor (it adds the usual range) and cut the same three figures from Details. Least scrolling.
2. **Keep every section, label each.** Leave the layout and add the time window to each repeated figure ("today", "daily average", "latest reading"). Smallest change; the page stays long.
3. **Leave it as it is.**
