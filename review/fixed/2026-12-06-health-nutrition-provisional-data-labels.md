# Nutrition layer says “No data yet” while showing meal percentages

- **Kind:** improvement
- **Severity:** medium
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/react/sheets/BodySheet.tsx:203`, `src/health/react/sheets/BodySheet.tsx:319-321`, `src/health/react/sheets/BodySheet.tsx:342-352`, `src/health/react/sheets/BodySheet.tsx:426-434`, `src/health/data/layers.ts:52`, `src/health/data/gaps.ts:68`

## What is wrong or missing

In Home > Your body > Nutrition, the demo reports 5 matched meals over 2 days. Every body-part chip says “no data yet”; selecting Skin shows a dash and “No data yet”, but the same detail immediately lists nutrient amounts and percentages from those meals (for example, Vitamin C at 19% and protein at 100%). The Focus areas card also says “Nothing to show yet” followed by “Every scored part is at 60% or more,” despite no body-part scores being available.

The code only assigns Nutrition scores after the Food domain reaches its three-logged-day threshold, but the selected-part detail displays the nutrient analysis as soon as any meals exist. The calculation threshold may be intentional; the UI currently makes available preliminary estimates look like no data.

## Suggested change (optional)

Keep the minimum-day threshold if needed, but distinguish “not enough logged days for a body-part score” from “no meal data.” Explain that the nutrient percentages are preliminary and update the empty Focus areas copy to state how many logged days remain before a score is available.

---

_Filled in by Claude, 2026-12-06 08:15:_

- **Checked against the code:** true. Food only scores the parts of the body once meals are logged on 3 days of the last 7 (`assess()` in `data/gaps.ts`, `level(mealDays, 3, 5)`, and `computeScores`), but the selected part's detail (`BodySheet.tsx`) lists the nutrient amounts as soon as there is one meal. So a part read "No data yet" beside real figures, and an empty Focus areas card said "Every scored part is at 60% or more" when nothing was scored.
- **Result:** fixed. The three-day threshold is kept, as the reviewer allowed.
- **What changed:**
  - `src/health/data/gaps.ts`: the 3 is now one named constant, `FOOD_DAYS_NEEDED`, used for the score and for the "Meals on N more days" line.
  - `src/health/react/sheets/BodySheet.tsx`: when there are meals but too few days, a part with no score says "Not scored yet" (the chip's spoken label, the header under the figure, the line under the body) instead of "No data yet". The part's meal block opens with "Early estimate from 5 meals on 2 days. The amounts are real, but a score for this part needs meals on 3 different days (1 more to go)." The Focus areas card says "Your meals so far cover 2 days. Log meals on 1 more day to see which parts they support." and, when nothing at all is scored and there are no meals to blame, "No part has enough data for a score yet." in place of the 60% line, which now shows only when some part is scored.
- **How it was checked:** type-check clean. In the demo (5 meals on 2 days), the Nutrition layer reads "Skin, not scored yet", the detail shows the early-estimate line and the Focus card shows the two-day line; "No data yet" no longer appears.
- **Not done:** no test was run or added.
