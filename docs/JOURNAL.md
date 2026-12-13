# Journal: a Fit-style activity timeline for the Health app

Status: **Phases 1–5 implemented; Android device acceptance is still required.** A successful local build does not verify Health Connect consent, screen-off recording, route writes, automatic activity transitions, or WorkManager timing on a phone.

### Phase 1 implementation

- Native: [JournalPlugin](../android/app/src/main/java/com/expensetracker/app/JournalPlugin.kt), [Room cache and source records](../android/app/src/main/java/com/expensetracker/app/journal/JournalDatabase.kt), [sync repository](../android/app/src/main/java/com/expensetracker/app/journal/JournalRepository.kt), and [pure session rules/builders](../android/app/src/main/java/com/expensetracker/app/journal/SessionRules.kt). Kotlin 2.2.20 matches capgo; Room uses kapt.
- Web: [bridge and permission facade](../src/health/data/journal/plugin.ts), [useJournal](../src/health/data/journal/useJournal.ts), and [JournalView](../src/health/react/screens/home/JournalView.tsx). Health Home has four tabs; Money keeps its existing pages. Journal is available even before the other Health data loads.
- The list reads Room independently of sync. First import reads the last 30 days in seven-day windows, recording completed windows so an interrupted import resumes. Tokens are acquired **before** importing; per-type changes, source deletions and token advancement commit transactionally. An expired/invalid token reconciles the last 30 days and leaves older cached data intact.
- Original source IDs and normalized records are retained alongside merged entries. This lets a deletion unmerge a duplicate correctly and lets a step, distance or heart-rate change rebuild an affected summary. Route points remain local to the Android Journal database; route previews are used by the Journal UI, and full points are requested only to display a selected route.
- Permission ownership is settled: `requestPermissions({ kinds })` in the design is exposed as `requestJournalPermissions(kinds)` on the web side, calling capgo's existing `requestAuthorization`. Native Journal checks grants only; there is no second permission launcher. History and background grants are reported, not requested. Automatic backfill beyond the initial 30 days is not included; the native range API supports explicitly requested ranges subject to Health Connect permissions.
- `getEntries` supports offset/limit/kinds plus an optional `afterId` anchor for stable older pages while new rows arrive. It returns `total`. `journalChanged` includes updated entries and removed IDs, so already-loaded older rows are corrected without re-reading every page.
- While Journal is selected and foregrounded, refresh runs every 15 seconds and on resume. Leaving the segment unmounts its hook. Hidden-page loading animations stop. Errors retain cached entries and offer Retry; pagination has its own error/retry state.
- Cards expand inline for source/heart-rate details and reuse the existing sleep hypnogram. Weight stays in kg, matching the app's current settings (there is no weight-unit preference yet). New-entry refresh preserves the visible card's scroll position.
- The Journal database is excluded from Android cloud backup and device transfer. Journal totals are excluded from AI context until the separate Journal switch is enabled, and from manual exports until the user selects the Journal totals option. Both paths use activity count, duration, steps and distance only; they never include route points, maps, entry IDs or source names.
- Automatic activity detection is an explicit opt-in. Android's Activity Recognition Transition API detects sustained walking, running and cycling; sessions of at least five minutes are saved locally as inferred entries. It does not request location, create routes, or write detected sessions to Health Connect. A real overlapping Health Connect workout takes precedence. Detection is restored after device reboot while permission remains granted.
- No new UI library components were needed: the installed beUI Tabs, Button, RefreshButton, Loader and TextShimmer are reused with existing semantic tokens. The four-tab strip gets its own header row on Health so it fits small phones.
- Journal route maps now reuse expense Maps' MapLibre/OpenFreeMap street style. Activity cards offer a direct **View route map** action, Start/Finish markers, zoom, fit and expand controls. Tiles load only after that action; hiding the map releases it. Light/dark style changes preserve the route. Tile failures retain a local route sketch and offer Retry. Automatic time-only detections never fabricate a map. The development-only demo includes one illustrative route; production web does not.

### Validation and phone acceptance

Local checks:

```powershell
npx tsc -b
npx vitest run src\health\data\journal\journalExport.test.ts src\health\data\aiContext.test.ts src\health\react\screens\home\JournalView.flow.test.tsx
npm run build
npx vitest run src\health\react\screens\home\JournalView.flow.test.tsx src\ui\HomePager.flow.test.tsx src\health\react\screens\home\Home.flow.test.tsx --testNamePattern Journal
cd android
.\gradlew.bat :app:testDebugUnitTest --tests com.expensetracker.app.journal.JournalBuilderTest --tests com.expensetracker.app.journal.JournalRulesTest --console=plain
```

The broader Home/Pager regression run has seven existing failures, reproduced with the unchanged HEAD implementations: two stale pager assertions (button roles and a CSS regex), and five Home expectations about Next, check-in, customisation and timeline text. They are not changed as part of Journal.

