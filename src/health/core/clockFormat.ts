/**
 * Global 12-hour / 24-hour clock format preference (`h2ai.clock.format`).
 * Defaults to the device/browser locale preference when unset, and notifies listeners
 * so every timestamp in Health updates immediately when toggled in Profile.
 */
import { useSyncExternalStore } from 'react'

export type ClockFormat = '12h' | '24h'
const KEY = 'h2ai.clock.format'
const listeners = new Set<() => void>()

function detectDefault(): ClockFormat {
  try {
    const sample = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle
    if (sample === 'h23' || sample === 'h24') return '24h'
  } catch {
    /* ignore */
  }
  return '12h'
}

export function getClockFormat(): ClockFormat {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === '12h' || raw === '24h') return raw
  } catch {
    /* ignore */
  }
  return detectDefault()
}

export function setClockFormat(fmt: ClockFormat) {
  try {
    localStorage.setItem(KEY, fmt)
  } catch {
    /* ignore */
  }
  for (const fn of listeners) fn()
}

export function onClockFormat(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useClockFormat(): ClockFormat {
  return useSyncExternalStore(onClockFormat, getClockFormat, () => '12h')
}

export function formatClockDate(d: Date): string {
  const hour12 = getClockFormat() === '12h'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12 })
}

export function formatClockMinutes(minutesFromMidnight: number): string {
  const m = ((Math.round(minutesFromMidnight) % 1440) + 1440) % 1440
  const d = new Date()
  d.setHours(Math.floor(m / 60), m % 60, 0, 0)
  return formatClockDate(d)
}

export function formatHourTick(hour: number): string {
  const d = new Date()
  d.setHours(hour, 0, 0, 0)
  const hour12 = getClockFormat() === '12h'
  return d.toLocaleTimeString([], { hour: 'numeric', hour12 })
}
