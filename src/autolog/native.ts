import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { isNativeApp } from '../native/platform'

/** One notification the phone kept for the app to read: a short, redacted copy of its words. It is deleted once the app has taken it. */
export interface QueuedNotification {
  packageName: string
  title: string
  text: string
  postedAt: number
  /** Where the phone was when the alert arrived: one look, taken on the phone, only when "Record location" is on. */
  place?: { lat: number; lon: number; accuracyM: number }
}

export interface AutoLogStatus {
  /** This build of the Android app includes the notification reader at all (see docs/AUTO_LOG.md, "Play Protect"). */
  supported: boolean
  /** The person has given Notification access in the phone's Settings. */
  access: boolean
  /** Android is running the reader right now (it can be stopped by the phone to save battery, and is asked to come back). */
  connected: boolean
  /** The app's own switch, as last handed to the phone. */
  enabled: boolean
  /** How many notifications are waiting to be read. */
  waiting: number
  /** Why the reader is not available, in plain words, for the person to read out when something is wrong. */
  why?: string
}

/** The Android side (android/.../AutoLogBridgePlugin.java). */
interface AutoLogPlugin {
  status(): Promise<AutoLogStatus>
  /** Which apps to read, and whether to read at all. Everything else is ignored on the phone. */
  configure(options: { enabled: boolean; packages: { package: string; sms: boolean }[]; place?: boolean }): Promise<void>
  /** Opens the phone's Notification access screen for this app. */
  openAccessSettings(): Promise<void>
  /** Opens this app's App info page, where "Allow restricted settings" is for apps installed outside the Play Store. */
  openAppInfo(): Promise<void>
  /** Takes what is waiting, and forgets it on the phone. */
  take(): Promise<{ items: QueuedNotification[] }>
  /** Asks Android to start the reader again if it was stopped. */
  reconnect(): Promise<void>
  /** Forgets everything waiting, unread. */
  clear(): Promise<void>
  addListener(event: 'queued', listener: () => void): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<AutoLogPlugin>('AutoLog')

const NOT_AVAILABLE: AutoLogStatus = { supported: false, access: false, connected: false, enabled: false, waiting: 0 }

/** How things stand. In a browser, or if the phone will not say, nothing is supported. */
export async function readStatus(): Promise<AutoLogStatus> {
  if (!isNativeApp()) return NOT_AVAILABLE
  try {
    return await plugin.status()
  } catch (e) {
    return { ...NOT_AVAILABLE, why: `The app could not ask the phone: ${e instanceof Error ? e.message : String(e)}` }
  }
}

export async function configure(enabled: boolean, packages: { package: string; sms: boolean }[], place = false): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    await plugin.configure({ enabled, packages, place })
    return true
  } catch {
    return false
  }
}

export const openAccessSettings = (): Promise<void> => plugin.openAccessSettings().catch(() => undefined)
export const openAppInfo = (): Promise<void> => plugin.openAppInfo().catch(() => undefined)
export const reconnect = (): Promise<void> => plugin.reconnect().catch(() => undefined)
export const clearWaiting = (): Promise<void> => plugin.clear().catch(() => undefined)

/** What is waiting, taken off the phone. Empty where there is no phone. */
export async function takeWaiting(): Promise<QueuedNotification[]> {
  if (!isNativeApp()) return []
  try {
    return (await plugin.take()).items ?? []
  } catch {
    return []
  }
}

/** Calls `onQueued` when the phone has just put something in the queue while the app is open. Returns how to stop. */
export function onQueued(onQueued: () => void): () => void {
  if (!isNativeApp()) return () => undefined
  let handle: PluginListenerHandle | undefined
  let stopped = false
  void plugin.addListener('queued', onQueued).then((h) => {
    if (stopped) void h.remove()
    else handle = h
  })
  return () => {
    stopped = true
    void handle?.remove()
  }
}