Browser checks cover the development-only `?demo` fallback, 20-entry paging, 320px width with 44px tab targets, light/dark semantic colours, and keeping a visible card in the same position when a new entry arrives above it. Ordinary web/production builds never fabricate health entries; `?demo&empty` previews the empty state.

Still required on a real phone before the Journal is accepted:

1. On Android 13 and Android 14+, grant only sleep/weight, then activity; deny all and verify the access guidance. Confirm there is only the existing capgo permission dialog.
2. With Health Connect Toolbox or another connected app, write a five-minute walk with steps, a sleep session with stages and a weight. Verify all three entry kinds and source attribution.
3. Insert, update and delete a source record while Journal is open. Check the next refresh (normally within 15 seconds after the source writes to Health Connect), including a duplicate from another source.
4. Kill/reopen during initial import, then reopen offline. Verify cached rows appear without waiting for the other Health screens and import resumes its completed windows.
5. Revoke a grant, return to the app, and verify cached entries remain readable with clear access guidance.
6. Enable automatic activity detection, grant activity recognition, and verify screen-off walking/running/cycling produces one local entry after five minutes; short activity is ignored, Health Connect workouts take precedence, and disabling detection closes or discards the active interval by the same five-minute rule. Reboot and confirm detection is restored. This path should not request location or show a route.

No APK has been published and no real-device acceptance result is claimed. Complete the device acceptance checklist before treating the feature as production-accepted.

If you are picking this up cold, read the implementation notes above and sections 1 to 4, then section 11 (phases). The architecture and build facts below describe the original design snapshot where not superseded above.

---

## 1. What we want

A **Journal** in the Health app: a timeline, newest first, of what the person did, built from data other apps put in Health Connect plus walks recorded by this app.

- Walking, running, cycling and other activities, each as one entry with duration, distance, steps and calories.
- Sleep, as its own kind of entry, with stages.
- Weight, as entries on the same timeline.
- A **route map** for walks and runs: a small thumbnail in the list, the full route on the entry's page.
- A **live walk**: steps, pace and the route drawing as the person moves, saved as an entry when it ends.
- A refresh that feels live: new data shows within seconds when the app is open, and within about 15 minutes when it is not.
- It looks and feels like the rest of the app (beUI components, our colours), and it works offline from a local cache.

Not goals: copying Google's code or look, a social feed, workout coaching, anything that sends location off the phone.

### The decisions (the user said "ok" to the recommended set on 2026-12-07)

| Decision | Choice |
|---|---|
| Language of the data engine | **Kotlin**, in a new Capacitor plugin in the Android app |
| Order of work | **In phases** (section 11); stop for review after each phase |
| Map | **MapLibre + OpenFreeMap**, sharing expense Maps' street style; supersedes the original Leaflet choice |
| Where it shows | A new **Journal segment** next to Timeline / Overview / Next in Health Home |
| Live data | Own recorded walks are live; data from watches and other apps is near-live (section 9) |

---

## 2. Rule about Google's code

Everything below was learned from **reading Google Fit's shipped app** (version 2025.11.20) with static analysis: class names, string constants, SQL text and decompiled methods. That tells us the *design*. **We do not copy Google's code.** Fit's code is Google's, it is minified (classes named `foj`, `efk`, `fnl`) and it leans on Google internals we do not have. Everything in this repo is written fresh from the design in this file. The decompiled files stay out of the repo.

How sure each fact is: **Observed** = seen in strings or decompiled code. **Inferred** = reasoned from names. **Unknown** = not found. Nothing was run on a device.

---

## 3. How Google Fit's Journal works (what we learned)

### 3.1 The list reads a local cache, not the sources

- **Observed.** The list runs `SELECT * FROM journal_entries ORDER BY end_time_ms DESC LIMIT ? OFFSET ?`. It is a newest-first list with offset paging over a SQLite table.
- **Observed.** The table is `journal_entries(id TEXT PRIMARY KEY, journalEntry BLOB, start_time_ms, end_time_ms, write_time_ms, activityType)`. Writes are `INSERT OR REPLACE`.
- **Observed.** Sessions have their own tables: `session_entries(id, start_time_ms, end_time_ms, activity_type, metadata)` and `session_queries(start_time_ms, end_time_ms, last_update_time_ms)`. The second one records **which time ranges were already fetched**. An `evict_oldest_session_query_trigger` trims the oldest ranges.
- **Observed.** The list screen handles these states: no entries, error loading, error loading the next page, error loading the previous page, reached the end. Reaching the next page logs an event.
- **Observed.** Entries have four kinds: header (a day title), session, session correction (a prompt), and sleep. A binder picks the view for each kind. An unknown kind logs "Journal list item has unknown type".
- **Observed.** Before showing a range, a filter drops entries the screen can't show and logs how many ("Filtered out N unsupported entries").

### 3.2 Refresh

