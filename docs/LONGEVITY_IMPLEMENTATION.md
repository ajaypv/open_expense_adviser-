# Longevity guide: implementation and remaining work

This document maps the 17 requested features to the current working tree. It describes what the app actually does, including differences from the request. The changes are not a medical protocol: targets are suggestions, personal comparisons do not establish cause, and the app does not prescribe treatments.

The more detailed sleep calculations are described in [Evening routine](./EVENING_ROUTINE.md).

## Status at a glance

| # | Feature | Status | Important limitation |
|---|---|---|---|
| 1 | Bedtime window, streak and wind-down reminder | Partial | Tomorrow's reminder is 60 minutes early; today's plan-derived reminder is currently scheduled at bedtime. |
| 2 | Last meal-to-bed gap | Implemented | Uses a 3-hour minimum, not a configurable 3–4-hour range. |
| 3 | Pre-bed heart rate | Implemented | Uses ordinary heart-rate samples, not a separately measured resting-heart-rate sample. |
| 4 | Hard-workout cutoff | Partial | The Sleep card shows the cutoff and retrospective patterns; there is no immediate workout-end alert or day-plan nudge. |
| 5 | Habit check-ins and seven-day chart | Implemented | The existing late-meal question supplies the meal-cutoff check-in. |
| 6 | Weekly exercise pillars | Implemented | Zone totals depend on available heart-rate details and are incomplete when details are missing. |
| 7 | Phone before bed and halving goal | Partial | The Sleep detail has the usage view and rolling goal; usage is not compared with sleep in Impacts. |
| 8 | Waist-to-height ratio | Implemented | The ratio is a reference, not a diagnosis or body-age factor. |
| 9 | Lab trends | Implemented | Only comparable dated numeric results with matching units are charted. |
| 10 | Recurring check-up reminders | Implemented | Opt-in Android notifications; frequency and dates are user-selected. |
| 11 | Fiber, added sugar and processing | Implemented | Food estimates and classifications can be incomplete or wrong. |
| 12 | Home fitness tests | Partial | Results and changes are saved and displayed beside body age, but do not change its number. |
| 13 | Wind-down mode | Implemented | Checklist and timers exist only while the sheet is open; pulse counting is manual. |
| 14 | Post-meal walk and sit-less nudges | Implemented | Timed Android reminders do not detect walking or sitting; speech is optional. |
| 15 | VO2 max trend | Implemented | Requires compatible Health Connect readings and permission. |
| 16 | Sleep and phone setup checklist | Implemented | Checklist items are manual; the app does not change phone settings. |
| 17 | Eye-break and posture reminders | Implemented | The 20-minute eye reminder is text; optional eye and posture voice reminders use their separate voice schedule. |

## 1. Bedtime window and streak

- **Where:** Home → Sleep (latest night) or Health → Vitals → Sleep → **Tonight** → **Edit bedtime**.
- **Behavior:** The person adjusts their bedtime in 15-minute steps or uses the suggested time. Nights of at least three hours are compared with the chosen time using a ±30-minute window. The card shows the last seven nights and a consecutive-night streak; missing wake days break the streak and duplicate wake days count once.
- **Reminder:** The chosen bedtime feeds sleep need and the day plan. Tomorrow's wind-down moment is calculated at bedtime minus 60 minutes. For today's plan, [`reminderMoments`](../src/health/data/dayPlan.ts) currently uses the bedtime plan item's time without subtracting that lead; therefore the requested same-day 60-minute reminder is **not guaranteed**. Notification and voice-reminder settings also control delivery.
- **Data:** The chosen time is stored in `h2ai.bedtime.v1`. A suggestion needs sleep insights and a usable wake time.
- **Code and tests:** [bedtime.ts](../src/health/data/bedtime.ts), [sleepNeed.ts](../src/health/data/sleepNeed.ts), [dayPlan.ts](../src/health/data/dayPlan.ts), [EveningCard.tsx](../src/health/react/kit/EveningCard.tsx), and [evening.test.ts](../src/health/data/evening.test.ts).

## 2. Last meal-to-bed gap

