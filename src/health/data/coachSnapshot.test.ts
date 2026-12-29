import { describe, expect, it } from 'vitest'
import { coachSnapshot } from './coachSnapshot'
import type { AppData } from './health'
import * as Food from './food'

const NOW = new Date(2026, 11, 29, 14, 0)
const empty = { byId: new Map(), workouts: [], sleep: [], insights: null, stress: null } as unknown as AppData
const tile = (id: string, s = coachSnapshot(empty, NOW)) => [...s.you, ...s.day].find((t) => t.id === id)!

describe('coachSnapshot', () => {
  it('shows what is missing in words, not as zeros', () => {
    for (const id of ['food', 'sleep', 'recovery', 'strain', 'steps', 'heart', 'stress']) expect(tile(id).value).toBe('–')
    expect(tile('food').note).toBe('Nothing logged')
    expect(tile('activities').value).toBe('0')
    expect(tile('activities').note).toBe('None today')
  })
  it('has every figure the page promises, each with a question for the coach', () => {
    const s = coachSnapshot(empty, NOW)
    expect([...s.you, ...s.day].map((t) => t.id)).toEqual(['age', 'height', 'sleep', 'recovery', 'strain', 'steps', 'water', 'todayFood', 'activities', 'heart', 'stress', 'food'])
    for (const t of [...s.you, ...s.day]) expect(t.ask.length).toBeGreaterThan(10)
  })
  it('reads the numbers from the day: steps against the goal, yesterday’s food, workouts and heart rate', () => {
    Food.skipPersist()
    for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
    const y = new Date(2026, 11, 28, 13).getTime()
    Food.addFood({ at: y, name: 'Dal rice', kcal: 560, protein: 20, carbs: 90, fat: 12, source: 'manual' })
    Food.addFood({ at: y + 3_600_000, name: 'Paneer wrap', kcal: 520, protein: 22, carbs: 52, fat: 24, source: 'manual' })
    Food.addFood({ at: NOW.getTime() - 3_600_000, name: 'Oats', kcal: 340, protein: 11, carbs: 62, fat: 6, source: 'manual' })
    Food.addFood({ at: NOW.getTime() + 3_600_000, name: 'Dinner', kcal: 620, protein: 30, carbs: 90, fat: 10, source: 'manual' })
    const data = {
      byId: new Map<string, unknown>([
        ['steps', { today: 4000 }],
        ['height', { latest: { value: 178.2 } }],
        ['heartRate', { hourly: [60, null, 70, 80] }],
      ]),
      workouts: [
        { startDate: new Date(2026, 11, 29, 7).toISOString(), endDate: new Date(2026, 11, 29, 7, 40).toISOString() },
        { startDate: new Date(2026, 11, 27, 7).toISOString(), endDate: new Date(2026, 11, 27, 8).toISOString() },
      ],
      sleep: [{ asleepMinutes: 433 }],
      insights: null,
      stress: { today: 42 },
    } as unknown as AppData
    const s = coachSnapshot(data, NOW)
    const t = (id: string) => [...s.you, ...s.day].find((x) => x.id === id)!
    expect(t('food')).toMatchObject({ value: '1,080', unit: 'kcal', note: expect.stringContaining('2 meals') })
    expect(t('todayFood')).toMatchObject({ value: '340', unit: 'kcal', note: '1 meal' })
    expect(t('steps').value).toBe('4,000')
    expect(t('height')).toMatchObject({ value: '178', unit: 'cm' })
    expect(t('activities')).toMatchObject({ value: '1', note: '40 min today' })
    expect(t('heart')).toMatchObject({ value: '70', unit: 'bpm' })
    expect(t('stress')).toMatchObject({ value: '42', note: 'Normal' })
    expect(t('sleep').value).toBe('7h 13m')
  })
})