- **Observed.** A refresh button (and pull to refresh) calls the journal data service. It builds a request for the first page starting at the start of today, with the page size and offset 0, runs it, then rebuilds the list.
- **Observed.** If the refresh fails, the list stays on screen. The first-page error is logged and a snackbar with Retry is shown.
- **Observed.** Between manual refreshes, background work keeps the cache current: a scheduled `SubscriptionRefreshWorker`, a platform sync requested when the app starts, and a sync-status observer that fires when data changes from a paired watch.
- **Observed.** The session syncer logs "Fit to HC sync: syncing <interval>". It reads from Google Play services and from Google's server (in parallel when a flag is on), then **writes the sessions to Health Connect**. When Health Connect refuses a write as too large it splits the request, and if one record is still too big it drops it. For an exercise session it shrinks the route and retries.
- **Observed, important.** In the code I read, Fit **writes to** Health Connect (it exports). I did not find the Journal reading other apps' data from Health Connect. Other apps put sessions into Fit's own store through Google's fitness APIs, and the Journal shows those. Fit's manifest does declare many `READ_*` health permissions, so it reads Health Connect somewhere. I did not trace where.
- **Observed.** Health Connect changes are read with change tokens: the client interfaces include `IGetChangesTokenCallback` and `IGetChangesCallback`. A Room table `SyncIntervalEntity(dataType, lowerEndpoint, upperEndpoint)` records which ranges are synced.

### 3.3 Walking, running, other activities

- **Observed.** The raw types are `com.google.activity.segment` (blocks of walking, running, biking, still...), `com.google.step_count.delta` (with `cumulative` and `cadence` variants) and `com.google.sleep.segment`.
- **Observed.** Sessions are "calculated". Query names: `SESSION_GENERATOR_QUERY`, `SESSION_V2_QUERY`, `RAW_STEP_AND_ACTIVITY_QUERY`, `ACTIVITY_DATA_QUERY`. The session helper fetches sessions ending in a padded window, then also sessions that start and end inside the interval, and merges three reads (stored sessions plus two type reads).
- **Observed.** Activity type comes from the activity-segment data. A "still" value is treated as no activity.
- **Observed.** When activity recognition predicts movement, Fit starts passive location and speed collection ("User predicted to be performing activity, subscribing to passive locations and speed").
- **Observed.** Heart points come from heart-rate samples (`HeartPointFromHeartRateSamplesTransformation`) or from activity segments (`HeartPointFromActivitySegmentsTransformation`). Heart-rate bpm filters have a low and a high threshold, and a sanity check that the low is below the high.

### 3.4 Sleep

- **Observed.** Sleep is its own type (`sleep.segment`) and **is not a normal activity type** ("Sleep types are not a valid activity for com.google.activity.segment").
- **Observed.** It has its own entry view (`SleepSessionEntryView`) and its own click event. Giving it a non-sleep entry throws.
- **Observed.** Sleep summaries load heart-rate average and chart data (with their own error logs).

### 3.5 The consistency checker

- **Observed.** A `JournalConsistencyChecker` runs over recent sessions, with a timeout. Its config has `minStepCadence`, `minDistanceRatio`, `expectingSteps`, `expectingMoveMinutes`.
- **Observed.** Rule names: walking and running with low step counts or small distance; biking that has steps; sleeping that has steps, distance, heart points, bonus heart points or move minutes.
- **Observed.** A failing session is logged as inconsistent. Fit shows a correction prompt ("accept session", "edit session", "go to session summary").
- **Unknown.** The numeric values. They are optional config, probably remote flags.

### 3.6 Routes and maps

- **Observed.** Location points are stored in `lat_lng_entries(id, timestamp UNIQUE, is_flushed, location_datapoint BLOB)`, read back `WHERE is_flushed=? ORDER BY timestamp ASC`. They are batched, then flushed.
- **Observed.** The Journal list shows small route maps: a `MinimapsJournalDecorator` fetches "minimap location data" per entry, with separate caches (`MinimapLocations`, `SessionLocation`) and a timeout, and entries use a `SessionThumbnailView`.
- **Observed.** The full map uses the Google Maps SDK (`GoogleMapOptions`, a last-workout map view) and a polyline.
- **Observed.** Routes are written to Health Connect with the exercise session (`ExerciseRoute`), and shrunk when the record is too big.

### 3.7 Weight

- **Observed.** Weight has its own query (`WEIGHT_DATA_QUERY`), its own card and edit screen, a unit preference (kg or lb), and merges samples that share a timestamp ("Multiple weight samples with the same timestamp").

---

## 4. What we already have (so we do not rebuild it)

Repo root `expense-tracker`.

