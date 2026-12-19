# Alifebook

A local-first money and health app you install on your phone as a PWA (Android and iOS). Everything is stored on the device. There is no account and no server. The one thing that leaves the phone is the optional map in Insights: when you press **Show map**, its pictures are fetched from OpenStreetMap, which tells them roughly which area you are looking at. Your transactions are never sent.

Type what you spent or received in the bar at the bottom, as you would say it: `450 lunch at Cafe`, `Uber 230 yesterday`, `Salary 80000`.

## Features

- Chat-bar logging with an offline parser, plus a full add form
- Money sent and received, with an estimated balance that stays hidden until you reveal it
- Home, Activity, Insights and Settings screens, in light and dark themes
- A compact launch: a circular stroke introduces the original three-fold symbol, then gives way to the Alifebook wordmark on a dark surface. The finite sequence takes 2.2 seconds plus a 250 ms fade into the ready app; repeat loads in the same tab and reduced-motion users get a short fade. Onboarding is unchanged.
- Home's Timeline has softly layered water and a shaded duck on quiet days, with a floating wake and landing ripples when tapped. Insights has detailed gold coins in a dimensional wood-and-brass treasure chest with a raised, hinged lid, wood grain and soft shadows; tilt your phone or drag through the coins to move them. These illustrations stay still with reduced motion enabled.
- Spending by category as bubbles sized by share, a donut with a legend, or a ranked list; the last 12 months as hatched pill bars with the change from the month before
- Spending pace (scroll through months and compare up to three), daily, category and weekday charts
- A globe of where each month's spending happened, drawn on the phone with no network
- A map of where each month's spending happened (OpenStreetMap, opt-in, only when you ask for it)
- Regular payments in Insights: what they cost a month and a year, what is left to pay this month, the next 30 days, what is due next, and spending that looks regular but is not set up yet
- What keeps coming back: the habits and monthly bills you pay again and again
- A trail of what changed your balance (by source, with the latest entries), and a label on entries added from regular payments or imported
- Budget tracking and CSV / JSON export
- Works offline once installed

### Motion in the illustrations

Phone tilt and movement drive the Timeline water and duck, and the coins in Insights. Sensor directions follow the screen in portrait and landscape. Tilt is smoothed, tiny movement noise is ignored, and old acceleration fades out rather than continuing to push the artwork. Coins respond to both sideways and vertical movement and use fixed simulation steps for consistent behavior at different screen refresh rates.

On iPhone, the first tap requests motion permission. Without permission or sensors, the illustrations use gentle automatic movement; with reduced motion enabled, they stay still. Browsers that only provide acceleration including gravity use a filtered movement estimate.

### Health Home overview

**WHOOP Home demo:** open **Health > More > Demo screens > WHOOP Home** for a separate, lazily loaded reference-inspired page. It works without Health Connect or a WHOOP account. Three local mock days populate the Sleep / Recovery / Strain dials and their breakdowns, the activity timeline, Health monitor, interactive stress chart, daily plan, customizable seven-metric dashboard, Healthspan and daily outlook. Day navigation changes the whole sample day; plan toggles and dashboard visibility are demo-local and reset when the page is left. All values are explicitly fictional, no WHOOP API is called, and real health data and settings are never changed.

The demo has its own dark Obsidian shell. The supplied 25.5-second design video is the visual reference for Home, Recovery and Stress Monitor: rounded-square orange/teal/blue gauges, a compact date header, a two-column snapshot, activity badges and metric rows. Gauges count up and sweep together over two seconds; detail gauges also grow into place over 550ms. These are frame-informed approximations, not recovered native timing curves. Motion is finite, starts in view and respects reduced motion. The offline/mock indicators stay visible. The standalone preview's persistent translucent navigation opens Overview, Recovery, Healthspan, a section menu (including My plan), or exits to Alifebook. Its BoardUI direction provider uses `en-US`; styling does not change the saved theme or other screens.

