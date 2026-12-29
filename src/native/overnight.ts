import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface OvernightDevice {
  /** Memory as printed on the box (a little less is reported by Android, so the plugin rounds up to the size sold). */
  ramGb: number
  minRamGb: number
  recommendedRamGb: number
  freeStorageGb: number
  needStorageGb: number
  modelGb: number
  arm64: boolean
  supported: boolean
  /** Why not: 'ram' or 'cpu'. Empty when the phone is fine. */
  reasons: string[]
}

export type OvernightState = 'none' | 'downloading' | 'paused' | 'ready' | 'error'

export interface OvernightStatus {
  state: OvernightState
  downloaded: number
  total: number
  hasToken: boolean
  enabled: boolean
  hour: number
  lastRun: number
  running: boolean
  cpuOnly: boolean
  hasResult: boolean
  hasContext: boolean
  error: string | null
  runError: string | null
}

interface OvernightPlugin {
  device(): Promise<OvernightDevice>
  status(): Promise<OvernightStatus>
  saveToken(options: { token: string }): Promise<void>
  clearToken(): Promise<void>
  download(): Promise<void>
  cancelDownload(): Promise<void>
  removeModel(): Promise<void>
  enable(options: { hour: number }): Promise<void>
  disable(): Promise<void>
  setPrompt(options: { prompt: string }): Promise<void>
  runNow(): Promise<void>
  result(): Promise<{ at?: number; text?: string }>
  clearResult(): Promise<void>
  /** One answer for the Coach chat, written on this phone. The words so far arrive as `token` events carrying the same `id`. */
  chat(options: { id: string; prompt: string }): Promise<{ text: string }>
  cancelChat(options: { id: string }): Promise<void>
  /** Reads a photo or the first pages of a PDF with the model. `data` is base64. One answer comes back for each page. */
  readDocument(options: { id: string; prompt: string; mime: string; data: string }): Promise<{ pages: string[]; pageCount: number }>
  addListener(event: 'token', handler: (e: { id: string; text: string }) => void): Promise<PluginListenerHandle>
  addListener(event: 'doc', handler: (e: { id: string; page: number; pages: number }) => void): Promise<PluginListenerHandle>
}

/** The Android side of the overnight insights beta (OvernightPlugin.kt). Not there in a browser or on iOS: callers check `overnightAvailable()` first. */
export const Overnight = registerPlugin<OvernightPlugin>('OvernightInsights')
