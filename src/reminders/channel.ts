import { LocalNotifications } from '@capacitor/local-notifications'

/**
 * Where the app's notifications go on Android, and the sound they make. From Android 8 the sound belongs to a channel, not to each
 * notification, and a channel's sound cannot be changed once it exists: so a new sound means a new id (the number at the end), and the
 * old channel is left to the phone. The sound file is android/app/src/main/res/raw/notify_chime.wav.
 */
export const CHANNEL_ID = 'reminders-chime-1'
/** The file in res/raw, with its extension (the plugin leaves the extension off for the channel). */
export const SOUND = 'notify_chime.wav'

let made: Promise<void> | null = null

/** Makes the channel, once. Safe to call before every schedule; never throws (a phone with no notifications just has none). */
export function ensureChannel(): Promise<void> {
  made ??= (async () => {
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Reminders',
        description: 'Your reminders, budget alerts and doses, with a soft chime',
        importance: 4,
        sound: SOUND,
        vibration: true,
        visibility: 1,
      })
    } catch {
      /* not Android, or the channel could not be made: notifications still come, with the phone's own sound */
    }
  })()
  return made
}

/** The app's picture in the notification, beside the words (android/.../res/drawable-nodpi/ic_notify_large.png), and its accent colour. */
const LARGE_ICON = 'ic_notify_large'
const ACCENT = '#3B86E8'

/**
 * What makes a notification worth pulling down, following Android's guidance for expandable notifications: the same words collapsed, and
 * when the person drags it down (or it is the first on the shade) the fuller text in the big-text style, under a small line that says
 * which part of the app it is from. `extra` is what the expanded text adds to the short one; with none, the short text is shown whole.
 */
export function expandable(summary: 'Money' | 'Health' | 'Alerts', body: string, extra?: string) {
  return {
    largeIcon: LARGE_ICON,
    iconColor: ACCENT,
    summaryText: summary,
    largeBody: extra ? `${body}\n${extra}` : body,
  } as const
}

/** What every notification the app schedules carries, so it uses the channel (Android 8 and later) and the sound (before that). */
export const SOUND_FIELDS = { channelId: CHANNEL_ID, sound: SOUND } as const
