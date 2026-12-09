# Auto-log: how Expense Tracker logs payments from notifications

Auto-log is an **optional** extra in the Android app. When your bank, a UPI app or a bank text message says you paid (or received) money, the app adds it to your list, so you do not have to remember. Typing a payment works exactly as before. It is off until you switch it on, and you can switch it off at any time.

This page says, in plain words, what it reads, what it keeps, and where to check that this is true. The code is small on purpose; every file mentioned here is meant to be read.

## The promises

1. **Nothing leaves your phone.** Auto-log uses no network. There is no server, no analytics and no upload. (The app's other features that use the internet, such as the optional AI coach, never receive notification text.)
2. **Only money alerts from a short list of apps are looked at.** The list is one table, [`src/autolog/senders.ts`](../src/autolog/senders.ts). A notification from any other app is ignored the moment it arrives: not read, not kept.
3. **Chats are never read.** In your messages app, only messages from a bank's sender name (such as `VM-HDFCBK`) are kept. A message from a person never passes.
4. **One-time codes are never kept.** Anything with "OTP", "verification code", "do not share" and the like is dropped, whatever else it says. (Android 15 and later also hides OTP text from apps like this one.)
5. **The words are not stored.** A short copy of a money alert waits in the app's private storage until the app opens (usually seconds, never more than three days), is read, and is then deleted. What stays is only the transaction: amount, who, the day, the last four digits of the account and a reference number (these two only so the same payment is not logged twice).
6. **You can see and fix everything.** Each logged payment is marked **Auto** in your list. Tap it to change it, or swipe to delete it (deleted items go to the trash for 30 days, like any other). Changing it removes the mark.
7. **You are in control.** Android makes you allow this yourself, in its own Settings ("Notification access"). You can take it away there, or switch auto-log off in Settings → Automatic → Log from notifications, whenever you like.

## How it works

```
a notification arrives
        │
        ▼
AutoLogListenerService.java   (Android calls it; allow-list check, drops group summaries and ongoing ones)
        │  title + text only
        ▼
AutoLogFilter.java            (an amount, a word about money, no code, not a chat; else forgotten here)
        │  cut to one short line, card numbers cut to the last four digits
        ▼
AutoLogQueue.java             (private storage; the same alert posted twice is queued once)
        │  "queued" event, or the next time the app opens
        ▼
src/autolog/parser.ts         (is it really a payment? amount, in or out, who, account, reference, day)
        │
        ▼
src/autolog/dedupe.ts         (the bank's text and the payment app both announce it: log one)
        │
        ▼
src/autolog/ingest.ts         (category: your own choice for that name, else a guess; saved as source "auto")
```

The files, smallest useful path to audit them:

| File | What it is | Size |
| --- | --- | --- |
| `android/app/src/main/java/com/expensetracker/app/AutoLogListenerService.java` | The only code that sees other apps' notifications | ~85 lines |
| `android/app/src/main/java/com/expensetracker/app/AutoLogFilter.java` | The first gate: what is even kept | ~80 lines |
| `android/app/src/main/java/com/expensetracker/app/AutoLogQueue.java` | The private queue, with a short memory against repeats | ~145 lines |
| `android/app/src/main/java/com/expensetracker/app/AutoLogBridgePlugin.java` | The bridge to the web app (`status`, `configure`, `take`, settings screens) | ~160 lines |
| `android/app/src/autolog/AndroidManifest.xml` | The one manifest entry that makes the app appear under Notification access | 1 service |
| `src/autolog/senders.ts` | The allow-list of apps | one table |
| `src/autolog/parser.ts` | Notification text → transaction, as pure functions | ~370 lines |
| `src/autolog/dedupe.ts`, `ingest.ts` | Same payment seen twice; saving | small |

Tests: `src/autolog/parser.test.ts` (about 50 realistic examples, including what must be **ignored**: codes, failed or pending payments, offers, reminders, balance alerts, card-bill receipts, chats), `src/autolog/ingest.test.ts` (saving and de-duplication) and `android/app/src/test/java/com/expensetracker/app/AutoLogFilterTest.java` (the phone-side gate). Run them with `npx vitest run src/autolog` and `cd android && .\gradlew testDebugUnitTest`.

In Settings there is a **Try a message** box (it works in a browser too): paste a bank message and see exactly what would be logged, or why it would be ignored. It runs on the phone and saves nothing.

### What the parser will not do

When it is not sure, it says nothing. A missed payment costs you a few seconds to type; a made-up one is a wrong number in your records. It ignores: one-time codes; failed, declined, pending or initiated payments; collect requests, reminders, bills that are due, offers and promotions; payments that *will* happen later; balance and limit alerts (a balance is never taken for the amount); card-bill payments "received" on the card (the debit from your bank is what is logged). Money received is logged only if you turn on "Also log money received" (off by default).

### Known limits

- Bank and app wordings vary. A message it does not understand is ignored, not guessed. Add a test case and a pattern (see `parser.test.ts`) if one of yours is missed.
- The category is a guess from the name (or what you chose for that name before). Fix it once and it is remembered.
- Which account a payment belongs to is not matched (only its last four digits are kept); it goes to your first account until you change it.
- A messages app's notification shows the latest message; if several arrive at once, only the latest text is visible to it.
- The same payment typed by hand a moment before is **not** silently skipped (it might be a second tea); the new entry is logged and marked "Maybe a repeat".
- The bank and app package names in `senders.ts` are the commonly published ones. Banks change them; check yours with `adb shell pm list packages | findstr bank`.

## Android details this follows

Notification access is Android's own mechanism for an app to read notifications, through a `NotificationListenerService`. The app follows the current platform documentation:

- **Declaration.** The service is declared with `android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"` and an intent filter for `android.service.notification.NotificationListenerService`. Only the system can hold that permission, so only the system can start it. No other permission is added: not `READ_SMS`, not `RECEIVE_SMS`, not `POST_NOTIFICATIONS`, not `INTERNET` for this feature.
- **Lifecycle.** Nothing is done until `onListenerConnected()`; after `onListenerDisconnected()` the only call made is `requestRebind(ComponentName)`, which the platform documents as the one safe call in that state. The app also asks for a rebind when it is opened, if access is granted but the reader is not running.
- **Granting access.** It cannot be granted inside the app. The app explains why first, then opens the system screen: `Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS` with `EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME` (Android 11 and later, straight to this app's switch), falling back to `ACTION_NOTIFICATION_LISTENER_SETTINGS`. It notices when access is later given or taken away, each time the app comes back to the front.
- **Restricted settings (Android 13 and later).** An app installed from outside the Play Store (a downloaded APK) is blocked from notification access until you choose **App info → ⋮ → Allow restricted settings**. The app says so and has an "Open App info" button. Android 15 adds a confirmation step for apps from untrusted sources.
- **Sensitive content (Android 15 and later).** Untrusted listeners no longer receive the text of notifications that contain a one-time code. That is in line with what this feature wants anyway; codes are dropped.
- **Battery.** A notification listener is bound by the system, not kept alive by the app, so there is no foreground service, wake lock or battery-exemption request. The phone may still stop it; the app asks for it to be restarted. Some makers' power managers are stricter: if auto-log stops after a while, set the app's battery use to "Unrestricted" in App info.

Sources used (checked for this version):

- [NotificationListenerService reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService): declaration, `onListenerConnected`, `onListenerDisconnected`, `requestRebind`, threading.
- [Settings reference](https://developer.android.com/reference/android/provider/Settings): `ACTION_NOTIFICATION_LISTENER_SETTINGS` and `ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS`.
- [Android 15 behaviour changes](https://developer.android.com/about/versions/15/behavior-changes-all): one-time-code redaction for untrusted notification listeners. (The [Android 16 page](https://developer.android.com/about/versions/16/behavior-changes-all) has no change to notification listeners.)
- [Android Authority on restricted settings and Android 15 sideloading](https://androidauthority.com/android-15-restricted-settings-sideloading-3481098), [on enhanced confirmation mode](https://www.androidauthority.com/android-15-enhanced-confirmation-mode-3436697) and [Kaspersky on Restricted Settings in Android 13 and 14](https://kaspersky.com/blog/android-restricted-settings/49991): why "Allow restricted settings" appears and how to reach it.
- [Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby): background limits and the battery-optimisation list.
- [Google Play Protect developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance) and [the India enhanced fraud protection announcement](https://blog.google/intl/en-in/products/launching-enhanced-fraud-protection-pilot-in-india/): see the next section.

## Play Protect: read this before sharing the APK

Google Play Protect has a feature that **blocks installing an app that asks for Notification access (or reads SMS, or is an accessibility service) when the install comes from a web browser, a messaging app or a file manager**, rather than from the Play Store. It started as a pilot and now covers India. This is the same reason the older "payment pop-ups" feature in this repository (`src/payments`) was switched off in version 1.2.1: the app could not be installed from a downloaded APK.

So the notification reader is a **build option**:

| Build | Command | Result |
| --- | --- | --- |
| With auto-log (the default) | `cd android && .\gradlew assembleDebug` | The reader is in the manifest. Install it with `adb install`, Android Studio, or from the Play Store, where Play Protect does not block it. A downloaded APK may be refused on a phone where Play Protect's fraud protection applies. |
| Without | `.\gradlew assembleDebug -PautoLog=false` | No reader, no notification access request. The APK installs everywhere, and the app simply does not show the feature (Settings says it is not in this copy). |

The default is set by `autoLog=true` in `android/gradle.properties`; change it there to flip the default for every build. The app finds out which kind it is at run time (`AutoLogBridgePlugin.supported()`), so one web build works with both.

Google lists notification aggregation and similar as allowed uses and "accessing notification content without explicit user consent" as disallowed. Auto-log asks first, in plain words, and only reads a short allow-list. If you publish to the Play Store you will also need a Prominent Disclosure and a declaration for this permission; the in-app offer and this page are written to support that.

## What was and was not tested

Tested on a computer: the parser and de-duplication (vitest), the phone-side gate (JUnit), type-check, that the Android project compiles and merges its manifest with the reader present and absent.

**Not tested on a real phone**, because notification access cannot be given or exercised in a browser or in unit tests: the Settings hand-off and "Allow restricted settings" on your phone's Android version, a real bank's notification wording, the reader being stopped and restarted by your phone's battery manager, and how Play Protect treats the APK on your device. Please try it on your phone and send a (redacted) example of any message it misses.
