import { Capacitor, registerPlugin } from '@capacitor/core'

export interface ScreenTimeDay {
  start: number
  end: number
  timeZone: string
  totalMs: number
  apps: { packageName: string; label: string; durationMs: number }[]
}

export interface BeforeSleepNight {
  sleepStart: number
  screenOnMs: number | null
  appHistoryAvailable: boolean
  apps: ScreenTimeDay['apps']
}

interface ScreenTimePlugin {
  status(): Promise<{ supported: boolean; access: boolean }>
  openAccessSettings(): Promise<void>
  readDay(options: { daysAgo: number }): Promise<ScreenTimeDay>
  readBeforeSleep(options: { sleepStarts: number[] }): Promise<{ nights: BeforeSleepNight[] }>
}

export const screenTimeSupported = () => Capacitor.getPlatform() === 'android'
export const ScreenTime = registerPlugin<ScreenTimePlugin>('ScreenTime')

export function formatScreenTime(ms: number): string {
  if (ms > 0 && ms < 60_000) return '<1 min'
  const minutes = Math.floor(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}