- **Where:** Sleep → Tonight → **Meals, heart rate & workouts**. The report loads on demand.
- **Behavior:** For each night, find the last logged meal in the 12 hours before sleep begins and calculate the gap. The displayed suggestion is at least three hours. With at least three known nights in each group, the card compares sleep duration and pre-bed heart rate after shorter gaps against other known gaps.
- **Limits:** No meal in the lookup window is unknown, not a successful cutoff. This is an association based on logged times, not proof that meal timing caused a change.
- **Code:** [eveningHabits.ts](../src/health/data/eveningHabits.ts), [food.ts](../src/health/data/food.ts), and [EveningCard.tsx](../src/health/react/kit/EveningCard.tsx).

## 3. Pre-bed heart rate

- **Where:** Sleep → Tonight → **Meals, heart rate & workouts**.
- **Behavior:** Average valid ordinary heart-rate samples from the hour before sleep, requiring at least three samples for that night. After three nights with readings, compare the latest result with the median of available nights. The card can compare pre-bed heart rate with late meals, reported alcohol, and late hard workouts when each comparison has enough observations.
- **Limits:** The result is not necessarily a resting measurement. Missing watch samples or Health Connect access leave it unavailable. Comparisons are personal patterns, not causes.
- **Code:** [eveningHabits.ts](../src/health/data/eveningHabits.ts), [EveningCard.tsx](../src/health/react/kit/EveningCard.tsx), and [health.ts](../src/health/data/health.ts).

## 4. Hard-workout cutoff

- **Where:** Sleep → Tonight → **Meals, heart rate & workouts**.
- **Behavior:** The card suggests finishing hard exercise four hours before the selected bedtime. A recorded workout counts as hard with at least 10 minutes in zones 4–5, or at least 20 minutes at an average of 75% of the estimated maximum heart rate. It identifies classifiable nights with a hard workout ending in the previous four hours.
- **Outcomes:** When available, it shows sleep duration and waking-day resting heart rate and HRV; the latter are daily averages, not necessarily overnight measurements. Comparisons require at least three known nights on each side.
- **Limits and remaining work:** Workout history and intensity can be unavailable; those nights are not counted as easy. Workout details are read for at most 20 workouts. The current feature is retrospective: a live workout-end warning and a separate day-plan nudge have not been implemented.
- **Code:** [eveningHabits.ts](../src/health/data/eveningHabits.ts), [insights.ts](../src/health/data/insights.ts), and [EveningCard.tsx](../src/health/react/kit/EveningCard.tsx).

## 5. Habit check-ins and seven-day chart

- **Where:** Sleep → Tonight → **Evening check-in**. The collapsed count tracks the three questions answered today, not favorable answers. The seven-day row includes caffeine, alcohol and late meals from Home.
- **Behavior:** Record morning light, screens off before bed and a wind-down as yes/no answers. The existing late-meal question asks about eating within three hours of bed. A day is marked good when every *answered* habit has its favorable answer; unanswered habits do not count as completed.
- **Impacts:** The existing Impacts calculation also includes the new habits. It requires three days with and three without an answer and a minimum difference before displaying a comparison.
- **Storage and code:** Answers share `h2ai.checkin.v1`; see [checkin.ts](../src/health/data/checkin.ts), [impacts.ts](../src/health/data/impacts.ts), and [EveningCard.tsx](../src/health/react/kit/EveningCard.tsx).

## 6. Weekly exercise pillars

- **Where:** Activity and Activity detail → Exercise pillars. Tap **Mobility** or **Balance** to log today, or **Edit weekly goals** to change targets.
- **Behavior:** Show progress for the last seven calendar days, including today: zone 2, zones 4–5 and strength sessions. Defaults are 150 minutes, 75 minutes and three sessions; each goal is editable. Mobility and balance have separate daily manual ticks.
- **Limits:** Workout access is required, and heart-rate access is needed for zone minutes. Zone details are calculated for at most 20 workouts; the screen reports how many have details and reads at most 100 workouts. Missing zone details are not invented.
- **Storage and code:** Goals and ticks use `h2ai.exercise.goals.v1` and `h2ai.exercise.pillars.v1`; see [exercisePillars.ts](../src/health/data/exercisePillars.ts), [ExercisePillars.tsx](../src/health/react/screens/vitals/ExercisePillars.tsx), and [insights.ts](../src/health/data/insights.ts).

## 7. Phone before bed

