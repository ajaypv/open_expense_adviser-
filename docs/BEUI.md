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
| Line Chart | `line-chart` | `src/components/charts/line-chart.tsx`, `charts/line-chart/*`, `charts/xy/*` | not yet |
| Wheel Picker | `wheel-picker` | `src/components/motion/wheel-picker.tsx`, `src/lib/tick-sound.ts`, `src/lib/touch.ts` | not yet |
| Loader | `loader` | `src/components/motion/loader.tsx` | Health's loading notice and the AI summary's "Reading your day…" (with `text-shimmer`) |
| Notification Stack | `notification-stack` | `src/components/motion/notification-stack.tsx`, `action-swap.tsx`, `src/lib/hooks/use-dismiss.ts`, `use-hover-gesture.ts`, `use-tap-gesture.ts` | not yet |
| Refresh Button | `refresh-button` | `src/components/motion/refresh-button.tsx`, `text-morph.tsx` | Beside the "Updated…" line on each Health screen, at the end of Home (`HealthApp.tsx`), and Journal's section heading; the old top-right refresh is gone |
| Button | `button-base` | `src/components/motion/button/base.tsx` | The round Scan button (`nav.tsx`), the Money chat bar's plus and send (`ChatBar.tsx`), Journal's cards, access and paging actions, Screen time's disclosure, day, refresh and Usage Access actions, and Your body's data-linked signal selectors, history/walk actions, anatomy, reading filters and logging actions |
| Donut Chart | `donut-chart` | `src/components/charts/donut-chart.tsx`, `charts/donut-chart/*` | The ring at the top of Health's Next page (`NextRing.tsx`): one segment for each thing in the day, filled as it is done. No legend: the list is the legend |
| Swipeable List | `swipeable-list` | `src/components/motion/swipeable-list.tsx` | "Still to do" on Next (`NextUp.tsx`): swipe a row right for the one thing that can be done about it (add water, take a dose, log a meal), left to bring up its card. The rail needs `bg-ink/10`, since beUI's own `bg-muted` is dark here |
| Bouncy Accordion | `bouncy-accordion` | `src/components/motion/bouncy-accordion.tsx` | "Done today" on Next |
| Dynamic Island | `dynamic-island` | `src/components/motion/dynamic-island.tsx` | The pop-up that confirms what just happened (`src/ui/toast.tsx`): it blooms out of a pill under the top edge, with Undo or Change, and folds back up |
| Switch | `switch` | `src/components/motion/switch.tsx`, `src/lib/sounds/toggle.ts` | The Log from notifications page (`AutoLogSection.tsx`), with `ai-scope` and the Sounds setting |
| Click Burst | `click-burst` | `src/components/motion/click-burst.tsx` | The "Add 250 ml" button on the water card |
| Hold Action Button | `hold-action-button` | `src/components/motion/hold-action-button.tsx` | "Hold to take" on a medicine's card, so a dose is never logged by a stray tap. Its wave runs only while it is held |
| Confetti | `confetti` | `src/components/motion/confetti.tsx` | One burst from the ring when the last thing of the day is done on Next. Draws nothing with reduced motion |
| Avatar Group | `avatar-group` | `src/components/motion/avatar-group.tsx`, `tooltip.tsx` and `tooltip/*` | Who is going to a plan (Connect: Nearby, Plans, plan sheet) |
| Follow Button | `follow-button` | `src/components/motion/follow-button.tsx` | Wave and Join in Connect (`WaveButton.tsx`), as Wave / Waved and Join / Going |
| Clap Button | `clap-button` | `src/components/motion/clap-button.tsx` | Cheer on each recent activity in a profile (`ProfileView.tsx`), with a sample starting count |
| Bottom Sheet | `bottom-sheet` | `src/components/motion/bottom-sheet.tsx`, `use-on-open.ts`, `presence-gate.tsx`, `merge-refs.ts` | A person, a plan or a conversation in Connect (`Sheets.tsx`) |

Connect (the third half of the app, `src/connect/`) uses sample data only. Its home is `PeopleField.tsx`: floating portraits sized by match, with space reserved for names and selection halos (beUI has nothing like this layout, so it is by hand). Gather uses a still background; beUI Tabs switch to the illustrative Map view and set the distance. Selecting a portrait reveals a compact card with the existing Follow Button for Wave and Base Button for View profile. Empty results offer a Base Button to widen the distance. Out-of-range portraits are hidden from assistive technology as well as pointer and keyboard interaction. The new layout uses BoardUI typography and semantic color names bridged to the app's existing light/dark palette in `src/index.css`, without importing a global reset or replacing the installed beUI controls. The Plans page leads with a route card (`src/components/ui/kokonut-ai-order-status.tsx`, kokonutui, MIT, from a pasted reference: you to the meeting point, the host below), changed to import from `motion/react`, use the app's colours and have no demo timer. The bar and activity filters are also beUI Tabs.

Overview on Health's Home also has four sections of its own (`OverviewToday`, `OverviewWeek`, `OverviewQuick`, `OverviewUpNext` in `src/health/react/screens/home/`): concentric rings and pill bars drawn by hand (beUI has no component for either), the quick buttons use Click Burst, and Up next reuses the Next page's timeline stop. Each can be hidden or moved from "Customise Home".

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
