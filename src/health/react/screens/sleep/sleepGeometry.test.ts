import { describe, expect, it } from 'vitest'
import { arcPath, band, clockDeg, curve, elapsed, heartSeries, hourTicks, polar, tickStep } from './sleepGeometry'

const at = (h: number, m = 0) => new Date(2026, 0, 10, h, m).getTime()

describe('the clock face', () => {
  it('puts 12 at the top, 3 on the right, 6 at the bottom and 9 on the left', () => {
    expect(clockDeg(at(0))).toBe(0)
    expect(clockDeg(at(3))).toBe(90)
    expect(clockDeg(at(18))).toBe(180)
    expect(clockDeg(at(21))).toBe(270)
    expect(clockDeg(at(4, 30))).toBe(135)
  })

  it('finds a point at a radius and an angle', () => {
    expect(polar(100, 0)).toEqual({ x: 130, y: 30 })
    expect(polar(100, 90)).toEqual({ x: 230, y: 130 })
  })

  it('draws an arc from the time in bed, clockwise, as long as the night', () => {
    const d = arcPath(100, at(4, 25), 151 * 60_000)
    expect(d.startsWith('M')).toBe(true)
    expect(d).toContain('A100 100 0 0 1')
    // longer than half the face: the long way round
    expect(arcPath(100, at(0), 8 * 3_600_000)).toContain('A100 100 0 1 1')
  })
})

describe('heart rate in the night', () => {
  const start = at(23)
  const end = at(23) + 8 * 3_600_000
  const samples = Array.from({ length: 480 }, (_, i) => ({ t: start + i * 60_000, v: 50 + (i % 10) }))

  it('boils the readings into a line and a band, with the average of all of them', () => {
    const s = heartSeries(samples, start, end)!
    expect(s.points.length).toBeGreaterThan(30)
    expect(s.avg).toBeCloseTo(54.5, 1)
    expect(s.hi).toBeGreaterThanOrEqual(s.lo)
    for (const p of s.points) {
      expect(p.min).toBeLessThanOrEqual(p.avg)
      expect(p.max).toBeGreaterThanOrEqual(p.avg)
    }
  })

  it('says nothing when there are too few readings, and ignores ones outside the night', () => {
    expect(heartSeries(samples.slice(0, 2), start, end)).toBeNull()
    expect(heartSeries(samples, end + 1, end + 60_000)).toBeNull()
  })

  it('writes smooth paths', () => {
    const pts = [{ x: 0, y: 10 }, { x: 10, y: 20 }, { x: 20, y: 5 }]
    expect(curve(pts).startsWith('M0 10C')).toBe(true)
    expect(band(pts, pts.map((p) => ({ ...p, y: p.y + 4 }))).endsWith('Z')).toBe(true)
    expect(band([pts[0]], [pts[0]])).toBe('')
  })
})

describe('labels', () => {
  it('writes the time into the night', () => {
    expect(elapsed(30)).toBe('30m')
    expect(elapsed(60)).toBe('1h')
    expect(elapsed(90)).toBe('1h 30m')
  })

  it('spaces the labels by how long the night was', () => {
    expect(tickStep(150)).toBe(30)
    expect(tickStep(480)).toBe(60)
    expect(tickStep(700)).toBe(120)
  })

  it('finds the whole hours inside the night, on a 12-hour clock', () => {
    const ticks = hourTicks(at(4, 25), at(6, 56))
    expect(ticks.map((t) => t.hour)).toEqual([5, 6])
    expect(ticks[0].at).toBeGreaterThan(0)
    expect(ticks[1].at).toBeLessThan(1)
    expect(hourTicks(at(23, 30), at(25, 5)).map((t) => t.hour)).toEqual([12, 1])
  })
})