- **Where:** Home → Sleep detail (latest night) → **View bedtime screen time**, on Android outside demo mode.
- **Behavior:** After the user opens the view and grants Usage Access, Android usage events estimate screen-on time in the hour before up to 14 recent recorded sleep starts. The current week's top apps are shown. A rolling goal selects the previous week's most-used app and compares its current per-recorded-night average with half its previous average.
- **Privacy and limits:** The view does not save, upload or export app names, usage times or the goal; results are cleared from view when the app backgrounds. Unknown screen-state or app history is not treated as zero. Android may retain too little history for the previous-week baseline; foreground-event estimates can be incomplete and split-screen apps can overlap.
- **Remaining work:** This data is not currently included in Impacts or compared with sleep outcomes there.
- **Code and tests:** [ScreenTimePlugin.kt](../android/app/src/main/java/com/expensetracker/app/ScreenTimePlugin.kt), [UsageTimeline.kt](../android/app/src/main/java/com/expensetracker/app/screentime/UsageTimeline.kt), [BedtimeScreenTime.tsx](../src/health/react/screens/home/BedtimeScreenTime.tsx), [bedtimeScreenGoal.ts](../src/health/data/bedtimeScreenGoal.ts), and [ScreenTimePluginRegistrationTest.kt](../android/app/src/test/java/com/expensetracker/app/ScreenTimePluginRegistrationTest.kt).

## 8. Waist-to-height ratio

- **Where:** Home → **Weight**, beside the height controls. Height is also editable under Coach → **Body & profile** → **Edit**.
- **Behavior:** Enter, change or remove waist in centimetres. The app divides waist by the saved height, or by a usable Health Connect height when no manual height is saved. It displays the ratio and the suggested reference of under 0.5 for many adults.
- **Limits:** A ratio needs both measurements and is not a diagnosis. Waist is not used to adjust the existing body-age estimate.
- **Storage and code:** Waist uses `h2ai.waist.v1`; see [profile.ts](../src/health/data/profile.ts), [vitality.ts](../src/health/data/vitality.ts), and [WeightPanel.tsx](../src/health/react/screens/home/WeightPanel.tsx).

## 9. Lab trends

- **Where:** Coach → **Records** → Lab trends. A single chart opens automatically. With multiple tests, tap a latest result to open its chart.
- **Behavior:** Chart recognized CRP, hs-CRP, HbA1c, glucose, fasting glucose, total cholesterol, LDL, HDL, triglycerides, vitamin D and ferritin findings from saved lab reports.
- **Limits:** A chart needs results on at least two distinct valid report dates, with the same recognized test and unit. Only non-negative numeric values are charted; inequalities, missing dates or units, and different units are not converted or combined. Review extracted findings against the original reports.
- **Storage and code:** Report metadata is in local storage and document files are in IndexedDB; see [records.ts](../src/health/data/records.ts), [RecordsSheet.tsx](../src/health/react/sheets/RecordsSheet.tsx), and [labTrends.test.ts](../src/health/data/labTrends.test.ts).

## 10. Recurring check-up reminders

- **Where:** Coach → **Records** → Check-up reminders.
- **Behavior:** Blood test, dental and eye reminders are off by default. Choose a month, day from 1–28, and a six- or twelve-month interval. The defaults are yearly for blood and eye and six-monthly for dental. Notifications are scheduled for 9 am using calendar rules.
- **Limits:** Notifications require Android permission and may be affected by device settings. Dates are user choices to discuss with a clinician, not prescribed medical schedules. Six-month reminders use two annual rules, not a fixed 180-day interval.
- **Storage and code:** Settings use `h2ai.checkups.v1` and `h2ai.checkups.applied.v1`; see [checkups.ts](../src/health/data/checkups.ts), [checkupReminders.ts](../src/health/core/checkupReminders.ts), and [CheckupReminders.tsx](../src/health/react/sheets/CheckupReminders.tsx).

## 11. Fiber, added sugar and ultra-processed food

