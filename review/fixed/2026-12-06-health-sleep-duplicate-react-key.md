# Sleep detail renders duplicate sibling keys

- **Kind:** bug
- **Severity:** low
- **From:** master reviewer, 2026-12-06
- **Where:** `src/health/react/screens/sleep/NightDetail.tsx:48`, `src/health/react/screens/sleep/NightDetail.tsx:78`

## What is wrong or missing

`RaysBackdrop` and the sibling `motion.div` use the same `key={s.start}`. Navigating to Sleep and switching nights reproduces React’s duplicate-key console warning. This can make sibling reconciliation unpredictable and leaves a repeatable console error during normal use.

## Suggested change (optional)

Remove the unnecessary key from the static sibling or give the siblings distinct keys; preserve the intended remount behavior when the selected night changes.

---

_Filled in by Claude, 2026-12-06 08:05:_

- **Checked against the code:** true. `RaysBackdrop` and the `motion.div` are siblings and both had `key={s.start}`.
- **Result:** fixed.
- **What changed:** `src/health/react/screens/sleep/NightDetail.tsx`. The keys are now `rays-<start>` and `night-<start>`. Each still changes with the picked night, so both still redraw as before.
- **How it was checked:** type-check clean. In the preview, opening Sleep and picking another night raised no key warning in the console.