| Need | Existing piece |
|---|---|
| Health Connect reads from TypeScript | `src/health/data/health.ts`, using `@capgo/capacitor-health` (steps, sleep, workouts, heart rate, weight...) |
| Sleep shape | `SleepSession` in `src/health/data/types.ts` (start, end, stages, `segments[]`, source) |
| Live steps and pace | `src/health/data/liveWalk.ts`, `stepTracker.ts` (+ tests), phone pedometer through `@capgo/capacitor-pedometer`; polls Health Connect every 15 s for watch data |
| Walking detection | `src/health/data/walking.ts`; activity weights in `activityMap.ts` |
| Weight | `src/health/react/screens/home/WeightCard.tsx`, `WeightPanel.tsx`, `src/health/data/weightPlan.ts` |
| Background location | `@capacitor-community/background-geolocation`; `src/data/location.ts`; `src/health/data/places.ts` |
| Map library | `leaflet` ^1.9.4 is already a dependency |
| Native plugins pattern | Java plugins in `android/app/src/main/java/com/expensetracker/app/` (`WidgetBridgePlugin`, `ContactPickerPlugin`, `PaymentBridgePlugin`), registered in `MainActivity.onCreate` with `registerPlugin(...)` before `super.onCreate` |
| UI components | beUI in `src/components/motion/` (Tabs, Button, RefreshButton, Loader, TextShimmer, Sound Kit); rules in `docs/BEUI.md` |
| Home pager | `src/ui/HomePager.tsx` (Timeline / Overview / Next strip); Health Home is under `src/health/react/screens/home/` |

Facts about the Android build:

- `minSdk 26`, `compileSdk 36`, `targetSdk 36` (`android/variables.gradle`).
- The **app module has no Kotlin plugin** (Java only). The capgo plugin brings Kotlin 2.2.20 and `androidx.health.connect:connect-client:1.1.0` into the build.
- The app manifest has location permissions and camera. **Health Connect permissions are not in the app manifest**; they come through the capgo plugin.
- A debug APK build takes about 11 minutes on this machine.

Limits already documented in `liveWalk.ts`: Health Connect cannot push updates; watches send data when they sync; Google Fit's own APIs close at the end of 2026, so nothing here may depend on them.

---

## 5. Architecture

```
React (Health app)                     Android (Kotlin plugin "Journal")
-----------------                      ---------------------------------
JournalView  (beUI list, map)  <---->  JournalPlugin   (Capacitor bridge)
  useJournal() hook                      |
  src/health/data/journal/*              +-- JournalRepository  (Room: entries, points, ranges)
                                         +-- HealthConnectSource (reads, change tokens, permissions)
                                         +-- SessionBuilder      (segments + steps -> sessions)
                                         +-- SleepBuilder, WeightMerger
                                         +-- ConsistencyChecker
                                         +-- WalkRecorder (foreground service, location -> points)
                                         +-- RefreshWorker (WorkManager)
```

Principles taken from Fit:

1. **The list only reads the cache.** Refresh fills the cache. The two never block each other.
2. **Remember which time ranges were already read** (`synced_ranges`), and use Health Connect change tokens so a refresh reads only what changed.
3. **Page by offset and limit**, newest first, with explicit empty, error and end-of-list states.
4. **A failed refresh never empties the list.** Show what is cached and offer Retry.
5. **Drop what the screen cannot show, and count it.**
6. **Sleep is its own kind of entry**, never an activity type.
7. **Check sessions for impossible combinations** and let the person correct them.

---

## 6. Data model (Room / SQLite, in the plugin)

All times are UTC epoch milliseconds. IDs are stable strings so `INSERT OR REPLACE` is safe.

```sql
CREATE TABLE journal_entries (
  id            TEXT PRIMARY KEY,         -- "<kind>:<source id or start_ms>"
  kind          TEXT NOT NULL,            -- 'activity' | 'sleep' | 'weight'
  activity_type TEXT,                     -- 'walking','running','biking',... (null for sleep/weight)
  start_ms      INTEGER NOT NULL,
  end_ms        INTEGER NOT NULL,
  steps         INTEGER,
  distance_m    REAL,
  kcal          REAL,
  avg_hr        INTEGER,
  value         REAL,                     -- weight in kg; sleep: minutes asleep
  source        TEXT,                     -- app that wrote it (package name)
  origin        TEXT NOT NULL,            -- 'health_connect' | 'recorded' | 'manual'
  flags         INTEGER NOT NULL DEFAULT 0, -- bit 0: inconsistent, bit 1: user corrected, bit 2: hidden
  detail        TEXT,                     -- JSON: sleep stages, splits, notes
  written_ms    INTEGER NOT NULL
);
CREATE INDEX journal_by_end ON journal_entries(end_ms DESC);

CREATE TABLE session_points (             -- route of one entry
  entry_id  TEXT NOT NULL,
  t_ms      INTEGER NOT NULL,
  lat       REAL NOT NULL,
  lng       REAL NOT NULL,
  acc_m     REAL,
  speed_mps REAL,
  PRIMARY KEY (entry_id, t_ms)
);

CREATE TABLE synced_ranges (              -- which time ranges were read, per data type
  data_type  TEXT NOT NULL,
  start_ms   INTEGER NOT NULL,
  end_ms     INTEGER NOT NULL,
  read_ms    INTEGER NOT NULL,
  PRIMARY KEY (data_type, start_ms, end_ms)
);

CREATE TABLE change_tokens (              -- Health Connect incremental sync
  data_type TEXT PRIMARY KEY,
  token     TEXT NOT NULL,
  saved_ms  INTEGER NOT NULL
);

CREATE TABLE minimap_cache (              -- simplified route for list thumbnails
  entry_id TEXT PRIMARY KEY,
  path     TEXT NOT NULL,                 -- encoded polyline of <= 60 points
  bbox     TEXT NOT NULL
);
```

