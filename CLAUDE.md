# Notes for AI agents working in this repo

## UI components: use beUI where possible

Before building a control, chart, picker, menu, toast, loader or sound by hand, check [beUI](https://beui.dev) ([llms.txt](https://beui.dev/llms.txt)) for a component that does it, and use that.
Read `https://beui.dev/r/<slug>.md` first, install with `npx shadcn@latest add @beui/<install-slug>`, and put it in the list in [docs/BEUI.md](docs/BEUI.md).

Everything about how, with the Windows stray-`@`-folder fix after each install, what is installed, and where beUI fits in this app, is in [docs/BEUI.md](docs/BEUI.md). Read it before adding a component.

Keep the phone cool: nothing that animates forever, and pause what is off screen (see "Care in this app" in that file).

## Checks

- Type-check with `npx tsc -b` (plain `tsc --noEmit -p .` checks nothing in this repo).
- Android release: bump `versionCode` and `versionName` in `android/app/build.gradle`, `npm run android:debug`, then commit, push and publish a pre-release `android-v<version>` with the APK.
