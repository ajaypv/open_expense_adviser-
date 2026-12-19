// @vitest-environment jsdom
import '../../test/dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { COOLDOWN_MS, DEFAULT_LIMIT, FRESH_MS, LIMIT_MAX, LIMIT_MIN, agoText, alertDue, alertPrefs, clampLimit, saveAlertPrefs } from './heartAlert'

const NOW = 1_700_000_000_000
const reading = (bpm: number, agoMs = 60_000) => ({ bpm, at: NOW - agoMs })

describe('alertDue', () => {
  it('alerts for a fresh reading at or above the limit', () => {
    expect(alertDue(reading(130), NOW, 120, 0)).toBe(true)
    expect(alertDue(reading(120), NOW, 120, 0)).toBe(true)
  })

  it('does not alert below the limit, without a reading, or from an old one', () => {
    expect(alertDue(reading(119), NOW, 120, 0)).toBe(false)
    expect(alertDue(null, NOW, 120, 0)).toBe(false)
    expect(alertDue(reading(150, FRESH_MS + 1), NOW, 120, 0)).toBe(false)
    expect(alertDue(reading(150, FRESH_MS), NOW, 120, 0)).toBe(true)
  })

  it('stays quiet for ten minutes after an alert, then speaks again', () => {
    expect(alertDue(reading(150), NOW, 120, NOW - COOLDOWN_MS + 1)).toBe(false)
    expect(alertDue(reading(150), NOW, 120, NOW - COOLDOWN_MS)).toBe(true)
  })
})

describe('alert settings', () => {
  beforeEach(() => localStorage.clear())

  it('are off at 120 until changed, and are kept', () => {
    expect(alertPrefs()).toEqual({ on: false, limit: DEFAULT_LIMIT })
    saveAlertPrefs({ on: true, limit: 135 })
    expect(alertPrefs()).toEqual({ on: true, limit: 135 })
  })

  it('keep the limit between 90 and 200', () => {
    expect(clampLimit(40)).toBe(LIMIT_MIN)
    expect(clampLimit(400)).toBe(LIMIT_MAX)
    saveAlertPrefs({ on: true, limit: 999 })
    expect(alertPrefs().limit).toBe(LIMIT_MAX)
  })

  it('fall back to the defaults when what is kept cannot be read', () => {
    localStorage.setItem('h2ai.heart.alert', '{nope')
    expect(alertPrefs()).toEqual({ on: false, limit: DEFAULT_LIMIT })
  })
})

describe('agoText', () => {
  it('says how old a reading is', () => {
    expect(agoText(NOW - 20_000, NOW)).toBe('just now')
    expect(agoText(NOW - 3 * 60_000, NOW)).toBe('3 min ago')
    expect(agoText(NOW - 2 * 3_600_000, NOW)).toBe('2 h ago')
  })
})