- **Where:** Home → **Meals** opens Food. **Add meal** and **Take photo** lead the sheet. Coach → **Daily readings** shows today's calorie progress and a meal shortcut. **Fiber, added sugar & processing** opens optional fields and starts expanded for existing estimates. **Edit nutrition goals** is under today's nutrition. The weight-based protein goal is separate from the calorie-based macro split.
- **Behavior:** Meals can record optional fiber, added sugar and an ultra-processed yes/no flag. The food estimation path can suggest these fields when known; the user can edit them. The daily summary shows recorded totals and coverage, plus editable defaults of 30 g fiber and 1.6 g protein per kilogram of weight.
- **Limits:** Missing values are not zero and totals may be partial. A per-kilogram protein target requires a weight. Estimates and processing classifications are not measurements. Added sugar and processing do not change the existing diet-balance score.
- **Storage and code:** Food entries use `h2ai.food.v1`; extra goals use `h2ai.nutrition.extra-goals.v1`. See [food.ts](../src/health/data/food.ts), [gemini.ts](../src/health/data/gemini.ts), [nutritionExtras.ts](../src/health/data/nutritionExtras.ts), and [NutritionSummary.tsx](../src/health/react/food/NutritionSummary.tsx).

## 12. Home fitness tests

- **Where:** Home → **Score & body age** → **Home fitness tests**. Expand **Latest results and changes** for comparisons. Deleting a result requires confirmation.
- **Behavior:** Save and delete push-up counts, sit-and-rise points, eyes-closed one-leg balance seconds and grip strength in kilograms. A balance timer is available; it stops without saving if the app backgrounds. The sheet charts results across dates and shows safety guidance. The body-age card displays the latest result and change from the previous result for each test.
- **Remaining work:** These observations **do not change numeric body age**. A validated combined conversion for these specific tests and the app's population has not been established. Do not invent coefficients or describe an unsupported conversion as biological age. Any future integration needs a suitable validated model, population and input requirements, plus clear labeling.
- **Storage and code:** Results use `h2ai.fitness-tests.v1`; see [fitnessTests.ts](../src/health/data/fitnessTests.ts), [FitnessSheet.tsx](../src/health/react/sheets/FitnessSheet.tsx), [vitality.ts](../src/health/data/vitality.ts), and [VitalityCard.tsx](../src/health/react/screens/home/VitalityCard.tsx).

## 13. Wind-down mode

- **Where:** Home → Sleep detail (latest night) or Vitals → Sleep → Tonight → **Start wind-down**. Expand **Guided breathing** for the optional exercise. An Android wind-down voice reminder can also open the routine after unlock.
- **Behavior:** The breathing sheet offers a checklist for screens, lights, tomorrow's tasks and relaxing, a 60-minute timer, and a separate 60-second manual pulse-count timer.
- **Limits:** Checklist state and timers last only while the sheet is open and do not send alerts. The pulse timer does not measure heart rate or diagnose anything.
- **Code:** [WindDown.tsx](../src/health/react/sheets/WindDown.tsx), [BreathingSheet.tsx](../src/health/react/sheets/BreathingSheet.tsx), and [App.tsx](../src/App.tsx).

## 14. Post-meal walk and sit-less nudges

- **Where:** Health → More → Movement and eye reminders, on Android outside demo mode.
- **Behavior:** Enable a 30-minute movement reminder and/or a reminder to consider a 10-minute walk after a recently logged meal. Meal changes are sent to the native scheduler; a walk reminder is due about ten minutes after the meal. Only one recent meal reminder is kept at a time. Reminders respect the chosen same-day active hours; old meals and due times outside those hours are skipped.
- **Speech:** The user may opt in to spoken movement and walk notifications. Preparing voice sends two fixed generic sentences to the configured speech service and saves the returned clips on the device for offline reuse. Preparing again applies the currently selected voice.
- **Limits:** These are timed notifications, not detection of sitting or confirmation of a walk. Android may delay or suppress them depending on notification permission, device settings, volume and Do Not Disturb.
- **Code:** [BreakReminders.tsx](../src/health/react/screens/more/BreakReminders.tsx), [HealthApp.tsx](../src/health/react/HealthApp.tsx), [BreakRemindersPlugin.kt](../android/app/src/main/java/com/expensetracker/app/BreakRemindersPlugin.kt), [BreakReminders.kt](../android/app/src/main/java/com/expensetracker/app/breaks/BreakReminders.kt), and [BreakSchedule.kt](../android/app/src/main/java/com/expensetracker/app/breaks/BreakSchedule.kt).

## 15. VO2 max and trend

