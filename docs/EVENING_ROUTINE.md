# Evening routine: how Health looks at the hours before sleep

Open **Home → Sleep** on the latest night, or **Health → Vitals → Sleep**. The **Tonight** card puts the wind-down and bedtime times together when available. **Start wind-down** opens the checklist directly. **Evening check-in** shows today's answer count and opens the seven-day view. **Meals, heart rate & workouts** loads recent comparisons only when opened.

Everything is worked out on the phone from data the app already has. Nothing is sent anywhere. The card shows **patterns in the person's own numbers, not causes**, and it is not medical advice.

The ideas come from a protocol guide of one person's published routine. Only the habits and targets that the app can measure were taken; drugs, injections, clinic therapies, supplements and product advice were left out on purpose. The numbers below are defaults and are said in the card as common advice, not as rules.

## The five parts

| # | Part | What it shows | The rule |
|---|---|---|---|
| 1 | **Bedtime** | Bedtime, wind-down time, the last 7 nights (check mark inside the window, clock outside), and the current streak or latest offset | The window is **±30 minutes** of the bedtime ([`WINDOW_MIN`](../src/health/data/bedtime.ts)). Wind-down starts **60 minutes** before bed (`WIND_DOWN_MIN`). A sleep under 3 hours (a nap) is not a night. Missing wake days break a streak, and duplicate wake days count once. The distance goes round midnight, so 23:50 against 00:10 is 20 minutes. |
| 2 | **Last meal before bed** | The last logged meal in the 12 hours before sleep began, and how long before bed it was | Goal **3 hours or more** (`MEAL_GOAL_MIN`). A night with no meal logged in that time is left out, not counted as good. |
| 3 | **Heart rate before sleep** | The average heart rate in the hour before sleep began, against the person's usual | "Usual" is the middle of the nights that have a reading, shown only once there are **3** of them. Within 3 bpm of usual is "about usual". A night with fewer than 3 readings in that hour has no figure. |
| 4 | **Hard workouts** | When to finish hard workouts (bedtime minus 4 hours) and how many recent nights followed one that ended inside that time | **Hard** means 10 or more minutes in the two hardest heart-rate zones, or at least 75% of the top heart rate over 20 minutes or more. It needs the workout's heart-rate detail, which the app reads for the latest 20 workouts. |
| 5 | **Evening habits** | Three yes/no questions and a 7-day row | Morning light, screens off an hour before bed, a wind-down. Each day shows habits met out of **answered habits**, including the three Home questions. A dash means no answers. |

Parts 2 and 4 also compare nights **with** and **without** the habit (sleep length and heart rate before bed). Pre-bed heart rate is also compared across evenings with and without a recorded alcohol check-in. The workout comparison also uses resting heart rate and HRV on the waking day, when available. These are daily averages, not necessarily overnight readings. A comparison is only shown with **at least 3 nights on each side** ([`compareFlagged`](../src/health/data/eveningHabits.ts)); nights with missing workout coverage or intensity are excluded.

## Choosing a bedtime

The card starts from the **suggested** bedtime ([`sleepNeed`](../src/health/data/sleepNeed.ts): the usual wake-up minus the sleep needed). Under **Edit bedtime**, the −15 and +15 buttons set the person's own bedtime, kept in `h2ai.bedtime.v1` (minutes after midnight). A chosen bedtime replaces the suggestion everywhere:

- the Sleep page and the sleep-need figures (`sleepNeed().bedtime`; the suggestion stays in `sleepNeed().suggested`),
- the day plan and the **wind-down nudge** ([`dayPlan.ts`](../src/health/data/dayPlan.ts); tomorrow's reminder uses the 60-minute lead, but today's plan-derived reminder currently uses bedtime itself),
- what the Coach sees about the day.

"Use the suggested time" removes the choice.

## Where the code is

| What | File |
|---|---|
| The card | [`src/health/react/kit/EveningCard.tsx`](../src/health/react/kit/EveningCard.tsx), added to [`screens/Sleep.tsx`](../src/health/react/screens/Sleep.tsx) |
| Bedtime choice, window and streak | [`src/health/data/bedtime.ts`](../src/health/data/bedtime.ts) |
| Last meal gap, hard workouts, heart rate before sleep, comparisons | [`src/health/data/eveningHabits.ts`](../src/health/data/eveningHabits.ts) |
| The new habits and the 7-day row | [`src/health/data/checkin.ts`](../src/health/data/checkin.ts) (`GOOD_HABITS`, `isGoodAnswer`, `weekStars`) |
| Habits compared in Impacts | [`src/health/data/impacts.ts`](../src/health/data/impacts.ts) |
| Tests | [`src/health/data/evening.test.ts`](../src/health/data/evening.test.ts) |

## What it reads and keeps

- **Reads** (all on the phone): the merged sleep sessions, the meal log, the workouts and their heart-rate detail, and heart-rate samples in the hour before each of the last 14 nights from Health Connect.
- **Keeps**: the chosen bedtime (`h2ai.bedtime.v1`) and the answers to the three new questions, in the same check-in log as the old ones (`h2ai.checkin.v1`). Heart-rate averages are held in memory for the session so a night is read once.
- **Exports**: both keys are in the Health backup file (Health → More → Your data), since they start with `h2ai.`.

## Limits to know

- The checklist and check-in work without sleep history. The comparisons need a sleep of at least 3 hours, and a suggested bedtime needs a usable wake time.
- With few nights logged, the comparisons stay hidden rather than guess.
- Heart rate before sleep depends on the watch having worn readings in that hour; many nights may have none.
- "Hard workout" depends on heart-rate data for the workout. A session without it is unclassified, not treated as an easy session.
- The 3-hour and 4-hour targets and the ±30-minute window are defaults from common sleep advice. They are plain constants in the two data files and are easy to change.
- Caffeine, alcohol and a late meal are still answered in the Home check-in; the 7-day row counts them with the three new habits.

## Related optional tools

- **Wind down:** the Sleep detail opens a checklist, a 60-minute timer and a manual one-minute pulse timer. Expand **Guided breathing** for the breathing exercise. Closing that section ends the exercise but keeps checklist progress and the wind-down timers. Closing the sheet resets them. No timer sends alerts. An Android wind-down voice reminder also opens this sheet after the app is unlocked.
- **Phone before sleep:** the Sleep detail reads Android Usage Access only on request, for the hour before up to 14 recent recorded sleep starts. Unknown screen-state history is not counted as zero. The suggested halving goal compares the previous seven days' most-used app with its average use in the current seven days, using only nights with available app history. Android may retain too little history for a baseline or progress. Rankings, usage and goal progress are recalculated on demand, cleared from memory when the app is backgrounded, and not saved, uploaded or exported.
- **Movement and eye breaks:** Health settings offer opt-in notifications every 30 or 20 minutes within same-day active hours. A recently logged meal can set a reminder for a 10-minute walk; old meals and reminders due outside active hours are skipped. These are timed reminders, not detection of sitting or screen use. Sit-less and walk reminders can optionally speak: preparing them sends two generic sentences to the configured speech service, stores the resulting audio on the device and reuses it offline. Preparing again applies the currently selected voice. Eye-break notifications in this card remain text-only. Android notification settings, volume, Do Not Disturb and delivery delays apply; these reminders are separate from AI voice reminders.
- **Home fitness:** results and changes from a person's previous result are shown alongside body age. They do not change its numeric estimate; no validated combined model is used to convert these tests into biological-age years.
