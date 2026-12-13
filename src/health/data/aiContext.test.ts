// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { ctxOn, scopeExport, setCtx } from './aiContext'
import type { ExportData } from './types'

const source: ExportData = {
  source: 'Android Health Connect',
  generatedAt: '2026-01-10T12:00:00.000Z',
  rangeDays: 7,
  metrics: [],
  sleep: [],
  workouts: [],
  journal: {
    note: 'Aggregate totals only.',
    rangeDays: 7,
    entries: 2,
    durationMinutes: 45,
    steps: 1000,
    distanceM: 1500,
  },
}

beforeEach(() => {
  localStorage.clear()
})

describe('Journal AI context', () => {
  it('is off by default and includes aggregate totals only after explicit opt-in', () => {
    expect(ctxOn('journal')).toBe(false)
    expect(scopeExport(source).journal).toBeUndefined()

    setCtx('journal', true)
    expect(ctxOn('journal')).toBe(true)
    expect(scopeExport(source).journal).toEqual(source.journal)

    setCtx('journal', false)
    expect(scopeExport(source).journal).toBeUndefined()
  })
})
