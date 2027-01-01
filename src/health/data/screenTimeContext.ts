/**
 * Opt-in phone screen time context for Coach, read directly from the native
 * Android Usage Access plugin (`src/native/screenTime.ts`).
 *
 * Privacy-first:
 * - Off by default until the user toggles "Share with Coach" in Coach memory & body context.
 * - Readings are kept in memory only (never saved to localStorage or included in exports).
 * - Gives Coach today's total screen time, yesterday's total, top apps (e.g. Instagram, YouTube),
 *   and last night's screen-on time + apps in the hour before sleep.
 */
import { ScreenTime, formatScreenTime, screenTimeSupported, type BeforeSleepNight, type ScreenTimeDay } from '../../native/screenTime'
import { DEMO } from '../core/util'
import type { SleepSession } from './types'

const PREF_KEY = 'h2ai.ai.screenTime'

export interface ScreenTimeSnapshot {
  fetchedAt: number
  access: boolean
  today: ScreenTimeDay | null
  yesterday: ScreenTimeDay | null
  lastNight: BeforeSleepNight | null
  error?: string
}

let cached: ScreenTimeSnapshot | null = null
let loading = false
let version = 0
const listeners = new Set<() => void>()

function demoSnapshot(): ScreenTimeSnapshot {
  const now = Date.now()
  const dayStart = new Date(now)
  dayStart.setHours(0, 0, 0, 0)
  const min = 60_000
  return {
    fetchedAt: now,
    access: true,
    today: {
      start: dayStart.getTime(),
      end: now,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      totalMs: 194 * min, // 3 h 14 min
      apps: [
        { packageName: 'com.instagram.android', label: 'Instagram', durationMs: 74 * min },
        { packageName: 'com.google.android.youtube', label: 'YouTube', durationMs: 52 * min },
        { packageName: 'com.whatsapp', label: 'WhatsApp', durationMs: 29 * min },
        { packageName: 'com.android.chrome', label: 'Chrome', durationMs: 23 * min },
        { packageName: 'com.spotify.music', label: 'Spotify', durationMs: 16 * min },
      ],
    },
    yesterday: {
      start: dayStart.getTime() - 86_400_000,
      end: dayStart.getTime(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      totalMs: 238 * min, // 3 h 58 min
      apps: [
        { packageName: 'com.instagram.android', label: 'Instagram', durationMs: 92 * min },
        { packageName: 'com.google.android.youtube', label: 'YouTube', durationMs: 68 * min },
        { packageName: 'com.whatsapp', label: 'WhatsApp', durationMs: 36 * min },
        { packageName: 'com.android.chrome', label: 'Chrome', durationMs: 27 * min },
        { packageName: 'com.spotify.music', label: 'Spotify', durationMs: 15 * min },
      ],
    },
    lastNight: {
      sleepStart: dayStart.getTime() - 60 * min,
      screenOnMs: 44 * min,
      appHistoryAvailable: true,
      apps: [
        { packageName: 'com.instagram.android', label: 'Instagram', durationMs: 26 * min },
        { packageName: 'com.google.android.youtube', label: 'YouTube', durationMs: 12 * min },
        { packageName: 'com.whatsapp', label: 'WhatsApp', durationMs: 6 * min },
      ],
    },
  }
}

function emit() {
  version++
  for (const fn of listeners) fn()
}

export const onScreenTimeCtx = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export const screenTimeCtxVersion = () => version

export const screenTimeCtxOn = (): boolean => {
  if (DEMO) return true
  try {
    return localStorage.getItem(PREF_KEY) === 'on'
  } catch {
    return false
  }
}

export function setScreenTimeCtxOn(on: boolean) {
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
  if (!on) cached = null
  emit()
}

export const screenTimeSnapshot = (): ScreenTimeSnapshot | null => {
  if (DEMO && !cached) return demoSnapshot()
  return cached
}
export const screenTimeLoading = (): boolean => loading

/** Reads today, yesterday, and last night's pre-sleep screen time from Android Usage Access. */
export async function refreshScreenTimeContext(sleep: SleepSession[] = []): Promise<ScreenTimeSnapshot | null> {
  if (!screenTimeCtxOn() || !screenTimeSupported() || DEMO) return null
  if (loading) return cached
  loading = true
  emit()
  try {
    const status = await ScreenTime.status()
    if (!status.supported || !status.access) {
      cached = { fetchedAt: Date.now(), access: false, today: null, yesterday: null, lastNight: null }
      return cached
    }
    const [today, yesterday] = await Promise.all([
      ScreenTime.readDay({ daysAgo: 0 }),
      ScreenTime.readDay({ daysAgo: 1 }),
    ])

    let lastNight: BeforeSleepNight | null = null
    const now = Date.now()
    const recentStarts = sleep
      .map((s) => Date.parse(s.start))
      .filter((t) => Number.isFinite(t) && t <= now && t > now - 7 * 86_400_000)
      .sort((a, b) => b - a)
    if (recentStarts.length > 0) {
      try {
        const res = await ScreenTime.readBeforeSleep({ sleepStarts: [recentStarts[0]] })
        lastNight = res.nights[0] ?? null
      } catch {
        lastNight = null
      }
    }

    cached = { fetchedAt: Date.now(), access: true, today, yesterday, lastNight }
    return cached
  } catch (e) {
    cached = {
      fetchedAt: Date.now(),
      access: false,
      today: null,
      yesterday: null,
      lastNight: null,
      error: e instanceof Error ? e.message : 'Could not read screen time.',
    }
    return cached
  } finally {
    loading = false
    emit()
  }
}

function topAppsText(apps: ScreenTimeDay['apps'], limit = 5): string {
  const sorted = apps
    .filter((a) => a.durationMs >= 60_000)
    .slice()
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, limit)
  if (!sorted.length) return ''
  return sorted.map((a) => `${a.label} ${formatScreenTime(a.durationMs)}`).join(', ')
}

/** Compact context lines injected into Coach when the user has opted in. */
export function screenTimeDigestLines(): string[] {
  if (!screenTimeCtxOn() || !cached || !cached.access) return []
  const L: string[] = []
  if (cached.today) {
    const apps = topAppsText(cached.today.apps)
    L.push(
      `- Phone screen time today so far: ${formatScreenTime(cached.today.totalMs)}${apps ? ` (top apps: ${apps})` : ''}.`,
    )
  }
  if (cached.yesterday) {
    const apps = topAppsText(cached.yesterday.apps)
    L.push(
      `- Phone screen time yesterday: ${formatScreenTime(cached.yesterday.totalMs)}${apps ? ` (top apps: ${apps})` : ''}.`,
    )
  }
  if (cached.lastNight && cached.lastNight.screenOnMs !== null) {
    const apps = topAppsText(cached.lastNight.apps, 4)
    L.push(
      `- Phone screen time in the hour before sleep last night: ${formatScreenTime(cached.lastNight.screenOnMs)}${apps ? ` (top apps: ${apps})` : ''}.`,
    )
  }
  return L.length
    ? ['', '## Phone screen time (shared by user from Android Usage Access; use for sleep, focus & wind-down suggestions)', ...L]
    : []
}
