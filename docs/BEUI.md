# beUI: the component library to reach for first

[beUI](https://beui.dev) is a set of animated React components (Tailwind CSS v4 and `motion`). It is copy-paste source, not a package:
each component is installed into this project with the shadcn CLI and from then on is our own code, in `src/`.
Everything below comes from beUI's own index, [llms.txt](https://beui.dev/llms.txt), which is the page to open first.

## The rule

**Before building a control, a chart, a picker, a menu, a toast, a loader or a sound by hand, look for a beUI component that does it, and use that.**
Build by hand only when beUI has nothing close, or when it cannot meet something the app needs (see "Care in this app" below).
This applies to people and to AI agents working in the repo (it is also written in [CLAUDE.md](../CLAUDE.md)).

## How to use one

1. **Find it.** Search the list in [llms.txt](https://beui.dev/llms.txt), or the registry index at <https://beui.dev/r> (every page with its install slugs).
   One file of docs for each category: [motion](https://beui.dev/llms/motion.txt), [charts](https://beui.dev/llms/charts.txt),
   [sounds](https://beui.dev/llms/sounds.txt), [agents](https://beui.dev/llms/agents.txt), [blocks](https://beui.dev/llms/blocks.txt),
   [micro-interactions](https://beui.dev/llms/micro-interactions.txt), [guides](https://beui.dev/llms/guides.txt).
2. **Read its docs before writing code:** `https://beui.dev/r/<slug>.md` has every prop with its type and default, composition and accessibility.
3. **Install it:**

   ```
   npx shadcn@latest add @beui/<install-slug>
   ```

   The registry `@beui` is already set in [components.json](../components.json). Some pages are split into variants (Button) and install only by the variants' slugs.
   There is no runtime `beui` package: compose with the named exports of the files that were added.
4. **Fix where the files landed** (Windows, see the next section), then run `npx tsc -b`.
5. **Use it with the app's own theme.** beUI adds its theme tokens to `src/index.css` (`--border-strong`, `--success`, `--glass-*`, `--ease-*` ...); the app's palettes
   (`data-palette`) and the Health side's `--h-*` colours still decide how it looks, so pass them through `className`.
6. **Add it to the list below**, with what it is used for.

Other ways in: the MCP server <https://mcp.beui.dev/mcp> (no key), the agent skill `npx skills add starc007/ui-components --skill beui`, and
[llms-full.txt](https://beui.dev/llms-full.txt) (every doc in one large file).

## Installing on Windows: the stray `@` folder

The shadcn alias `@/components` is taken as a real folder on this machine, so every install writes its files to a folder named **`@`** in the project root
(`@\components\...`, `@\lib\...`) instead of `src`. After each install:

1. Compare what came in with what is already in `src`: `utils.ts`, `ease.ts`, `i18n.tsx`, `layers.ts` and `touch.ts` are shared and usually the same.
   **Do not overwrite** a shared file that differs (our `src/lib/utils.ts` differs from beUI's only in quote style, and ours stays).
2. Copy the rest into `src` without overwriting (`cp -rn "@/." src/`), then delete the `@` folder.
3. Check `git status` and `npx tsc -b`.
4. `npx shadcn add ... --overwrite` also replaces a file with the same name. `@beui/tabs` lands in `src/components/motion/tabs.tsx` and so does not touch `src/components/ui/tabs.tsx` (used by the Food sheet).

## Installed so far

| Component | Install slug | Files | Used in |
| --- | --- | --- | --- |
| Tabs | `tabs` | `src/components/motion/tabs.tsx` | The Health bottom bar (`nav.tsx`) and the Money bottom bar (`BottomNav.tsx`), both `icons="selected"`; the Timeline / Overview / Next strip (`HomePager.tsx`, segment); the small Money / Health switch at the top right (`ModeSwitch.tsx`, segment with icons). All with `sound`, inside `ai-scope` for the app's colours |
| Sound Kit | `sound-kit` | `src/lib/sound.tsx`, `src/lib/sounds/*` (about 50 sounds), `src/lib/audio-context.ts` | The bottom bar tick, through Tabs `sound`; the Sounds switch in More (`src/health/core/sounds.ts`) |
| Line Chart | `line-chart` | `src/components/charts/line-chart.tsx`, `charts/line-chart/*`, `charts/xy/*` | Main Health Home's real HRV/respiratory history, the mock Stress Monitor timeline and Recovery weekly history (`WhoopDetails.tsx`); Sleep's sampled stage/heart-rate charts and period trends (`SleepFlow.tsx`). Optional point readouts and value-axis visibility preserve existing defaults |
| Bar Chart | `bar-chart` | `src/components/charts/bar-chart.tsx`, `charts/bar-chart/*` | Main Health Home's real weekly steps, mock Recovery/Sleep weekly bars and Stress Monitor's stacked comparisons. Local opt-in plot props add thin bars, value readouts, hidden value axes and `referenceValue` for the step-goal line |
| Animated Number | `animated-number` | `src/components/motion/animated-number.tsx` | Shared main-Health/demo gauges' synchronized two-second count-up, with an optional easing prop; default beUI easing is unchanged elsewhere |
| Wheel Picker | `wheel-picker` | `src/components/motion/wheel-picker.tsx`, `src/lib/tick-sound.ts`, `src/lib/touch.ts` | The WHOOP demo's local bedtime/wake-time editor (`SleepFlow.tsx`), without sound |
| Loader | `loader` | `src/components/motion/loader.tsx` | Health's loading notice and the AI summary's "Reading your day…" (with `text-shimmer`) |
| Notification Stack | `notification-stack` | `src/components/motion/notification-stack.tsx`, `action-swap.tsx`, `src/lib/hooks/use-dismiss.ts`, `use-hover-gesture.ts`, `use-tap-gesture.ts` | not yet |
| Refresh Button | `refresh-button` | `src/components/motion/refresh-button.tsx`, `text-morph.tsx` | Beside the "Updated…" line on each Health screen, at the end of Home (`HealthApp.tsx`), and Journal's section heading; the old top-right refresh is gone |
| Button | `button-base` | `src/components/motion/button/base.tsx` | The round Scan button (`nav.tsx`), the Money chat bar's plus and send (`ChatBar.tsx`), Journal's cards, access and paging actions, Screen time's disclosure, day, refresh and Usage Access actions, and Your body's data-linked signal selectors, history/walk actions, anatomy, reading filters and logging actions |
| Donut Chart | `donut-chart` | `src/components/charts/donut-chart.tsx`, `charts/donut-chart/*` | Mock Sleep's stage composition and the Next page's progress ring (`NextRing.tsx`) |
| Sankey Chart | `sankey-chart` | `src/components/charts/sankey-chart.tsx`, `charts/sankey-chart/*`, `components/motion/tooltip*`, `number-ticker.tsx`, `src/lib/dev-warn.ts` (changed to `import.meta.env.DEV`, since the Money app has no `process`) | The money-flow page (`src/ui/CashFlowPage.tsx`, opened by the flow icon beside the eye on Home's spending card): income into one block, then spending by category and what was saved, for the month. `plot.tsx` has one local change: every node is named, not only those 12 px tall, so small spending categories keep their names (the page gives nodes 18 px of padding so the names do not touch); links take an optional `weight` for the room a band takes in the layout, apart from its `value` (so small flows get a readable minimum while labels keep the real amounts); and a node can set `hideLabel`. The page's "Down" option is `src/ui/VerticalFlow.tsx`: the same `layoutSankey` (same room rules) worked out down the page's length and turned a quarter, drawn still, because the chart itself only runs sideways. The Year view is built by month in `buildYearFlow` (`src/insights/cashFlow.ts`) |
| Swipeable List | `swipeable-list` | `src/components/motion/swipeable-list.tsx` | "Still to do" on Next (`NextUp.tsx`): swipe a row right for the one thing that can be done about it (add water, take a dose, log a meal), left to bring up its card. The rail needs `bg-ink/10`, since beUI's own `bg-muted` is dark here |
| Bouncy Accordion | `bouncy-accordion` | `src/components/motion/bouncy-accordion.tsx` | "Done today" on Next, Tonight check-ins and comparisons, sleep need, weekly and nutrition goals, optional meal details and fitness history |
| Dynamic Island | `dynamic-island` | `src/components/motion/dynamic-island.tsx` | The pop-up that confirms what just happened (`src/ui/toast.tsx`): it blooms out of a pill under the top edge, with Undo or Change, and folds back up |
| Switch | `switch` | `src/components/motion/switch.tsx`, `src/lib/sounds/toggle.ts` | The Log from notifications page (`AutoLogSection.tsx`), with `ai-scope` and the Sounds setting |
| Click Burst | `click-burst` | `src/components/motion/click-burst.tsx` | The "Add 250 ml" button on the water card |
| Hold Action Button | `hold-action-button` | `src/components/motion/hold-action-button.tsx` | "Hold to take" on a medicine's card, so a dose is never logged by a stray tap. Its wave runs only while it is held |
| Confetti | `confetti` | `src/components/motion/confetti.tsx` | One burst from the ring when the last thing of the day is done on Next. Draws nothing with reduced motion |
| Avatar Group | `avatar-group` | `src/components/motion/avatar-group.tsx`, `tooltip.tsx` and `tooltip/*` | Who is going to a plan (Connect: Nearby, Plans, plan sheet) |
| Follow Button | `follow-button` | `src/components/motion/follow-button.tsx` | Wave and Join in Connect (`WaveButton.tsx`), as Wave / Waved and Join / Going |
| Clap Button | `clap-button` | `src/components/motion/clap-button.tsx` | Cheer on each recent activity in a profile (`ProfileView.tsx`), with a sample starting count |
| Bottom Sheet | `bottom-sheet` | `src/components/motion/bottom-sheet.tsx`, `use-on-open.ts`, `presence-gate.tsx`, `merge-refs.ts` | A person, a plan or a conversation in Connect (`Sheets.tsx`); Health Water/Weight quick sheets with in-place full-screen expansion (`kit/ExpandableSheet.tsx`) |

Connect (the third half of the app, `src/connect/`) uses sample data only. Its home is `PeopleField.tsx`: floating portraits sized by match, with space reserved for names and selection halos (beUI has nothing like this layout, so it is by hand). Gather uses a still background; beUI Tabs switch to the illustrative Map view and set the distance. Selecting a portrait reveals a compact card with the existing Follow Button for Wave and Base Button for View profile. Empty results offer a Base Button to widen the distance. Out-of-range portraits are hidden from assistive technology as well as pointer and keyboard interaction. The new layout uses BoardUI typography and semantic color names bridged to the app's existing light/dark palette in `src/index.css`, without importing a global reset or replacing the installed beUI controls. The Plans page leads with a route card (`src/components/ui/kokonut-ai-order-status.tsx`, kokonutui, MIT, from a pasted reference: you to the meeting point, the host below), changed to import from `motion/react`, use the app's colours and have no demo timer. The bar and activity filters are also beUI Tabs.

Overview on Health's Home starts with `TodayCard`'s shared rounded-square `kit/ReferenceGauge.tsx` dials inside Base Buttons. Their Animated Number formatting supports actual scores, sleep duration and step-goal fallback without changing the existing calculations. `OverviewSnapshot` reuses the Health Monitor's `vitals()` assessment and real 0-100 stress, steps and heart-rate readings. My day (`OverviewQuick`) uses Base Buttons for today's recorded sleep/workouts and review, and reuses `WorkoutRow` for recorded heart-rate details. Start Walk opens the existing live-walk sheet. Quick logging actions and My plan are removed from the overview; Next retains its existing plan. Saved Home layouts drop the retired plan key, and the retained activities section is named My day in Customise Home. My dashboard (`OverviewWeek`) uses installed Bar/Line Charts with keyboard/touch inspection, a step-goal reference line and real HRV/respiratory history. Chart wrappers opt out of HomePager swipes. All gaps stay null; no demo fixture is imported into main Health. Each section, including the body explorer, can still be hidden or moved from "Customise Home". The overview scopes its English DirectionProvider, reference accents and flat dark surfaces without changing the saved theme.

Home and its full-screen pillar pages share score colors from `kit/tones.ts`, using the existing `performance.ts` zones rather than changing the calculations. Sleep is red below 70, amber from 70 to below 85, and green from 85. Recovery is red below 34, amber from 34 to below 67, and green from 67. Strain uses light blue below 10, blue from 10 to below 14, amber from 14 to below 18, and red from 18. Higher strain indicates effort, not a better score. Gauges and pillar charts use these colors; Sleep's quality legend matches. Missing scores and unscored sleep duration remain neutral; step-only Activity keeps its blue category color. Labels and values remain visible alongside color.

`TodayCard` keeps the three clean Sleep, Recovery and Strain gauges and places **Daily habits** underneath in the transparent, 80px-high wide `ReferenceGauge`. Its content slot holds three separate installed Base Buttons: **Meals** shows today's food-log count with a compact logged-kcal total below; **Water** shows today's logged amount in ml below one litre and litres thereafter; **Weight** shows the latest recorded kg with its date, or **Log weight** when empty. Food excludes future timestamps, and weight merges Health Connect history with local readings using `weightPoints`, excluding future days. The bar keeps the original 20px spacing below the rings, 20px horizontal content padding and 8px column gaps. Each section opens its existing Food, Water or Weight page; the frame is an accessible group rather than an image or nested button. There is no percentage fill across unrelated metrics and no calorie goal on Home. Yesterday's estimated Diet balance stays inside Food details. The other gauges' rendering and behavior are unchanged.

The habits frame opts into `ReferenceGauge`'s `borderMode="intro"`: a full coloured outline draws over the neutral track for the same two seconds as the pillar gauges, then both strokes and the column dividers fade away. There are no food-log dots or delayed marker timers. Its colour reuses Food details' `dietBalanceColor`: yesterday's completed balance is green when Balanced and amber when Needs balance; an unavailable/unconfirmed score uses the default neutral colour. The Meals button describes the score/colour source to assistive technology; the percentage stays in Food details. The sweep is an introduction, not a combined progress percentage for meals, water and weight. Reduced motion skips the decorative intro/fade; other gauges keep their persistent borders. The extra health-estimates/nutrition caption below the habits bar is removed.

Water storage contains a daily amount, not individual drinking timestamps. Instead of inventing a time-positioned water dot, the Water section has a small local bottle whose blue fill matches the actual daily amount against the existing goal. Its `animation="static"` mode draws only when the amount changes, with no animation loop or tilt subscription. Empty bottles remain empty, with blue-tinted glass and a blue cap for recognition. The individual buttons expose today's food count, logged calories, water amount and dated weight to assistive technology. Existing refresh events update these readings without extra polling.

`data/dietBalance.ts` computes a local, app-defined estimate only for finished days whose real log the person explicitly marks complete from the one-tap Food explanation; normal demo mode supplies a completed sample. Every change to a meal's time, name or nutrition totals invalidates that confirmation; missing/unconfirmed logs, unmatched foods and inconsistent amounts remain **Limited data**, never a low score. Review markers use `h2ai.diet.complete.v1`, with memory-only state in demo mode; read/write failures are surfaced. No food log migration, model request, credential access or new dependency is required.

The four equal 25-point parts are: up to five distinct matched foods; fruit and vegetable presence in the matched food table (including typical sambar); logged protein density against the existing 50 g/2,000 kcal reference; and estimated fiber density against the existing 28 g/2,000 kcal reference. Each part is rounded and capped at 25 before summing. The food-table matcher and typical-serving values are reused; a named dish suppresses a duplicate named ingredient match. **Balanced** requires 75 overall plus at least 13/25 in every part (half credit, rounded), so one gap cannot be hidden by other parts. It uses green; other assessable scores say **Needs balance** with the nutrition accent. Sugar, sodium, processing, actual produce portions and medical adequacy are not assessed. The detail page explains these limitations; this is not a validated nutrition/medical rating or a percentage of food that is healthy.

Food opened from Meals retains yesterday's calories, macros, meal-review links, score components, completeness control and a comparison with assessable days in the preceding week. At least three earlier assessed days are needed for a trend; missing days are excluded and history never defines "healthy". Editing returns to that explanation, and the existing Health refresh flow keeps today's logged totals current. Today's logging remains separate and cannot change yesterday's score.

Home's full-screen Sleep pillar (`screens/home/DeepDive.tsx`) has Previous / Latest / Next controls for recorded sleeps, including in session details. The date, duration, stages and heart-rate source follow the selected record, with bounded navigation and scroll reset. Historical Sleep Performance and activity adjustments are not stored, so earlier records show their actual duration rather than today's score; their comparison is explicitly a 7h 30m reference, not an invented personal need. The latest estimate's **Time asleep** card compares recorded minutes with the existing sleep need, states the shortfall/surplus, and shows baseline + activity + catch-up. Installed Bouncy Accordion explains the unchanged `performance.ts` formulas: a learned/clamped baseline, up to 45 minutes from yesterday's heart-rate strain, and 25% of the preceding seven recorded sleeps' shortfall capped at one hour, rounded to five minutes. Missing records are not zero sleep and today's live strain is not reused. The weekly **Time asleep** chart uses installed Bar Chart with wider bars, compact h:mm labels, keyboard/touch inspection and an explicitly labelled 7h 30m reference line. Its history ends at the selected recording date; gaps stay empty.

The Food page opens with two installed Base Buttons: **Add meal** opens Coach in typing mode and **Take photo** opens the meal photo flow. From Meals, the shared Diet gauge follows those actions. Bouncy Accordion keeps yesterday's review, score explanation and limitations one tap away. The same accordion exposes optional nutrition fields and the shared goal editor. The page header stays fixed above keyboard-scrollable content with BoardUI ScrollFade. Photo diary, swipe-delete/Undo and edit-return navigation retain their existing data flows. Calories logged today exclude future timestamps, matching Home.

Food logging also accepts optional fiber, added sugar and ultra-processing classification. Unknown values stay unknown, and the daily summary states how many logged meals contain each value. Fiber and protein-per-kg targets are editable suggestions; changing a photo estimate's portions clears its whole-meal optional estimates so they can be reviewed again. These values do not change the existing diet-balance score.

Water and Weight open installed beUI Bottom Sheets for quick logging, not full pages. Their shared `ExpandableSheet` uses an automatic-height snap for quick actions and a full-viewport snap for **Expand**, keeping the same component tree so a typed weight survives expanding/collapsing. Full mode reveals history, trends and goals; **Collapse** returns to the quick sheet. Escape, a downward dismissal or phone/browser Back collapse full mode first, then dismiss quick mode; Close dismisses either. The fixed header and keyboard-scrollable body reuse BoardUI ScrollFade, with safe-area padding. Water keeps its logged total and daily-goal meter, with explicit 250 ml / 500 ml quick-add buttons and a separate remove action; these shared controls also appear in Food. Expanded mode reveals seven selectable local-calendar days with editable totals, a return-to-today action and scroll reset. The log describes recorded water, not measured hydration.

The portalled `ExpandableSheet` panel carries `health-root` as well as `ai-scope`. The portal is outside the main Health DOM tree, so it must establish Health's semantic colour variables itself: without that scope, the water gradient and cap resolve to black. Quick and full Water views now inherit the same blue `--h-water` token in light and dark mode; Weight's body accent is also available. No palette literals or global theme overrides are added.

Home's `VitalityCard` uses two rounded, outlined panels for Overall score and Body age. The score reuses the compact `ReferenceGauge` with an out-of-100 value, while age stays a plain number in years, never a fake progress percentage. Both explicitly distinguish local estimates from AI estimates. Installed Bouncy Accordion reveals score contributors and body-age factors; Base Buttons and the existing shared Input preserve AI refresh, errors, age entry and Cancel without changing either calculation. There is no looping shimmer or pulse decoration.

The installed Base Button and ButtonLink merge classes with the project's typography-aware `cx` helper. Plain `cn` treats composite styles such as `text-body-2-semibold` as colour utilities and can drop `text-primary-foreground`, producing dark text on a dark filled button. Keeping both the composite style and semantic foreground preserves label contrast without changing button interactions.

The bottom-bar Activity page is `home/JournalView.tsx`, not the legacy Strain/Vitals Activity screen. Its recorded entries use Home's compact typography, rounded day panels, semantic route/icon accents and installed Base Buttons. Sources, per-day recorded steps, route details, corrections, pagination, refresh and scroll anchoring are preserved. Record a walk is removed from this feed; its recorder and automatic-detection controls remain available on Android in Profile > Health settings > Activity recording, including the stop action for an existing recording. Browsers do not display native recorder controls.

Coach (`screens/Ai.tsx`) is reduced to a conversation action and three suggested questions, with Home-style panels and no decorative header animation. The top profile button still opens Profile > Health settings; Coach also has a shortcut to Profile. Memory, data controls, photo/report entry points, connection checks, weight-goal plans and day review now live in that settings page's collapsed **Coach tools** accordion. Existing AI key/voice settings stay in its AI section. These moves preserve the existing chat start modes and tap-to-send suggested questions; no model request is made just by opening settings.

Weight puts the dated latest reading and today's entry before the trend. Installed Base Buttons and the shared Input provide 0.1 kg steps, a full-width save action and an optional goal form. Blank or out-of-range entries show inline, associated errors inside the dialog; an empty input never silently logs an example or previous weight. Goal removal, local/Health Connect merging, chart periods, goal progress, edit/delete and Undo keep their existing storage flows. The existing chart geometry is retained, with a bounded active index when switching to a shorter period. Weight changes stay neutral rather than being labeled healthy or unhealthy. No new dependency or component installation is needed.

The shared water logging card reuses the local `kit/WaterBottle.tsx` beside the amount, with quick-add controls below. Its existing pour, bubbles and tilt/surface physics now offer an opt-in `animation="on-change"` mode: animate on opening or a volume change, settle after 4.5 seconds, and retain the prior level for the next pour. Existing plan scenes keep their default behavior. Reduced motion stays static; the existing visibility observer pauses offscreen work. The bottle is decorative, with the amount and daily goal still written alongside it.

`DeepDive.tsx` now composes the same Base Button, Animated Number gauge and Bar/Line Charts into full-screen Recovery, Strain and Sleep pillars. Secondary recording/history pages use finite directional React View Transitions, with browser/Android Back, scroll and focus restoration. Sleep reuses the existing real-record Hypnogram and SleepHeart components rather than the demo's sampled recording. Current-only score histories leave earlier days empty. The page header stays outside its scroll region. That region uses **BoardUI** (not beUI) `ScrollFade` + `useScrollFade`, installed as `scroll-fade` at `src/components/foundations/scroll-fade/scroll-fade.tsx`; the typography-aware `cx` helper was preserved. No additional runtime dependency was required.

`MonitorPages.tsx` reuses those installed components for the main Stress and Health Monitor pages. The shared arch gauge now formats its endpoints from its actual scale (the main app uses 0-100; the isolated demo still uses 0-3), and a missing stress reading has no needle. Stress's Line Chart keeps missing/sleep/moving hours empty; its stacked Bar Chart counts scored hourly buckets using the existing four levels. Recorded session icons use the chart's measured-axis gutter, and the landscape breathing card is original CSS art with no continuous animation. Health Monitor reuses `vitals()` and the existing `VitalRangeBar`, with Base Buttons opening real daily-history Line Charts. No new dependency or registry installation is needed.

The Home Heart rate tile uses the same full-page frame with `HeartRateMonitor.tsx`: Animated Number for a finite latest-recorded bpm count-up, Line Chart for supplied hourly averages, Base Buttons for summary explanations and the resting-rate history, and the existing ScrollFade/header/Back handling. `RecordedSessionMarkers` shares the recorded sleep/workout glyph placement with Stress; Heart's local-hour source uses clock positions while Stress's timestamped buckets use elapsed positions. There is no continuously beating decoration, new polling loop or additional dependency.

The separate **Health > More > Demo screens > WHOOP Home** page uses Base Buttons for page navigation, mock plan completion and metric visibility. Charts consume typed, bundled fixtures; the page never writes real readings, plan logs or saved Home settings. All demo interactions reset when leaving the page.

Its Sleep flow reuses Tabs for recording charts and trend periods, Donut Chart for stage composition, Line Charts for sampled stages (step curve), heart rate and history, and Wheel Picker for a local 24-hour time editor. The primary Sleep pillar and sleep-session details are pages; only metric explanations and edit/delete actions use the existing Health sheet. React View Transitions provide finite page motion, with scoped reduced-motion and RTL rules.

The demo's visual shell reuses the app's Obsidian semantic palette rather than changing the saved theme. The supplied video now grounds Home's compact header, orange/teal/blue gauges, snapshot cards, activity badges and persistent glass navigation, plus separate Recovery and Stress Monitor pages. `ReferenceGauge.tsx` is a purpose-built SVG geometry exception: the live beUI Donut Chart API only supports circular segments and has no rounded-square or open-arch gauge shape. Its numbers reuse beUI Animated Number; the path sweep uses the same finite linear duration, and the wrapper only animates transform. beUI Bar/Line Charts supply all timeline, weekly and comparison charts. All motion respects reduced motion; there are no looping decorations. BoardUI's `direction` component and typography-aware `cx` helper scope direction and class merging to the English demo.

The follow-up screenshots customize the demo's semantic tokens to Sleep `#A75D33`, Recovery `#2E947F`, Strain `#2168C1` and card surface `#181818`. Snapshot icon badges, activity rows, Add/Start Activity previews and chart-header chevrons reuse the installed Base Button; no additional library is required. Remix moon/workout icons sit at the fixture windows on the Stress chart. The Line Chart's hidden-value-axis option reduces its unused gutter, and its opt-in point readouts preserve two-line date labels; ordinary chart defaults are retained.

Sleep keeps the public App Store reference's grouped contributor Base Buttons, status legend, insight/session action and local Edit action, but uses the video's gauge shape to remain consistent with Home. The video does not establish the dedicated Sleep layout. Small three-mark quality indicators are decorative status glyphs with textual equivalents, not status-history charts. Hours vs. needed and High sleep stress remain percentages throughout the overview, explanations and trends. Guided-breathing cards use original semantic-gradient landscapes rather than copying the reference photographs; opening them explicitly explains that playback is not implemented.

They also brought `digit-swap` (Donut Chart's centre readout), `number-ticker`, `text-shimmer` and `tooltip-surface` (in `src/components/motion/`) and `use-controllable` (in `src/lib/hooks/`).

## Where beUI fits in this app

These are the places a beUI component is likely a better answer than what is there now. They are candidates, not promises: check the docs, and the care list, first.

| Need in the app | beUI components to look at |
| --- | --- |
| Numbers you pick: weight, water, goals, times | `wheel-picker`, `arc-picker`, `range-slider-inline`, `date-range-picker` |
| Trends and history: steps, sleep, weight, spending | `line-chart`, `sparkline`, `bar-chart`, `donut-chart`, `heat-calendar`, `composition-chart`, `status-bar`, `sankey-chart` (spending flows) |
| Big numbers that change | `digit-swap`, `number-ticker` (installed), `text-morph` |
| Messages and pop-ups | `notification-stack`, `animated-toast-stack`, `animated-alert`, `feedback-widget` |
| Waiting | `loader`, `reasoning-text` (for the Coach thinking), `status-icon` |
| Sounds on taps, success, errors | `sound-kit` and the single sounds (`tap-sound`, `success-sound`, `error-sound`, `notify-sound`) |
| Sheets and menus | `bottom-sheet`, `drawer`, `context-menu`, `dropdown-menu`, `popover`, `command-palette`, `morphing-modal` |
| Lists | `swipeable-list` (payments), `sortable-stack` (reorder sections on Home), `pull-to-refresh`, `infinite-masonry` |
| Coach chat | `message`, `message-bubble`, `message-scroller`, `prompt-input`, `streaming-response`, `voice-orb`, `voice-note`, `citations` |
| Form controls | `switch`, `select`, `combobox`, `multi-select`, `checkbox`, `radio`, `input`, `otp-input` (the app lock's PIN), `adaptive-stepper` |
| Small rewards | `confetti`, `click-burst`, `like-button`, `copy-button`, `star-rating` |
| Tabs and navigation | `tabs`, `expandable-tabs`, `morphing-tabs`, `dock`, `breadcrumb`, `pagination` |

## Home snapshot and Steps monitor

The four Home snapshot cards use a compact icon-and-title row, a prominent real reading and short context. Health monitor shows the count in the person's usual range without repeating it; Steps shows progress toward the saved daily goal. Existing Health, Stress and Heart rate monitors keep their routes.

Both the snapshot Steps card and the dashboard's Steps heading open `screens/home/StepsMonitor.tsx` inside the same full-screen `MonitorPages` shell as Stress monitor: fixed header, Back/About, keyboard-scrollable content and the installed ScrollFade. It reuses ReferenceGauge, Base Buttons and installed Bar Chart for the actual daily total, today's hourly buckets and seven days of daily history. Day arrows browse available recorded totals in the last 30 days; future hours and missing days stay empty. Hourly history is not fabricated for earlier days. The two period summaries exclude missing readings. Goals are the current saved target, not historical targets, and a single-source daily total can differ from the hourly buckets.

The existing GoalSheet edits the shared step goal with its existing range validation; the monitor also reports a failed save instead of claiming success. `homeData.stepsOn` shares recorded walking/metric history across Home and Steps, keeping a real recorded zero distinct from a missing total. No distance, calorie or walking-time estimate is invented, no extra health read is started on opening, and no looping animation or new dependency is added.

## If `npx shadcn add` hangs on Windows

The CLI can write its files and then never return. Look for the `@` folder: if the files are in it, stop the command and use them. If it wrote nothing, fetch the registry item yourself
(`curl -fsS --ssl-no-revoke https://beui.dev/r/<slug>.json`; plain `curl` fails the certificate revocation check here) and write each entry of its `files` into `src/`, skipping files that already exist.

## Colours: `ai-scope`

beUI parts use shadcn's colour names (`bg-primary`, `bg-card`, `text-muted-foreground`). Those are mapped to the app's own colours only inside an element with the class `ai-scope`, so put `ai-scope` on the beUI part you add (Tabs, Button and Refresh Button already do).

## Care in this app

- **Heat and battery.** The phone ran hot from continuous WebGL and 60 fps animation (fixed in 2.24, see `CALM_FRAME_MS` in `WarpText`, `LaserFlow` and `LightRays`).
  Do not add an always-running animation, and be wary of `shader-background`, marquees and anything that loops by itself. Anything that moves forever should pause when it is off screen or the page is hidden.
- **Reduced motion.** beUI components respect it; keep that when wrapping them.
- **Sounds** play only after a tap and only when the person has not turned sound off; the quotes' voice is a separate thing (`useSpeaker`).
- **Tests.** The test setup (jsdom) has no `IntersectionObserver` and only a stub `ResizeObserver` (`src/test/dom.ts`); a component that needs more must be given a stand-in in the test.
- **Size.** Install only what is used. Each component brings its npm dependencies; look at `package.json` after an install.
- **Look.** Keep the app's own look: a beUI component takes `className`, so colours, radii and fonts come from the app's tokens.