Follow-up screenshots refine the demo with Sleep `#A75D33`, Recovery `#2E947F`, Strain `#2168C1` and flat `#181818` cards. These are scoped semantic-token overrides, not global theme changes. The snapshot uses dark icon badges, previous-sample Steps/resting-heart-rate values, and a fictional stress timestamp. Activities show duration/strain badges, stacked times and sample detail actions. Add/Start Activity open explicitly non-recording previews, not live workout tracking.

Recovery and Strain now open full pages rather than inline score breakdowns. Recovery has contributor rows and weekly Recovery, HRV, respiratory-rate and Sleep Performance charts, with actionable chevrons, straight HRV/respiratory segments and two-line date labels. Stress Monitor has a 0-3 gauge, an interactive day timeline, insight disclosure, Total day / Non-activity / Sleep comparison bars, breathing-session preview cards and educational disclosure. Moon and workout glyphs align with the sample sleep/activity windows. Activity fixtures supply `startMinute` and `endMinute` (24-hour clock minutes), plus optional numeric `strain`; the chart uses these times instead of unrelated hard-coded exercise windows. Every displayed action has a local destination, but breathing cards do not play guided sessions and the settings disclosure does not change device settings. Original landscape illustrations replace the reference's photographs; no video frames, photos, wordmarks or native code are bundled.

The Sleep dial opens a separate Sleep pillar, not an inline breakdown. The Sleep activity opens that night's session directly. The pillar links to the session, while contributor and session-metric explanations lead to week, month and six-month mock trends. Session details include sampled sleep-stage and heart-rate charts, stage totals, and local edit/delete/restore actions. Editing changes only the displayed time window: original mock stages, scores and trends remain explicitly unchanged, rather than pretending to reprocess WHOOP's algorithms. Back returns through nested pages and restores the selected day, Home settings, scroll position and originating control. Only secondary explanations, time editing and delete confirmation use sheets. The isolated development preview uses document scrolling so the entire flow is reachable.

