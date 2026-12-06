// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { addScan, change, cleanValues, fmt, latestScan, removeScan, resetScansForTest, restoreScan, scanBefore, scans, toneOfLabel } from './bodyScan'
import { parseScan } from './bodyScanRead'
import { weightEntries } from './weight'

beforeEach(() => resetScansForTest())

const mk = (day: string, over: Record<string, number> = {}) =>
  addScan({ day, values: { weight: 76.9, bmi: 29.3, bodyFat: 24.16, bodyWater: 54.76, bmr: 1629, metabolicAge: 28, bodyScore: 79, ...over }, labels: { bodyFat: 'OVER WEIGHT', bodyWater: 'EXCELLENT' }, source: 'typed' })

describe('body scans kept on the phone', () => {
  it('keeps scans newest first, and the latest and the one before are found', () => {
    mk('2026-11-01')
    const b = mk('2026-12-01', { weight: 75.4, bodyFat: 23.1 })
    expect(scans().map((s) => s.day)).toEqual(['2026-12-01', '2026-11-01'])
    expect(latestScan()?.id).toBe(b.id)
    expect(scanBefore(b)?.day).toBe('2026-11-01')
    expect(change(b, scanBefore(b), 'weight')).toBe(-1.5)
    expect(change(b, scanBefore(b), 'bodyFat')).toBe(-1.06)
    expect(change(b, scanBefore(b), 'bmr')).toBe(0)
  })

  it('logs the weight of a scan as that day’s weight', () => {
    mk('2026-12-02', { weight: 75.5 })
    expect(weightEntries().find((e) => e.day === '2026-12-02')?.kg).toBe(75.5)
  })

  it('drops numbers that cannot be true, and rounds to what a field shows', () => {
    expect(cleanValues({ weight: '76.904', bmi: 400, bodyFat: -2, bmr: '1,629.4', nope: 5 })).toEqual({ weight: 76.9, bmr: 1629 })
    expect(fmt('weight', 76.9)).toBe('76.90')
    expect(fmt('bmr', 1629)).toBe('1,629')
  })

  it('deletes a scan and puts it back', () => {
    const s = mk('2026-12-03')
    removeScan(s.id)
    expect(scans()).toHaveLength(0)
    restoreScan(s)
    expect(scans().map((x) => x.id)).toEqual([s.id])
    restoreScan(s)
    expect(scans()).toHaveLength(1)
  })

  it('sorts the word under a number into a tone', () => {
    expect(toneOfLabel('EXCELLENT')).toBe('good')
    expect(toneOfLabel('NORMAL')).toBe('good')
    expect(toneOfLabel('HIGH')).toBe('watch')
    expect(toneOfLabel('OVER WEIGHT')).toBe('watch')
    expect(toneOfLabel('ALERT')).toBe('watch')
    expect(toneOfLabel('OBESE')).toBe('bad')
    expect(toneOfLabel('LOW')).toBe('note')
    expect(toneOfLabel(undefined)).toBeNull()
  })
})

describe('reading a screenshot', () => {
  it('takes the numbers, the words under them and the profile from the answer', () => {
    const r = parseScan(
      'Here you go: ' + JSON.stringify({ values: { weight: 76.9, bmi: '29.30', bodyFat: 24.16, muscleRate: 72.05, bmr: 1629, metabolicAge: 28, bodyScore: 79 }, labels: { weight: 'obese', bodyFat: 'Over weight' }, obesityLevel: 'OWT', obesityGrade: 'Pre-obesity', about: { age: 24, height: '5.4', gender: 'male' }, date: '2026-12-05' }),
    )
    expect(r.values).toMatchObject({ weight: 76.9, bmi: 29.3, bodyFat: 24.16, bmr: 1629 })
    expect(r.labels).toEqual({ weight: 'OBESE', bodyFat: 'OVER WEIGHT' })
    expect(r.obesityGrade).toBe('Pre-obesity')
    expect(r.about).toEqual({ age: 24, height: '5.4', gender: 'male' })
    expect(r.day).toBe('2026-12-05')
  })

  it('says so when it finds no body measurements', () => {
    expect(() => parseScan('{"values":{"weight":70}}')).toThrow(/No body measurements/)
    expect(() => parseScan('nothing')).toThrow(/Could not read/)
  })

  it('ignores a date in the future', () => {
    const r = parseScan(JSON.stringify({ values: { weight: 70, bmi: 22, bodyFat: 20 }, date: '2999-01-01' }))
    expect(r.day).toBeUndefined()
  })
})

describe('a picture that is not a report', () => {
  it('is refused when the AI says it is not a body composition report, even if it filled in numbers', () => {
    expect(() => parseScan(JSON.stringify({ isReport: false, values: { weight: 70.3, bmi: 24.8, bodyFat: 28.7 } }))).toThrow(/does not look like a body composition report/)
  })
})
