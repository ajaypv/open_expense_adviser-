import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { fieldOf, fmt, scans, toneOfLabel } from '../../../data/bodyScan'
import type { ScanKey } from '../../../data/bodyScan'

/** What each number means, in a line: shown under the chart, as in the scale's own app. */
const ABOUT: Partial<Record<ScanKey, string>> = {
  weight: 'Your total body weight on the scale: fat, muscle, water, bone and everything else together.',
  bmi: 'Body mass index compares your weight with your height. It does not tell fat from muscle, so read it with body fat.',
  bodyFat: 'The share of your body weight that is fat tissue.',
  muscleMass: 'The total weight of muscle in your body, including the muscles you move and those of your organs.',
  bodyWater: 'The share of your body weight that is water. It moves with how much you drink, eat and sweat.',
  visceralFat: 'Fat stored deep in the belly around your organs. Too much of it raises health risks more than fat under the skin.',
  bmr: 'Basal metabolic rate: the calories your body burns at rest in a day, before any movement.',
  bodyScore: 'The scale’s overall score out of 100 for your body composition.',
}
const STEPS = ['Low', 'Standard', 'High', 'Too high']
const STEP_COLOR = ['#0f8f9d', '#22a06b', '#f59e0b', '#e5484d']

/** Where the scale's word for a number sits on the four steps, or null when it printed none. */
function stepOf(word?: string): number | null {
  if (!word) return null
  const w = word.toLowerCase()
  if (/(very high|too high|obese|severe|danger)/.test(w)) return 3
  if (/(high|over|alert|above)/.test(w)) return 2
  if (/(low|thin|under|below)/.test(w)) return 0
  return toneOfLabel(word) ? 1 : null
}

function Trend({ k }: { k: ScanKey }) {
  const pts = scans().filter((s) => s.values[k] !== undefined).slice(0, 12).reverse()
  if (pts.length < 2) return <p className="text-center text-caption-1-regular text-text-secondary">Add another scan to see how this changes.</p>
  const vals = pts.map((s) => s.values[k] as number)
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1
  const x = (i: number) => 12 + (i / (pts.length - 1)) * 296
  const y = (v: number) => 12 + (1 - (v - lo) / span) * 76
  const last = pts.length - 1
  return (
    <figure className="m-0">
      <svg viewBox="0 0 320 100" role="img" aria-label={`${fieldOf(k).label} over your last ${pts.length} scans, from ${fmt(k, vals[0])} to ${fmt(k, vals[last])}`} className="h-28 w-full">
        <polyline fill="none" stroke="var(--h-body)" strokeOpacity="0.35" strokeWidth="2" points={vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        {vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === last ? 5 : 3.5} fill="var(--bg)" stroke="var(--h-body)" strokeWidth="2" />)}
      </svg>
      <figcaption className="flex justify-between text-caption-2-regular text-text-secondary">
        <span>{new Date(pts[0].day + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>
        <span>{new Date(pts[last].day + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>
      </figcaption>
    </figure>
  )
}

/** The page of one body number: the latest value, where the scale's word puts it, how it moved over the scans, what it means, and a way to ask the coach. */
export function BodyMetricSheet({ k, onClose, onAsk }: { k: ScanKey | null; onClose: () => void; onAsk: (q: string) => void }) {
  const latest = scans().find((s) => k && s.values[k] !== undefined)
  const f = k ? fieldOf(k) : null
  const word = k ? latest?.labels?.[k] : undefined
  const step = stepOf(word)
  return (
    <Dialog open={!!k} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="top-auto bottom-0 max-h-[85dvh] translate-y-0 overflow-y-auto rounded-b-none rounded-t-3xl pb-28 sm:max-w-md">
        {k && f && latest && (
          <div className="flex flex-col gap-5 pt-2">
            <div className="text-center">
              <DialogTitle className="text-title-3-semibold text-text-primary">{f.label}</DialogTitle>
              <DialogDescription className="mt-1 text-text-secondary">
                Latest: <b className="tabular-nums text-text-primary">{fmt(k, latest.values[k] as number)}{f.unit ? ` ${f.unit}` : ''}</b>
                {word ? ` · ${word.charAt(0) + word.slice(1).toLowerCase()}` : ''}
              </DialogDescription>
            </div>
            {step !== null && (
              <div aria-label={`The scale puts this at ${STEPS[step].toLowerCase()}`} className="grid grid-cols-4 gap-1.5">
                {STEPS.map((s, i) => (
                  <div key={s} className="flex flex-col items-center gap-1">
                    <span className="relative block h-1 w-full rounded-full" style={{ background: STEP_COLOR[i] }}>
                      {i === step && <i className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-[var(--bg)]" style={{ borderColor: STEP_COLOR[i] }} />}
                    </span>
                    <small className="text-caption-2-regular text-text-secondary">{s}</small>
                  </div>
                ))}
              </div>
            )}
            <Trend k={k} />
            {ABOUT[k] && <p className="text-center text-caption-1-regular text-text-secondary">{ABOUT[k]}</p>}
            <Button type="button" onClick={() => { const q = `Tell me about my ${f.label.toLowerCase()} and what I should do about it.`; onClose(); onAsk(q) }}>Ask your coach about it</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
