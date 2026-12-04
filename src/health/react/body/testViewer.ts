/** A stand-in for the three.js viewer, for the tests: it has a host element and records what it was asked to do. */
import { vi } from 'vitest'
import type { BodyPin, BodyViewer, RegionLook, ViewRegion } from '../../body/bodyViewer'

export interface FakeViewer extends BodyViewer {
  calls: { looks: Partial<Record<ViewRegion, RegionLook>>[]; pins: BodyPin[][]; selects: (ViewRegion | null)[] }
  pick: (region: ViewRegion | null) => void
  /** Make `ready` settle: resolved, or rejected as when there is no WebGL. */
  settle: (ok: boolean) => void
}

export function makeFakeViewer(): FakeViewer {
  const host = document.createElement('div')
  host.className = 'body-view'
  host.dataset.testid = 'fake-viewer'
  let ok!: () => void
  let bad!: (e: Error) => void
  const ready = new Promise<void>((res, rej) => {
    ok = res
    bad = rej
  })
  ready.catch(() => {})
  let cb: (r: ViewRegion | null) => void = () => {}
  const calls: FakeViewer['calls'] = { looks: [], pins: [], selects: [] }
  return {
    host,
    ready,
    calls,
    setLooks: (l) => void calls.looks.push(l),
    setPins: (p) => void calls.pins.push(p),
    select: (r) => void calls.selects.push(r),
    onPick: (fn) => {
      cb = fn
    },
    onPin: vi.fn(),
    setAutoRotate: vi.fn(),
    playIntro: vi.fn(),
    pick: (r) => cb(r),
    settle: (good) => (good ? ok() : bad(new Error('no WebGL'))),
  }
}
