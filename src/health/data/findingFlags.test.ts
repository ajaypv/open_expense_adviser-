import { describe, expect, it } from 'vitest'
import { findingStatus, parseRange } from './findingFlags'

describe('parseRange', () => {
  it('reads the usual ways a report prints a range', () => {
    expect(parseRange('13.0 - 17.0')).toEqual({ lo: 13, hi: 17 })
    expect(parseRange('4,000–11,000')).toEqual({ lo: 4000, hi: 11000 })
    expect(parseRange('0.5 to 1.2')).toEqual({ lo: 0.5, hi: 1.2 })
    expect(parseRange('< 200')).toEqual({ hi: 200 })
    expect(parseRange('Up to 5.5')).toEqual({ hi: 5.5 })
    expect(parseRange('>= 40')).toEqual({ lo: 40 })
  })
  it('gives nothing for what it cannot read', () => {
    expect(parseRange('Negative')).toBeNull()
    expect(parseRange('')).toBeNull()
  })
})

describe('findingStatus', () => {
  it('compares a number with the printed range', () => {
    expect(findingStatus({ value: '18.9', range: '13.0 - 17.0' })).toBe('high')
    expect(findingStatus({ value: '11.2', range: '13.0 - 17.0' })).toBe('low')
    expect(findingStatus({ value: '15', range: '13.0 - 17.0' })).toBe('in')
    expect(findingStatus({ value: '250', range: '< 200' })).toBe('high')
  })
  it('lets a flag the report printed win', () => {
    expect(findingStatus({ value: '15', range: '13 - 17', flag: 'high' })).toBe('high')
    expect(findingStatus({ value: '55.1', flag: 'marked' })).toBe('marked')
  })
  it('does not guess without a range or with a value that is not a plain number', () => {
    expect(findingStatus({ value: '18.9' })).toBeNull()
    expect(findingStatus({ value: '<0.5', range: '0 - 1' })).toBeNull()
    expect(findingStatus({ value: 'Positive', range: '0 - 1' })).toBeNull()
  })
})
