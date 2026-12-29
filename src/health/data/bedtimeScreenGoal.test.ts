import { describe, expect, it } from 'vitest'
import type { BeforeSleepNight } from '../../native/screenTime'
import { bedtimeScreenGoal } from './bedtimeScreenGoal'

const now = Date.UTC(2026, 11, 29, 12)
const day = 24 * 60 * 60_000
const night = (daysAgo: number, duration: number | null, available = true): BeforeSleepNight => ({
  sleepStart: now - daysAgo * day,
  screenOnMs: available ? 3_000_000 : null,
  appHistoryAvailable: available,
  apps: duration === null ? [] : [{ packageName: 'app', label: 'App', durationMs: duration }],
})

describe('bedtime screen goal', () => {
  it('compares average use with half the previous week without storing data', () => {
    const report = bedtimeScreenGoal([night(8, 1_200_000), night(9, 2_400_000), night(1, 600_000), night(2, 1_200_000)], now)
    expect(report.goal).toMatchObject({ label: 'App', baseline: 1_800_000, target: 900_000, currentUsage: 900_000 })
  })

  it('distinguishes known zero app use from unavailable history', () => {
    expect(bedtimeScreenGoal([night(8, 1_200_000), night(1, null)], now).goal?.currentUsage).toBe(0)
    expect(bedtimeScreenGoal([night(8, 1_200_000), night(1, null, false)], now).goal?.currentUsage).toBeNull()
    expect(bedtimeScreenGoal([night(1, 1_200_000)], now).goal).toBeNull()
  })
})