Notes:

- Keep `session_points` out of the list query; the list only needs `minimap_cache`.
- Eviction: keep entries forever (they are small); keep full-resolution points for the last 90 days, then thin them to the minimap path unless the person pins the entry. Make the 90 days a constant.
- Weight and sleep entries are small; do not store derived values twice.

---

## 7. The Kotlin plugin

### 7.1 Setting it up

1. Add the Kotlin plugin to the **app module**: `org.jetbrains.kotlin.android` at the same version the capgo plugin uses (2.2.20), in `android/build.gradle` and `android/app/build.gradle`. Java and Kotlin files can sit in the same package (`com.expensetracker.app`), so the existing Java plugins keep working.
2. Add dependencies: `androidx.health.connect:connect-client` (already on the classpath through capgo, but declare it), Room (`room-runtime`, `room-ktx`, KSP or kapt compiler), WorkManager (`work-runtime-ktx`), Kotlin coroutines.
3. Register the plugin in `MainActivity.onCreate`: `registerPlugin(JournalPlugin.class)` (before `super.onCreate`, like the others).
4. Add a TypeScript wrapper `src/health/data/journal/plugin.ts` with `registerPlugin<JournalPlugin>('Journal')`, a web fallback that returns demo data (so `?demo` and tests work in a browser), and types.

Open question: capgo's plugin also asks for Health Connect permissions. Two plugins asking for overlapping permissions can confuse the permission dialog. Prefer **one** place that requests them. Easiest: our plugin uses the same permission launcher result flow, or we call capgo's `requestAuthorization` first and ours only checks. Decide when building phase 1.

### 7.2 Plugin API (what the web side calls)

| Method | Does |
|---|---|
| `status()` | Health Connect available? Which permissions granted? Background read granted? History granted? |
| `requestPermissions({ kinds })` | Opens Health Connect's permission screen for activity, sleep, weight, routes, background |
| `getEntries({ offset, limit, kinds? })` | One page from `journal_entries`, newest first. Returns `{ entries, hasMore, total? }` |
| `refresh({ scope })` | Read what changed since the last token and update the cache. `scope`: `'recent'` (today and yesterday) or `'range'` with start/end. Returns `{ added, updated, removed, errors? }` |
| `getRoute({ id })` | Full route points for an entry (for the map page) |
| `getMinimap({ ids })` | Encoded simplified paths for several entries (for the list) |
| `correctEntry({ id, activityType?, hide? })` | Person fixed a flagged entry |
| `startWalk({ activityType })` / `stopWalk()` | Live recording (section 9) |
| `addListener('journalChanged')` | Fires when the cache changed, so the list re-reads page 1 |
| `addListener('walkTick')` | Fires about once a second while recording: steps, distance, pace, last point |

Errors use Capacitor's `reject(code, message)` with stable codes: `NO_HEALTH_CONNECT`, `NO_PERMISSION`, `TOKEN_EXPIRED` (handled inside by a fresh read), `STORAGE`.

### 7.3 HealthConnectSource

- Read types: `StepsRecord`, `ExerciseSessionRecord` (with `ExerciseRoute` where allowed), `SleepSessionRecord` (stages), `WeightRecord`, `HeartRateRecord`, `DistanceRecord`, `TotalCaloriesBurnedRecord`.
- **Initial fill**: read in windows (7 days at a time) from today back as far as permissions allow, newest first, so the list fills from the top. Record each finished window in `synced_ranges`.
- **Incremental**: store a changes token per data type (`change_tokens`). A refresh calls `getChanges(token)` until `hasMore` is false, applies upserts and deletions, and saves the new token. If the token has expired (Health Connect keeps them about 30 days) or is invalid, fall back to re-reading `recent` and get a fresh token. *(Verify exact API names and the expiry against current Health Connect docs when writing the code.)*
- **Reading other apps' routes** needs the person's consent for each session (Health Connect returns a "consent required" result for the route). Do not fail: show the entry without a route and offer "Show route" that opens the consent flow. *(Verify.)*
- **Limits**: without the history permission Health Connect only returns about the last 30 days before the app was first granted access (this matches the 30-day comment already in `health.ts`). Say so in the UI.
- When writing to Health Connect (recorded walks), split a request that is rejected as too large, drop a single record that is still too large, and shrink a route and retry. This is what Fit does.

