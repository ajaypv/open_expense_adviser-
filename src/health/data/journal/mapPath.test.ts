import { describe, expect, it } from 'vitest'
import { routeSvgPath } from './mapPath'

describe('routeSvgPath', () => {
  it('scales a route into the preview viewport without loading map tiles', () => {
    const path = routeSvgPath([
      { tMs: 1, lat: 10, lng: 20 },
      { tMs: 2, lat: 11, lng: 22 },
      { tMs: 3, lat: 10.5, lng: 21 },
    ])
    expect(path).toBe('M3.00 45.00 L97.00 3.00 L50.00 24.00')
  })

  it('handles a route that moves along one axis and empty input', () => {
    expect(routeSvgPath([{ tMs: 1, lat: 10, lng: 20 }, { tMs: 2, lat: 11, lng: 20 }]))
      .toBe('M3.00 45.00 L3.00 3.00')
    expect(routeSvgPath([{ tMs: 1, lat: 10, lng: 20 }])).toBe('')
  })
})
