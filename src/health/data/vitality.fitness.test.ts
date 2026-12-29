import { afterEach, expect, it, vi } from 'vitest'
import { fitnessObservations } from './vitality'

afterEach(() => vi.useRealTimers())

it('shows changes against the preceding comparable result, excluding future entries', () => {
  vi.useFakeTimers()
  vi.setSystemTime(10_000)
  const entries = [
    { id: 'later', kind: 'grip' as const, value: 32, at: 9_000 },
    { id: 'same-time', kind: 'grip' as const, value: 31, at: 9_000 },
    { id: 'earlier', kind: 'grip' as const, value: 30, at: 8_000 },
    { id: 'future', kind: 'grip' as const, value: 99, at: 11_000 },
    { id: 'balance', kind: 'balance' as const, value: 0, at: 7_000 },
  ]
  expect(fitnessObservations(entries)).toEqual([
    expect.objectContaining({ kind: 'balance', value: 0, previous: null }),
    expect.objectContaining({ kind: 'grip', value: 32, previous: { value: 30, at: 8_000, change: 2 } }),
  ])
})
