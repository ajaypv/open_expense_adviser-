import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface Manifest {
  regions: { id: string; vertexCount: number; indexCount: number; indexType: 'u16' | 'u32'; pos: number; nrm: number; idx: number }[]
}

describe('The 3D body model files', () => {
  it('are in public/models, with their attribution, and the manifest fits inside the data file', () => {
    expect(existsSync('public/models/ATTRIBUTION.md')).toBe(true)
    const size = statSync('public/models/body.bin').size
    expect(size).toBeGreaterThan(1_000_000)
    const manifest = JSON.parse(readFileSync('public/models/body.json', 'utf8')) as Manifest
    expect(manifest.regions.length).toBe(14)
    for (const r of manifest.regions) {
      expect(r.pos + r.vertexCount * 3 * 2).toBeLessThanOrEqual(size)
      expect(r.nrm + r.vertexCount * 3).toBeLessThanOrEqual(size)
      expect(r.idx + r.indexCount * (r.indexType === 'u16' ? 2 : 4)).toBeLessThanOrEqual(size)
    }
  })

  it('are fetched when the body is first drawn, not stored with the app: the worker does not precache them', () => {
    const config = readFileSync('vite.config.ts', 'utf8')
    expect(config).toContain("globIgnores: ['models/**']")
    // The widget's template is still precached (src/widget/widget.test.ts relies on the json pattern).
    expect(config).toContain('json}')
  })

  it('are asked for under the app\'s base path', () => {
    const viewer = readFileSync('src/health/body/bodyViewer.ts', 'utf8')
    expect(viewer).toContain('import.meta.env.BASE_URL')
    expect(viewer).toContain('models/body.bin')
    expect(viewer).toContain('models/body.json')
  })
})
