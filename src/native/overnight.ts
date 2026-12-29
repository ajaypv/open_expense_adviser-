import { registerPlugin } from '@capacitor/core'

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
}

/** The Android side of the overnight insights beta (OvernightPlugin.kt). Not there in a browser or on iOS: callers check `overnightAvailable()` first. */
export const Overnight = registerPlugin<OvernightPlugin>('OvernightInsights')
