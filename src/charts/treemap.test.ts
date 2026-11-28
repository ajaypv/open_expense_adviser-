import { describe, expect, it } from 'vitest'
import { layoutTreemap } from './treemap'

const areaOf = (r: { w: number; h: number }) => r.w * r.h

describe('layoutTreemap', () => {
  it('gives each tile an area in proportion to its value, and the tiles together fill the whole', () => {
    const values = [50, 25, 15, 6, 4]
    const rects = layoutTreemap(values, 0.86)
    rects.forEach((r, i) => expect(areaOf(r)).toBeCloseTo(values[i] / 100, 6))
    expect(rects.reduce((a, r) => a + areaOf(r), 0)).toBeCloseTo(1, 6)
  })

  it('keeps every tile inside the area and clear of every other', () => {
    const rects = layoutTreemap([40, 30, 12, 8, 5, 3, 2], 0.86)
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(-1e-9)
      expect(r.y).toBeGreaterThanOrEqual(-1e-9)
      expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9)
      expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9)
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        expect(overlapX <= 1e-9 || overlapY <= 1e-9).toBe(true)
      }
  })

  it('returns the tiles in the order the values were given', () => {
    const rects = layoutTreemap([10, 60, 30], 1)
    expect(areaOf(rects[1])).toBeGreaterThan(areaOf(rects[2]))
    expect(areaOf(rects[2])).toBeGreaterThan(areaOf(rects[0]))
  })

  it('fills the whole area with one value, and gives nothing to a value of zero', () => {
    const [only] = layoutTreemap([7], 0.86)
    expect(only).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    const rects = layoutTreemap([5, 0, 5], 1)
    expect(areaOf(rects[1])).toBe(0)
    expect(areaOf(rects[0]) + areaOf(rects[2])).toBeCloseTo(1, 6)
  })

  it('keeps tiles from getting long and thin when the values are even', () => {
    const rects = layoutTreemap([1, 1, 1, 1, 1, 1], 0.86)
    for (const r of rects) expect(Math.max(r.w * 0.86, r.h) / Math.min(r.w * 0.86, r.h)).toBeLessThan(2.5)
  })

  it('gives no tiles when there is nothing to lay out', () => {
    expect(layoutTreemap([], 1)).toEqual([])
    expect(layoutTreemap([0, 0], 1).every((r) => areaOf(r) === 0)).toBe(true)
  })
})