- **Where:** Heart detail → Readings and VO2 max trend.
- **Behavior:** Show the latest available VO2 max and, when there are at least two daily values, a 30-day chart. The trend keeps the latest valid positive sample for each local day.
- **Limits:** Availability depends on a device or app writing VO2 max to Health Connect and the relevant permission. Devices estimate it differently.
- **Code:** [metrics.ts](../src/health/data/metrics.ts), [health.ts](../src/health/data/health.ts), [HeartDetail.tsx](../src/health/react/screens/vitals/HeartDetail.tsx), and [vo2History.test.ts](../src/health/data/vo2History.test.ts).

## 16. Sleep, phone and home checklist

- **Where:** Home → Sleep detail → Sleep, phone and home checklist.
- **Behavior:** Manually check optional ideas for darkness, temperature, noise, charging the phone outside, bedtime mode, grayscale, do-not-disturb while driving, alarms and a clear route to the bedroom.
- **Limits:** The checklist records choices only; it does not change Android settings or verify the environment.
- **Storage and code:** Uses `h2ai.sleep.setup.v1`; see [info.ts](../src/health/data/info.ts) and [SleepSetup.tsx](../src/health/react/screens/home/SleepSetup.tsx).

## 17. Eye and posture reminders

- **Where:** Health → More → Movement and eye reminders for a timed eye notification; the separate Voice reminders settings include eye and posture kinds.
- **Behavior:** The text eye reminder is scheduled every 20 minutes during active hours and suggests looking approximately 20 feet away for 20 seconds. Optional eye and posture voice reminders participate in the existing voice scheduler.
- **Limits:** The voice scheduler has its own selected interval and active hours; it is not the same as the 20-minute text schedule. Reminders do not detect posture or actual screen use.
- **Code:** [BreakReminders.tsx](../src/health/react/screens/more/BreakReminders.tsx), [BreakReminders.kt](../android/app/src/main/java/com/expensetracker/app/breaks/BreakReminders.kt), and [voiceReminders.ts](../src/health/data/voiceReminders.ts).

## Data, safety and scope

- Health Connect and Android Usage Access are separate permissions. A missing permission, measurement or historical event must not be interpreted as a zero reading.
- Saved local settings and observations use the keys identified above. Lab files use IndexedDB. Bedtime screen-usage details are calculated in memory on demand rather than persisted.
- Some existing features use external AI services when the user invokes them, including food estimation. Optional movement-reminder voice preparation sends only the two generic reminder sentences; the prepared clips are stored on-device.
- The requested exclusions remain exclusions: no drugs or injections, clinic therapies, supplement dosing, hair or skin product recommendations, or fixed personal calorie and bedtime prescriptions are introduced by this work. Headphone decibel monitoring was excluded. Sauna logging was optional and is not part of this implementation.
- The existing body-age figure is a rough app estimate, not a validated biological-age measurement. Home fitness observations are contextual and remain outside its numeric calculation.

## Verification and release status

As of 29 December 2026, the focused longevity regression run passed **90 tests across 26 files**, the TypeScript check and production build passed, and the targeted Android unit tests passed. An isolated Android emulator was used to check the native screen-time bridge, reminder settings and notification sound channel, clip replacement, and reminder restoration after reboot. The emulator used synthetic audio and lacked real historical screen usage: **real-phone playback, OEM behavior and real usage history remain unverified**.

An earlier broader Home flow run had **11 failures also reproduced against a clean HEAD baseline**; they were not attributed to this work. The working tree is uncommitted; no push or release is implied by these checks.

Useful commands from the repository root:

```powershell
npx tsc -b
npm run build
npx vitest run src\health\data\evening.test.ts src\health\data\bedtimeScreenGoal.test.ts src\health\data\fitnessTests.test.ts src\health\data\vitality.fitness.test.ts src\health\react\screens\more\BreakReminders.test.tsx
```

For targeted Android unit tests:

```powershell
Push-Location android
.\gradlew.bat :app:testDebugUnitTest --tests 'com.expensetracker.app.ScreenTimePluginRegistrationTest' --tests 'com.expensetracker.app.screentime.UsageTimelineTest' --tests 'com.expensetracker.app.breaks.*'
Pop-Location
```

Before a release, resolve the partial items above and test permissions, history, reminder delivery, audio playback and reboot behavior on a real Android phone.