### 7.4 SessionBuilder (activity)

Input: Health Connect exercise sessions (when the source app wrote real sessions) **plus** steps and activity data for the gaps.

1. **Real sessions win.** An `ExerciseSessionRecord` becomes an entry as it is (type mapped to our names).
2. **Build sessions for the rest** from step data: group step records into a session when the cadence stays above a minimum for at least a minimum duration; split on gaps longer than a maximum gap. Starting constants (tune on real data, keep them in one `SessionRules.kt`):
   - min cadence: 60 steps/min for walking, 130 for running;
   - min duration: 5 minutes;
   - max gap inside one session: 3 minutes.
3. **Type**: from the source's activity type if it gave one, else by cadence (below the running threshold: walking).
4. **Merge** overlapping entries from two apps (two apps recording the same walk): keep the one with a route, else the longer one, and remember both sources in `detail`.
5. **Distance, kcal and average heart rate** from the matching records inside the entry's time window.
6. Drop entries shorter than the minimum, and count them (like Fit's "filtered out N").

The existing `stepTracker.ts` already holds the idea of cadence and quiet time for live data; mirror its constants so live and finished walks agree.

### 7.5 SleepBuilder

- One entry per Health Connect sleep session, **kind `sleep`**, never an activity type.
- `detail` holds the stages (`awake`, `light`, `deep`, `rem`, `out_of_bed`...) as segments with start and end, matching `SleepSession.segments` on the web side so the existing sleep chart code can draw it.
- `value` holds minutes asleep. Merge two sessions that overlap or touch within 30 minutes (a watch and a phone both recording).
- Load heart-rate average for the session window for the card.

### 7.6 WeightMerger

- One entry per weight sample, kind `weight`, `value` in kg (store kg, convert on display; keep the unit preference from the existing settings).
- When two samples share a timestamp, keep the one from the source the person prefers, else the latest written. Log the count.

### 7.7 ConsistencyChecker

Run after each refresh over the last 7 days, with a time limit (a few seconds) so it can never block refresh. Rules, same ideas as Fit, constants in `ConsistencyRules.kt`:

| Rule | Flags an entry when |
|---|---|
| walking_low_steps | walking and steps per minute below the minimum cadence |
| running_low_steps | running and steps per minute below the minimum |
| small_distance | distance below a ratio of what the steps imply (stride about 0.75 m, as `liveWalk.ts` assumes) |
| biking_has_steps | biking with a step count far above zero |
| sleep_has_steps | a sleep entry that overlaps steps, distance, or move minutes above a small threshold |

A flagged entry sets flag bit 0 and shows a prompt card under it: "Looks off: this walk has very few steps. Keep it / Change type / Hide". `correctEntry` sets bit 1 (or bit 2 for hide). Never delete source data in Health Connect.

---

## 8. Route recording and the map

### 8.1 Recording a walk (WalkRecorder)

- A **foreground service** of type `location` with a visible notification ("Recording your walk"). Needs `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` and fine location. Location permissions already exist in the manifest; the foreground-service ones do not.
- Location from the fused provider at about 1 s while moving (High accuracy), relaxing to 5 s when speed is near zero. Drop points with accuracy worse than 30 m, and jumps faster than 12 m/s for a walk (glitches).
- Points are **batched** in memory and written in groups (every 10 points or 10 seconds) to `session_points`, with a flushed flag in a small side table, so a crash loses at most a few seconds. On start, the service looks for an unfinished walk and offers to resume or save it.
- Steps come from the phone's step sensor (as `liveWalk.ts` does today) and are combined with distance from the points.
- On stop: build the entry (`origin = 'recorded'`), compute distance, pace, thumbnail path (simplify with Ramer-Douglas-Peucker to at most 60 points), then **write the exercise session and route to Health Connect** (if the person allowed writing) so other apps see it.
- The existing background-geolocation plugin can keep serving the "places" feature. Do not run both recorders at once; the walk recorder owns location while a walk is on.

### 8.2 The map (web side)

- One component `JournalMap` takes recorded points and hides the map library. It uses **MapLibre + OpenFreeMap** and the same `streetStyle` as expense Maps. Opening it shares the viewed tile area with OpenFreeMap; the route geometry stays in the local renderer.
- List previews do not load tiles. A simplified local SVG trace opens the street map inline when **View route map** is tapped. The same trace remains available if tiles fail.
- The map has an accent-coloured route with a contrasting outline, Start/Finish markers, zoom, fit and expand controls. Duration, distance, steps and calories remain in the activity card. Theme changes retain route geometry; closing a map releases its observers, markers and WebGL renderer.
- Credit OpenStreetMap contributors, OpenMapTiles and OpenFreeMap, respect the provider's usage policy, and never bulk download tiles.
- Google Maps option for later: needs a Maps SDK key and billing on the user's Google Cloud account. If wanted, implement the same `JournalMap` props on top of it. Do not paste keys into chat or commit them.

### 8.3 Privacy

- Route points stay on the device (and in Health Connect only if the person allows writing).
- The AI coach and any export must never receive raw points. If a summary is needed, send only distance and duration. Check `src/health/data/aiContext.ts` and `export.ts` so routes never leak (the existing places export already says "coordinates are never exported").
- Give a clear "Delete route" and "Delete entry" action, and delete points when an entry is hidden for good.
- Add a plain line in the permission step: why location is needed, and that it is used only while a walk is recording.

---

## 9. Live data: what is live and what is not

| Data | How | Freshness |
|---|---|---|
| Steps, pace of a walk the person starts here | phone step sensor + location, `walkTick` events | about 1 s, app can be in the background (foreground service) |
| Route of that walk | location points | about 1 s |
| Steps from the phone with no walk started | pedometer plugin (live) / Health Connect poll | seconds while the app is open |
| Data from a watch or band | Health Connect, after their app syncs | minutes behind; Health Connect cannot push, so we poll |
| Sleep, weight, other apps' workouts | Health Connect | when the source app writes it |

Refresh rules (the "live feel"):

1. **Journal open**: `refresh({scope:'recent'})` every 15 seconds (like `liveWalk.ts`), using change tokens so each one is cheap; pause when the screen is hidden.
2. **App comes to the foreground**: one refresh at once.
3. **Pull to refresh / refresh button**: refresh the recent range, keep the list on screen if it fails, show Retry.
4. **App closed**: a WorkManager periodic worker about every 15 minutes (Android's lowest), needs the Health Connect **background read** permission; battery settings can delay it. It updates the cache and the Journal shows it on next open.
5. A `journalChanged` event re-reads page 1 only, never the whole list.

Live **heart rate** from a watch is a different job (a companion app on the watch, or a band that broadcasts the standard Bluetooth heart-rate service). It is out of scope for this document. The Samsung Health heart-rate integration stays parked.

---

## 10. UI (our own look, beUI first)

Rules: read `docs/BEUI.md` first. Use beUI components where one exists and keep the app's colours (the `ai-scope` class maps beUI tokens to the app's).

- **Placement**: a fourth segment in Health Home's strip (`src/ui/HomePager.tsx` uses a beUI `Tabs` with `variant="segment"`): Timeline | Overview | Next | **Journal**. Check the pager's width on small phones (four segments); if too tight, give the strip shorter labels or an icon each.
- **List**: grouped by day with a sticky day header; each entry a card: icon by type, title ("Morning walk"), time range, duration, distance, steps; route thumbnail on the right for activities. Sleep card: stage bar and hours. Weight card: value and change since last.
- **States**: beUI `Loader` + `TextShimmer` while loading; an empty state that says what to do ("Grant access to Health Connect" / "Take a walk and it will show up here"); an error row with Retry; an end-of-list row ("That's everything so far").
- **Refresh**: beUI `RefreshButton` (already installed) in the Journal's section line, as with the other Health sections. No refresh in the global top bar.
- **Paging**: load 20 at a time, ask for the next page when the last card is near. Keep scroll position when a refresh adds entries on top.
- **Entry page**: map, numbers, the flagged-entry prompt, "Hide" and "Delete route". Use the bottom sheet or drawer beUI offers; check its slug in `https://beui.dev/llms.txt`.
- **Live walk**: a "Start a walk" button on the Journal (beUI `Button`), a live card with steps / pace / elapsed and the route drawing, and Stop. Sounds and haptics follow the existing settings (`sounds.enabled()`, `haptics`).
- Keep the phone cool (rule in `CLAUDE.md` and "Care in this app" in `docs/BEUI.md`): nothing animates forever, the 15 second refresh and the live route drawing pause when the screen or the Journal is off screen, and the map is not mounted until the entry page opens.
- Accessibility: every card is a button with a full text label (not only the icon), the map has a text summary, and touch targets are at least 44 px.

---

## 11. Phases and acceptance status

**Phase 1: read-only Journal**
- Kotlin set up in the app module; `JournalPlugin` with `status`, `requestPermissions`, `getEntries`, `refresh`, `journalChanged`.
- Room tables for entries, ranges, tokens. Initial fill and incremental refresh through change tokens.
- SessionBuilder for steps and exercise sessions; SleepBuilder; weight entries.
- Web: the plugin wrapper with a demo fallback, `useJournal()`, the Journal segment, list, paging, states, refresh button.
- No routes, no checker, no live walk, no worker.
- **Done when** on a real phone with Health Connect data: today's walks, last night's sleep and recent weights appear; refresh adds a new entry written by another app within 15 seconds of the app open; killing the app and reopening shows the cached list instantly; denying permission shows a clear empty state.

**Phase 2: routes and live walk**
- `WalkRecorder` service, `session_points`, `startWalk` / `stopWalk` / `walkTick`, saving to Health Connect with route.
- `JournalMap`, thumbnails, entry page.
- Implemented: foreground recording service, local route persistence, live metrics and route preview, per-session route consent, Health Connect exercise/route write with local fallback, and lazy full-route map.
- **Device acceptance pending:** a 10 minute walk must record with the screen off, show live steps and a route, save as an entry with a thumbnail, and appear in another Health Connect app.

**Phase 3: the checker and the background worker**
- `ConsistencyChecker`, flagged-entry prompt, `correctEntry`.
- `RefreshWorker` with the background permission.
- Implemented: consistency flags and corrections, hide/delete controls, and a 15-minute minimum WorkManager refresh that skips when background-read permission is absent.
- **Device acceptance pending:** a fake sleep-with-steps entry must be flagged and can be hidden, and the cache must update with the app closed when Android schedules the worker.

**Phase 4: coordinate-free export and opt-in AI context**
- Implemented: manual export can include Journal activity totals, only after the user selects the option. AI context has a separate Journal switch that is off by default.
- Totals include activity count, duration, steps and distance where available. Entry IDs, source names, maps, route previews and route points are excluded.
- The Google Maps SDK alternative remains optional and is not implemented; the full map uses OpenFreeMap street tiles when deliberately opened, with OpenStreetMap/OpenMapTiles credit.

**Phase 5: opt-in automatic activity detection**
- Implemented: Android Activity Recognition transitions detect walking, running and cycling without requesting location. Activities lasting at least five minutes are saved locally as inferred, route-free entries; Health Connect workouts take precedence over overlapping detections.
- Detection can be enabled or disabled from the Journal, persists across device reboot while permission remains granted, and does not write these estimates to Health Connect.
- **Device acceptance pending:** verify screen-off transitions, five-minute filtering, Health Connect deduplication, revocation and reboot behavior on a supported Android phone.

Size guess: phase 1 is the largest because of the Kotlin and Health Connect setup; phases 2 and 3 are each about the same as one of the existing native plugins plus a screen.

---

## 12. Testing

The standing rule for this project: **do not run the test suite unless asked** or when building or publishing. When tests are wanted:

- **Pure logic in Kotlin** (SessionBuilder, SleepBuilder, WeightMerger, ConsistencyRules, automatic activity transitions, polyline simplification): plain JVM unit tests with fixed inputs, no device. Put the rules in classes that do not touch Android types so they run fast.
- **TypeScript**: vitest, matching the existing `*.test.ts` and `*.flow.test.tsx` style. Test `useJournal()` with the web fallback (demo entries), the paging states and the list rendering. Update `HomePager.flow.test.tsx` and the Health Home flow tests for the fourth segment.
- **On a phone** (cannot be unit tested): permission flow on Android 14+ (Health Connect built in) and Android 13 and below (separate Health Connect app); a real walk with the screen off; battery-saver behaviour of the worker; two apps writing the same walk; route consent for another app's session.
- Seed data for a phone: write sample sessions, sleep and weights into Health Connect with a test app or the Health Connect toolbox, and keep the steps for doing so in this file once known.

---

## 13. Risks and unknowns

| Risk or unknown | What to do |
|---|---|
| Health Connect permissions asked by both capgo and our plugin | Pick one place to request; test the dialog on Android 13 and 14 |
| Exact Health Connect API for changes, token expiry, route consent | Verify against current docs when coding phase 1 and phase 2 |
| History older than 30 days needs the history permission | Show a clear note; request it only when the person asks for older data |
| Foreground service and location rules change by Android version | Test on the oldest (26) and newest supported versions; keep the service type `location` |
| Session rules (cadence, min duration) are guesses | Keep in one file, log how many entries were built and dropped, tune on real data |
| Different apps record the same walk | The merge rule in 7.4; keep the source list in `detail` |
| OSM tile policy and Google Maps cost | Thumbnails use no tiles; full map is behind one component |
| 11 minute builds slow the loop | Build the pure Kotlin logic with JVM tests first, build the APK less often |
| Route privacy | Section 8.3; check exports and AI context so points never leave |
| Fit's checker thresholds and exact segmentation are unknown | We use our own numbers; do not treat them as Fit's |

---

## 14. Where Fit's design came from (for later checking)

Fit's APK was unpacked outside this repo and read with the REA tool (`rea` CLI, with the JADX helper). The useful anchors, if anyone needs to look again: the strings `journal_entries`, `session_entries`, `session_queries`, `lat_lng_entries`, `MinimapLocations`, `JournalConsistencyChecker`, `JournalActivityCheckerConfig`, `Fit to HC sync`, `com.google.activity.segment`, `com.google.sleep.segment`, `WEIGHT_DATA_QUERY`; and the paths `com/google/android/apps/fitness/journal/…`, `…/data/session/impl/CalculatedSessionHelper`, `…/ahp/downsync/DefaultSessionIntervalSyncer`. The minified class names are not stable between versions, so search by those strings, not by class name. None of that code is in this repo.
