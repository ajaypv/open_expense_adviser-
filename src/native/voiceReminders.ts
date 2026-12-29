import { registerPlugin } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'

export interface VoiceReminderItem {
  /** Whole number, one for each reminder (the minute it is for), so setting them again replaces the same alarm. */
  id: number
  /** When it goes off, in milliseconds. */
  at: number
  kind: string
  title: string
  body: string
  /** The sound, as base64, and what kind of file it is (mp3, wav, ogg or m4a). Left out for a reminder with no voice. */
  audio?: string
  ext?: string
}

export interface VoiceReminderStatus {
  /** Whether Android lets the app set alarms to the minute (otherwise they come within a few minutes). */
  exactAlarms: boolean
  notifications: boolean
  scheduled: number
  next: number
}

interface VoiceRemindersPlugin {
  addListener(eventName: 'windDownLaunch', listener: () => void): Promise<PluginListenerHandle>
  takeWindDownLaunch(): Promise<{ pending: boolean }>
  schedule(options: { items: VoiceReminderItem[] }): Promise<{ scheduled: number }>
  cancelAll(): Promise<void>
  status(): Promise<VoiceReminderStatus>
  openExactAlarmSettings(): Promise<void>
  test(options: { title: string; body: string; audio?: string; ext?: string }): Promise<void>
}

/** The Android side of the voice reminders (VoiceRemindersPlugin.kt). Not there in a browser: callers check for the app first. */
export const VoiceReminders = registerPlugin<VoiceRemindersPlugin>('VoiceReminders')
