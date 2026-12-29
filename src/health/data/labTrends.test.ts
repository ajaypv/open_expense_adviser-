import { describe, expect, it } from 'vitest'
import { labTrends, type Doc } from './records'

const report = (date: string, findings: NonNullable<Doc['findings']>): Doc => ({
  id: date, name: 'Report', mime: 'application/pdf', addedAt: 0, summary: '', kind: 'lab', date, findings,
})

describe('lab trends', () => {
  it('groups matching test aliases and units in date order', () => {
    const results = labTrends([
      report('2026-03-01', [{ name: 'HbA1c', value: '5.6', unit: '%' }]),
      report('2025-03-01', [{ name: 'Hemoglobin A1c', value: '5.4', unit: '%' }]),
    ])
    expect(results).toEqual([{ label: 'HbA1c', unit: '%', points: [{ date: '2025-03-01', value: 5.4 }, { date: '2026-03-01', value: 5.6 }] }])
  })

  it('never mixes units, fasting status, assay types, or uncertain values', () => {
    const results = labTrends([
      report('2025-01-01', [{ name: 'CRP', value: '<1', unit: 'mg/L' }, { name: 'fasting glucose', value: '90', unit: 'mg/dL' }]),
      report('2026-01-01', [{ name: 'CRP', value: '2', unit: 'mg/dL' }, { name: 'glucose', value: '95', unit: 'mg/dL' }, { name: 'hs-CRP', value: '2', unit: 'mg/L' }]),
      report('2026-02-30', [{ name: 'CRP', value: '3', unit: 'mg/dL' }]),
    ])
    expect(results).toEqual([])
  })
})
