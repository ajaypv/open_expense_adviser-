import type { BodyPin, RegionLook } from '../../body/bodyViewer'
import type { BodySignal } from '../../data/bodySignals'
import { REGIONS, type RegionId } from '../../data/nutrients'

export const referenceLooks = Object.fromEntries(REGIONS.map(r => [r.id, {
  color: 'var(--color-text-secondary)',
  glow: 0,
  pulse: false,
} satisfies RegionLook])) as Record<RegionId, RegionLook>

export function signalPaint(signals: BodySignal[]) {
  const looks = { ...referenceLooks }
  const pins: BodyPin[] = signals.filter(s => s.fresh).map(s => {
    looks[s.region] = { color: 'var(--color-accent-500)', glow: 0.2, pulse: false }
    return { region: s.region, title: s.label === 'Resting heart rate' ? 'Resting HR' : s.label, note: s.value, tone: 'info' }
  })
  return { looks, pins }
}