This Sleep flow is independently implemented from the APK's observed Home pillar state, navigation declarations and display-model structure, with 16/12px section-spacing equivalents. Its contributor and section reference is WHOOP's public [App Store Sleep screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/54/3f/3b/543f3b8c-01b3-ffae-390a-df8b14598c34/iOS-6.9-1320x2868-Vertical-Frame_02-SLEEP.png/1200x2600bb.jpg): grouped percentage contributors, three-level status markers, an insight card and a Last night's sleep section with Edit. The dial now shares the video's rounded-square visual language; the video does not show the dedicated Sleep page, so this is not evidence of its exact layout. Published [metric-card close-ups](https://gadgetsandwearables.com/2025/05/05/whoop-new-sleep-score-metric/) corroborate the percentage displays. The mock "Dive into my sleep" action opens our session details, not verified WHOOP Coach behavior.

Hours vs. needed is the ratio of recorded asleep minutes to `sleep.needMinutes`; High sleep stress uses `sleep.session.highStressPercent`, not the Stress Monitor's 0-3 scale. The displayed Poor/Sufficient/Optimal categories follow [WHOOP's published Sleep ranges](https://whoop.my.site.com/whoopsupport/s/article/WHOOP-Sleep?language=en_US). Sleep scores, consistency, efficiency and stress percentages remain fictional fixtures; the overall scoring algorithm is not implemented.

This is not a verified pixel-exact copy of Android 5.484.0: the public Sleep image is an iOS marketing reference, and the supplied design video does not establish all signed-in routes, native timing curves or feature-flag variants. The app retains Alifebook branding and semantic colors. Page transitions are prototype choices; the presence of 300ms navigation resources in the APK does not establish that every transition uses them.

`screens/whoop/videoData.ts` supplies deterministic, fictional 15-minute stress samples and weekly display history. Stress breakdown minutes are aggregated from the same samples as the timeline; comparison bars are explicitly fictional, not inferred personal baselines. These illustrative calendar-day sleep windows are separate from the recorded overnight session's High Sleep Stress percentage. Existing three-day fixtures remain unchanged.

For direct offline development, run `npm run dev -- --host 127.0.0.1 --port 5181 --strictPort` and open `http://127.0.0.1:5181/?demo=whoop`. This development-only entry mounts the mock preview without onboarding, the Money screens, or `HealthProvider`. It passes the typed `WHOOP_MOCK_DAYS` array directly to `WhoopHome`; no real session, account or device is needed. Production ignores this query parameter. Returning to Alifebook loads the normal application, including its existing lock and onboarding gates.

The prototype's fixture contract is `WhoopMockDay` in `src/health/react/screens/whoop/mockData.ts`: each day needs a unique `id`, `daysAgo`, `scores` (sleep, recovery, strain), sleep breakdown (including positive `needMinutes`), recovery and strain labels, Healthspan display values, stress categories/values, seven dashboard metrics, activities, plan items and outlook text. `sleep.session` adds bedtime/wake-time minutes on a 24-hour clock, asleep/deep/REM minutes, latency, wake events, `highStressPercent` (0-100), and aligned stage/heart-rate sample arrays. Stage levels are 0 = Deep, 1 = Light, 2 = REM, 3 = Awake; sample times are distributed over the original recording window. Trends reuse the supplied days where available and explicitly fictional seeded history elsewhere. These are our display inputs, **not a discovered WHOOP API or injection schema**. The supplied 5.484.0 release APK has no declared demo/mock/debug entry component in REA's manifest inventory. That does not prove there is no internal test support; reference-app injection and exact signed-in flows remain unverified and require a supported offline/debug build or developer-provided injection contract.

The overview leads with three tappable dials for Sleep, Recovery and Strain. They use the existing local health calculations; when strain is unavailable, the third dial explicitly shows Activity and step-goal progress instead. Missing readings stay empty, and a measured zero stays zero. Tapping a dial opens its matching detail page.

Those detail pages now use the same reference-inspired layout as the mock demo: a full-screen Back/date/info header, large synchronized rounded-square gauge, contributor/readings cards and thin weekly charts. Recovery shows available daily vitals and their personal-range context; Strain keeps steps and energy separate from its estimate. Sleep groups its score contributors and opens a separate recording page with actual stage timings, stage totals and overnight heart rate when supplied. Explanations use secondary sheets; history chevrons open full pages with the recorded history. Back restores the previous page's scroll and originating control, and returning Home preserves its existing state. The original Sleep/Heart/Activity sections remain reachable.

The main app never imports the demo's fictional score history. Only the current Recovery, Strain or Sleep Performance estimate is known, so earlier score bars remain gaps. Existing duration and vital histories retain their recorded values. High sleep stress is explicitly unavailable rather than synthesized, and imported sleep records are read-only here: no mock edit/delete controls are presented as real functionality. Internal page scrolling uses BoardUI's progressive ScrollFade under a stationary header; motion is finite and respects reduced motion.

The main Health overview now shares the reference's rounded-square animated gauges, brown Sleep / green Recovery / blue Strain accents, two-column icon snapshot and compact activity rows. Cards use `#181818` in dark mode and adapt to the saved light theme. The snapshot uses the existing personal-range assessment, actual steps and latest heart rate; stress remains this app's labelled 0-100 estimate, not the mock demo's 0-3 scale. Missing readings are not filled with fictional values.

The Stress monitor and Health monitor snapshot tiles open dedicated full-screen pages. Stress follows the reference arch gauge, recorded sleep/workout timeline markers, non-activity level breakdown, insights, history and breathing-session structure. Its timeline retains hourly gaps and uses this app's four existing 0-100 levels; the breakdown counts scored hourly buckets, not invented minutes or a WHOOP comparison baseline. Day arrows browse available recorded days. Sleep stress remains unavailable, and the breathing action opens the existing guided session with its saved pattern and duration. Health monitor follows [WHOOP's public personal-range/metric-detail structure](https://www.whoop.com/au/en/thelocker/health-monitor-feature/) with this app's existing four daily vitals and personal ranges. Metric taps open recorded history; Back restores the monitor's scroll and focus. Skin temperature is explicitly unavailable rather than replaced with body temperature. No WHOOP assets or scoring algorithms are copied.

My day shows today's connected sleep/workout records, a day-review action and workout heart-rate details where available. View Activity opens the existing Activity page; Start Walk opens the real live-walk tracker, not the demo's non-recording preview. Walk, Water, Meal and Wind down shortcuts retain their existing actions. My plan still opens Next. My dashboard uses thin annotated step bars with the configured goal line, keyboard/touch inspection and week comparison, plus straight HRV/respiratory charts when those histories exist. Gaps remain missing and measured zeroes count as readings. No historical Recovery or Sleep Performance scores are fabricated.

The body explorer follows in the customizable section order instead of preceding the daily readings; its thumbnail shortcut and disconnected access remain available. Existing saved section ordering and visibility are preserved. For a browser-only preview of the main Health app, use `http://127.0.0.1:5181/?demo`; add `&empty` for its existing missing-data preview. These development-only fixtures do not replace production Health Connect data.

Health's Timeline / Overview / Next header strip is temporarily commented out, with Overview shown on entry. The page implementations, swipe navigation and My plan shortcut remain intact; Money's Home tabs are unchanged.

The Heart rate snapshot tile opens a matching full-screen detail page: a finite animated latest-sample number and timestamp, today's recorded hourly-average chart with sleep/workout markers, and average/lowest/highest readings labelled for the selected data range. Resting heart rate remains a separate daily measure; tapping it opens the existing personal-range/history page and Back restores the Heart rate page's scroll and focus. No live stream, training zones, minute-level history or time-in-zone totals are fabricated. Missing and future hours stay empty. The original Heart section, including its sensor controls, is still reachable through **Open all Heart readings**.

This layout takes reference from WHOOP's public Home structure and the supplied Android package inspection. It does not include WHOOP code, media, account access or proprietary readings. The signed-in Home of the supplied APK has not been visually verified, so this is not a pixel-exact reproduction.

### Your body: personal signals and reported readings

Health Home's **Your body** section connects the existing licensed reference anatomy to your available data. Fresh sleep, movement, heart-rate and oxygen readings appear as labelled, tappable hotspots. Selecting a hotspot or its accessible reading button focuses that region and explains the evidence, with an action to review sleep, heart readings or activity, or start a walk. Highlights mean data is available, not that an organ is healthy or unhealthy. The **Explore skeleton** shortcut and buttons for every region remain available. This is not a scan or personalised model; its shape and sex do not determine readings. The preview stays open until you minimise it.

Sleep compares daily totals, and resting heart rate compares its latest sample with prior daily averages, using at least three recorded days in the preceding seven calendar days. Comparisons exclude gaps, invalid values, the measurement's own day and future days; each states the sample count and average. Without enough history, the app shows the reading without inventing a trend. Older readings are not highlighted or compared. Steps show progress and remaining steps against the app's configured goal (8,000 by default), never an unfinished day versus a full-day average. Missing or denied readings produce no hotspot. **All readings & logs** reveals the detailed cards and logging controls.

The reading cards show steps, sleep, heart rate, resting heart rate, weight, oxygen saturation, distance, active calories, HRV, breathing rate, blood pressure and body fat, plus other available Health Connect measures. Each reported value includes its source (when supplied), date/time or daily period, and an older-reading label after 24 hours (36 hours for sleep). These labels indicate age, not clinical validity. Missing, denied and failed reads are distinct; a default zero is not treated as a reported daily total. Demo values are explicitly labelled. Anatomical links organise readings, not assess organ function. The section also opens before Health Connect is connected, so local logs, notes and the connection action remain accessible.

Meal, water and manual weight logs are separate from Health Connect totals to avoid double counting. Regional health notes and logging actions remain available. No new permissions, medical inference, AI calls or external data uploads are added. Refresh uses the existing Health Connect reader. Without WebGL, every reading and body-part button remains usable. The renderer sleeps after camera/material changes settle, pauses offscreen, uses low-power WebGL, and resolves neutral colours from the app's theme.

Research behind these choices: [Android Health Connect data types](https://developer.android.com/health-and-fitness/health-connect/data-types), [AHA heart-rate context](https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/all-about-heart-rate-pulse), [CDC sleep guidance](https://www.cdc.gov/sleep/about/index.html) and [NHS fluid guidance](https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/). Consumer readings and incomplete logs are not diagnoses; the dashboard does not claim organ function or deficiencies from them.

## How the chat bar understands what you type

There is no AI and no network call. A small set of rules in [`src/ingest/localParser.ts`](src/ingest/localParser.ts) runs on the device, in this order:

1. **Date.** Words like `yesterday`, `3 days ago`, `last friday`, `5th`, `28 oct` or `01/10/2026` are found, removed from the text and used as the date. With none, it is today.
2. **Amount.** Numbers are read with `₹`, `Rs`, `450/-`, `18k`, `2 lakh`, `1 crore` and commas (`80,000`). With several numbers, the one with a currency mark wins, otherwise the largest.
3. **Money in or out.** `salary`, `received`, `refund`, `credited`, `cashback`, `bonus`, `got paid`, `paid me` and `got … from` mean money came in. Anything else is spending. Wages you pay are spending: `maid salary 8000`, `salary to driver`.
4. **Name.** Filler words (`spent`, `paid`, `on`, `at`, `to`, `for`, `the`) are dropped. Payment words (`cash`, `card`, `UPI`, `gpay`) set the payment method. What is left, in title case, is the name.
5. **Category.** The words are matched against a keyword list per category and the first match wins, for example `lunch`, `cafe`, `swiggy` → Food & Dining and `uber`, `petrol`, `metro` → Transport. Nothing matched means Other.
6. **It learns from you** ([`src/ingest/learn.ts`](src/ingest/learn.ts)):
   - **Your corrections win.** If you filed a name under a different category than the keywords guessed, the app uses your category next time. An entry that only agrees with the guess teaches nothing, and the chat bar's own fall-back to Other is not counted as a choice, so a keyword added later still works.
   - **Newer choices count more.** A choice loses half its weight every 90 days, so a few recent corrections beat many old ones.
   - **Words count too.** If two or more entries agree on a distinctive word (`Zudio kurta` and `Zudio shirts` both Shopping), a later `zudio 500` goes there as well. The exact name is tried first.
   - **How you pay.** If the message names no payment method, the app uses the one you usually use for that name.

| You type | Date | Amount | Name | Category |
| --- | --- | --- | --- | --- |
| `450 lunch at Cafe` | today | ₹450 | Lunch Cafe | Food & Dining (`lunch`, `cafe`) |
| `Uber 230 yesterday` | yesterday | ₹230 | Uber | Transport (`uber`) |
| `Salary 80000` | today | ₹80,000 received | Salary | Income (`salary`) |

Several entries can go in one message, separated by commas, `and`, `;` or new lines. `coffee 120, lunch 340 yesterday` adds two entries, both dated yesterday.

It matches words, not meaning. A plural is read as its singular (`coffees` as `coffee`, `taxis` as `taxi`), and a leading count is left out of the name (`2 coffees 100` is "Coffees", ₹100). A name it does not know lands in Other.

Fixing a guess teaches the app:
- When an entry lands in Other, the pop-up has a **Change** button next to **Undo** that opens the entry.
- When you give an entry a new category in the edit form, the app offers to move the earlier entries with the same name too (**Move**). Only the exact name counts.
- Both feed the learning above, so the next entry with that name goes to the right place. 

### Teaching it more words

The words live in their own file, [`src/ingest/keywords.ts`](src/ingest/keywords.ts), apart from the parser. It holds the category words in packs (`GENERAL`, `INDIA`, `KARNATAKA`), plus the filler and payment words.

- **Add a word:** put it in the pack and category it belongs to, as one lowercase word, for example `'ksrtc'` under `Transport` in `KARNATAKA`.
- **Add a region:** make a new pack the same shape as `KARNATAKA` and add it to `PACKS`.
- A word can appear only once across all packs, and the order in `CATEGORY_ORDER` decides ties. `src/ingest/keywords.test.ts` checks both.

## Stack

React 19, Vite, TypeScript, Tailwind CSS v4, Dexie (IndexedDB) and vite-plugin-pwa (Workbox).

UI components come from [beUI](https://beui.dev) wherever it has one (installed with `npx shadcn add @beui/<name>`): see [docs/BEUI.md](docs/BEUI.md) for how, what is installed and where it fits.

## Run it

```
npm install
npm run dev        # development
npm test           # unit tests
npm run build && npm run preview   # production build, installable as a PWA
```

## Android app (Capacitor)

The built web app also runs inside an Android app (Capacitor), in the `android/` folder. It needs a JDK (21) and the Android SDK (`ANDROID_HOME` set, platform 36 and build-tools installed); Android Studio is not required.

```
npm run android:sync    # build the web app and copy it into the Android project
npm run android:debug   # ...then build a debug APK: android/app/build/outputs/apk/debug/app-debug.apk
```

In the app, reminders are set with the phone so they arrive with the app closed, contacts open the phone's own picker, and Android's back button closes what is open before it leaves the app.

### Screen time (Android)

Open **Health > More > Screen time > View screen time**, then **Allow Usage Access**. In Android Settings, allow Alifebook to access usage data and return to the app. This permission is separate from Health Connect; More remains available without Health Connect access.

Today and Yesterday show estimated active app time, ranked by duration, in hours and minutes. The native `UsageStatsManager` event history is clipped to local calendar days (including daylight-saving changes). A prior-day lookback carries ongoing activities across midnight. Screen-off and locked intervals are excluded when Android reports them, and overlapping split-screen activities count only once in the overall total. Individual app totals can therefore add up to more than the total. System/launcher apps can appear; a package ID is shown if Android cannot provide an app name.

Usage history is read only while this view is open, on opening, Refresh, day changes, or returning to the app. No background tracking service, timer, accessibility service, or notification access is used. The app does not persist, upload, export, or send this data to AI. Use **Manage Usage Access** to revoke Android access. Browser/PWA and iOS builds explain that this Android-only feature is unavailable; they do not display invented data.

Android keeps only a limited event history, and OEMs can omit events. An activity already running before the lookback cannot be reconstructed, so these are estimates, not guaranteed matches to Digital Wellbeing. Phone acceptance: allow/deny/revoke access, return from Settings, switch apps and lock/unlock, compare today/yesterday around midnight, and check split-screen usage. Automated tests cover interval accounting and the permission/display flow; real-device validation is still required.

Auto-log (Settings > Automatic > Log from notifications) adds the payments your bank and UPI apps announce, on the phone, with nothing sent anywhere; it is off until you switch it on. How it works, what it reads and the Play Protect catch: [docs/AUTO_LOG.md](docs/AUTO_LOG.md).

Payment pop-ups ("Add ₹250 to Swiggy?" after you pay in PhonePe, Google Pay and the like) are written but switched off in this build, because they need Notification access and Google Play Protect blocks installing an app that asks for it from outside the Play Store. See `src/payments/enabled.ts` to bring them back.

It has a Spending widget for the home screen (touch and hold the home screen, choose Widgets): the same figures as the Windows widget, left for it by the app whenever they change. Both Android widgets turn their pages by themselves, each page rising in as the last lifts away. Spending goes from the month's figure, to the month's days as a half circle of bars, one for each day, to the next payment and what can be spent a day. A second, Timeline, goes from the last six days (each a dot with its date and a bar as long as the day, in the Timeline's own colours), to those days as a chart, to a few facts about them; touching it opens the app on its Timeline. The widget picker shows a preview of each.

The app keeps its data in its own storage on the phone, separate from the browser version, so move data across with Settings > export and import. Keep signing keys (`*.jks`, `keystore.properties`) out of git; `.gitignore` already skips them.

### App identity

The original three-fold logo lives in [`public/brand-mark.svg`](public/brand-mark.svg). The welcome screen uses that vector directly in the current theme's ink. After editing it, run `npm run icons:generate` to regenerate the cream-on-green favicon, 192/512 px app icons, 512 px maskable icon, and 180 px Apple touch icon. The local SVG renderer is a development dependency; no remote assets or rendering services are used.

The maskable mark fits inside the central 80%-diameter safe circle. Maskable and Apple icons have opaque square backgrounds so the operating system can apply its own shape. Installed icons may take time to refresh after a PWA update, or require reinstalling the shortcut.

### Launch animation

The web splash is in [`index.html`](index.html), outside the React root so it does not restart when JavaScript mounts. [`src/ui/launchSplash.ts`](src/ui/launchSplash.ts) coordinates it with the first ready screen, including onboarding and the PIN lock. A circular stroke and the original symbol appear, the circle clears, and the centered Alifebook wordmark settles before fading into the app. Only transforms and opacity animate; there are no loops, video downloads, per-frame JavaScript, or layout measurements.

The motion structure references the 2.2-second vector splash bundled in the supplied WHOOP 5.484.0 APK. No WHOOP code, animation data, logo, or media is included in this project. The installed beUI loader was considered, but it requires React and provides repeating loading indicators, not this finite pre-React brand sequence. The existing HTML splash remains the appropriate place for it.

The launch surface uses dark system semantic colors (`Canvas` / `CanvasText`), scoped to the splash so the app still opens in the chosen theme. Android's launch background and the Capacitor WebView background match that dark surface to avoid a blue flash during handover. The launcher icon's background is unchanged.

Tweak these commented CSS variables on `.launch-screen` in `index.html`:

| Variable | Default | Controls |
| --- | --- | --- |
| `--launch-intro` | `2200ms` | Finite circle, symbol, wordmark and hold sequence |
| `--launch-dissolve` | `250ms` | Crossfade into the app |
| `--launch-short` | `180ms` | Warm-load/reduced-motion fade |
| `--launch-fade-ease` | `ease-in-out` | Exit easing |

Durations accept `ms` or `s`. Replace the shared vector in `public/brand-mark.svg` to change the logo and regenerate icons as above. The animation stays centered in portrait and landscape, and restores keyboard focus after dissolving. A slow startup holds the completed wordmark without looping until the real first screen is ready, so total time can exceed 2.45 seconds on a slow device. Errors expose the recovery screen immediately; a stalled startup removes the overlay after 12 seconds with a console warning.

Successful launches set only a `launch-complete` flag in session storage. Reloading the same tab uses the short fade; switching back to an already open app does not replay the splash. To preview a cold launch, use an isolated browser profile/tab or remove only that session-storage flag, not app data. If session storage is unavailable, the full sequence still works and reports a warning.

Validation: `npm test -- src/ui/launchSplash.test.ts src/ui/ErrorBoundary.flow.test.tsx`, then `npm run build`. Visually check the symbol-to-wordmark handoff, slow readiness, repeat loads, reduced motion, portrait/landscape, and the native-to-web handover. Check actual mobile frame pacing on target devices before release.

## Roadmap

An AI assistant that uses your own API key, AI-generated charts, and reminders.
