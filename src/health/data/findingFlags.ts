import type { Finding } from './records'

/**
 * High or low for a result, worked out by code, never by the AI: the value is compared with the reference range printed on the report itself.
 * A flag the report printed always wins (labs set their own ranges by age and sex). Without a printed range there is no answer, and "in" only
 * means inside what the report printed, not that anything is fine.
 */
export type FindingStatus = 'low' | 'high' | 'in' | 'marked'

const num = (s: string) => {
  const x = parseFloat(s.replace(/,/g, ''))
  return Number.isFinite(x) ? x : null
}

/** "13.0 - 17.0", "13–17", "13 to 17", "< 200", "<= 5.5", "up to 5", "> 40", "≥ 40", "above 40". */
export function parseRange(range: string): { lo?: number; hi?: number } | null {
  const r = range.trim().replace(/[–—−]/g, '-').replace(/\s+/g, ' ')
  const both = /(-?\d[\d,]*\.?\d*)\s*(?:-|to)\s*(-?\d[\d,]*\.?\d*)/i.exec(r)
  if (both) {
    const lo = num(both[1])
    const hi = num(both[2])
    return lo !== null && hi !== null && lo <= hi ? { lo, hi } : null
  }
  const upper = /^(?:<|<=|≤|up to|below|under|less than|not more than|max\.?)\s*(-?\d[\d,]*\.?\d*)/i.exec(r)
  if (upper) { const hi = num(upper[1]); return hi === null ? null : { hi } }
  const lower = /^(?:>|>=|≥|above|over|more than|greater than|not less than|min\.?)\s*(-?\d[\d,]*\.?\d*)/i.exec(r)
  if (lower) { const lo = num(lower[1]); return lo === null ? null : { lo } }
  return null
}

export function findingStatus(f: Pick<Finding, 'value' | 'range' | 'flag'>): FindingStatus | null {
  if (f.flag === 'low' || f.flag === 'high') return f.flag
  // a bare number only: "<0.5" or "Positive" is not compared
  const v = /^\s*-?\d[\d,]*\.?\d*\s*\*?\s*$/.test(f.value) ? num(f.value) : null
  const r = f.range ? parseRange(f.range) : null
  if (v !== null && r) {
    if (r.lo !== undefined && v < r.lo) return 'low'
    if (r.hi !== undefined && v > r.hi) return 'high'
    return 'in'
  }
  return f.flag === 'marked' ? 'marked' : null
}

/** For a person to read: "above the printed range", "marked on the report", or nothing. */
export function statusWords(s: FindingStatus | null): string {
  return s === 'high' ? 'above the range' : s === 'low' ? 'below the range' : s === 'marked' ? 'marked on the report' : ''
}
