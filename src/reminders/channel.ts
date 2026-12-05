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

/** What every notification the app schedules carries, so it uses the channel (Android 8 and later) and the sound (before that). */
export const SOUND_FIELDS = { channelId: CHANNEL_ID, sound: SOUND } as const
