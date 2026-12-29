import { describe, expect, it } from 'vitest'
import { findingsToText, parseFindings } from './records'

describe('findings as lines', () => {
  it('round-trips a lab result with a range and a flag', () => {
    const f = [{ name: 'Hemoglobin', value: '13.2', unit: 'g/dL', range: '13.0-17.0', flag: 'low' as const }, { name: 'TSH', value: '2.1', unit: 'mIU/L' }]
    expect(parseFindings(findingsToText(f))).toEqual(f)
  })
  it('skips lines that are not results', () => {
    expect(parseFindings('hello\n\nVitamin D: 18 ng/mL (30-100) low')).toEqual([{ name: 'Vitamin D', value: '18', unit: 'ng/mL', range: '30-100', flag: 'low' }])
  })
})
