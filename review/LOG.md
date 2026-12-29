# Review log

One line for every check and every fix, newest at the bottom: the date and time, what was found, what was done.

| When | What |
| --- | --- |
| 2026-12-06 | Folder and runbook created. No findings yet. |
| 2026-12-06 | Reviewed the running Money demo and key screens at 390px. No reproducible functional bugs; filed one low-priority Insights chart-density improvement in `inbox/`. No application code changed. |
| 2026-12-06 07:40 | Loop started, every 5 minutes. Check 1: inbox empty, no open pull requests or issues, no commit comments. Nothing to fix. |
| 2026-12-06 07:50 | Check 2: 1 new finding (Insights repeats the category breakdown, improvement, low). Verified true. A design choice, so options written and the finding moved to waiting/ for the owner. Added waiting/ to MONITOR.md. Nothing changed in the app. |
| 2026-12-06 07:51 | Check 3 (the check again): inbox empty, no open pull requests or issues. Nothing new. |
| 2026-12-06 07:49 | Check 4: inbox empty, no open pull requests, issues or review comments. 1 finding still in waiting/ for the owner (Insights categories). Nothing to fix. |
| 2026-12-06 07:52 | Health demo review: 7 new inbox findings (nap handling, historical sleep score, duplicate React key, hourly/daily steps mismatch, workouts outside Today, total-calorie overcount, repeated/conflicting Vitals readings). No app source changed. Inbox was empty at start; 1 prior Insights finding remains in waiting/. No active agents, open PRs or issues. Manually checked the `?demo` preview; no real Health Connect device was available. |
| 2026-12-06 08:05 | Check 5: 7 new findings. 6 bugs verified and fixed: demo steps against hourly total, demo total calories, demo workouts outside the range, sleep score named as the latest night, duplicate keys in the night detail, naps no longer counted as nights. The 7th (vitals repeat and conflict): the unlabelled 62 against 57 bpm is fixed; the repeated sections are the owner's call, so it is in waiting/. Type-check clean; demo checked in the preview. 2 findings now in waiting/. |
| 2026-12-06 08:06 | Check 6 (the check again): inbox empty, no open pull requests or issues. Nothing new. |
| 2026-12-06 08:00 | Check 7: inbox empty, no open pull requests, issues or review comments. 2 findings still in waiting/ for the owner (Insights categories, Vitals repeats). Nothing to fix. |
| 2026-12-06 | Check 8: Reviewed Home > Your body > Nutrition in `?demo`. Added 1 medium-priority UI finding: selected body parts say “No data yet” while their detail shows nutrient percentages from 5 meals over 2 days; the Focus areas empty state is also unclear. No app code changed by the reviewer. Preview manually checked; no real Health Connect device available. At check time, prior workers had completed 6 Health fixes; the Vitals repetition finding and Insights design choice remain in `waiting/`. No active agents, open PRs or issues. |
| 2026-12-06 08:15 | Check 8: 1 new finding (Nutrition says "No data yet" while showing meal figures, improvement, medium). Verified true. Fixed: parts with meals on too few days now say "Not scored yet", the meal block says it is an early estimate and how many days are left, and the Focus areas card says so too. Type-check clean; checked in the demo preview. 2 findings still in waiting/. |
| 2026-12-06 08:16 | Check 9 (the check again): inbox empty, no open pull requests or issues. Nothing new. |
| 2026-12-06 08:09 | Check 10: inbox empty, no open pull requests, issues or review comments. 2 findings still in waiting/ for the owner (Insights categories, Vitals repeats). Nothing to fix. |
| 2026-12-06 08:12 | Review loop (job 29f7c930) cancelled at the owner's request. No more automatic checks; run the cycle by hand when wanted. 2 findings still in waiting/. |
