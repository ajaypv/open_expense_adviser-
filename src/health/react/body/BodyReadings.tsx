import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { DEMO, dayKey, startOfDay } from '../../core/util'
import { bodyReadings } from '../../data/bodyReadings'
import * as Food from '../../data/food'
import type { Layer } from '../../data/layers'
import { REGION, type RegionId } from '../../data/nutrients'
import { activeNotes } from '../../data/records'
import { waterOn } from '../../data/water'
import { weightEntries } from '../../data/weight'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'

const states = { available: 'Reported', missing: 'No reading', denied: 'Access not allowed', error: 'Read failed' }
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function BodyReadings({ compact = false, layer = 'overview', selected = null }: { compact?: boolean; layer?: Layer; selected?: RegionId | null }) {
  const { data, refresh, connect } = useHealth()
  const { openSheet } = useHealthUi()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = new Date()
  const readings = bodyReadings(data, now.getTime())
  const filtered = readings.filter(r => (!selected || r.region === selected) && (
    layer === 'overview' || r.category === layer
  ))
  const shown = compact && !all ? filtered.slice(0, 6) : filtered
  const available = filtered.filter(r => r.status === 'available').length
  const meals = Food.inRange(startOfDay(now).getTime(), now.getTime())
  const water = waterOn(now)
  const weight = weightEntries().filter(w => w.day <= dayKey(now) && Number.isFinite(w.kg)).at(-1)
  const notes = activeNotes().filter(n => !selected || n.region === selected)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try { await action() }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not refresh Health Connect. Please try again.') }
    finally { setBusy(false) }
  }

  return (
    <div className="ai-scope flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-headline-medium text-text-primary">{selected ? `Readings linked to ${REGION[selected].label.toLowerCase()}` : 'Your readings'}</h3>
          {layer !== 'notes' && <p className="text-body-2-regular text-text-secondary">{available} reported measures. No organ health scores.</p>}
          {data && <p className="text-caption-1-regular text-text-tertiary">Last read {dateFormat.format(data.now)}</p>}
        </div>
        <Button variant="secondary" disabled={busy} className="min-h-11 text-body-medium" onClick={() => void run(() => data ? refresh() : connect())}>
          {busy ? 'Reading...' : data ? 'Refresh readings' : 'Connect Health Connect'}
        </Button>
      </div>
      {DEMO && <p role="status" className="rounded-xl bg-background-secondary-default p-3 text-body-medium text-text-secondary">Demo data - illustrative readings, not your measurements.</p>}
      {error && <p role="alert" className="text-body-regular text-text-error-primary">{error}</p>}
      {selected && <p className="text-body-2-regular text-text-secondary">This is a navigation link, not a measurement of {REGION[selected].label.toLowerCase()} health.</p>}
      {layer !== 'notes' && (
        <>
          {shown.length ? (
            <div className={compact ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
              {shown.map(r => (
                <article key={r.id} aria-label={r.label} className="min-w-0 rounded-3xl border border-border-button-default bg-background-primary-default p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-body-medium text-text-secondary">{r.label}</h4>
                    <span className="rounded-full bg-background-secondary-default px-2 py-1 text-caption-1-semibold text-text-secondary">{r.older ? 'Older reading' : states[r.status]}</span>
                  </div>
                  <p className="mt-2 break-words text-title-2-medium text-text-primary">{r.value ?? 'Not available'}</p>
                  <p className="mt-2 text-caption-1-regular text-text-tertiary">{r.period}{r.at ? ` - ${dateFormat.format(new Date(r.at))}` : ''}</p>
                  {r.value !== null && <p className="mt-1 break-words text-caption-1-regular text-text-tertiary"><bdi>{r.source}</bdi></p>}
                  {(!compact || r.status !== 'available') && <p className="mt-3 text-body-2-regular text-text-secondary">{r.explanation}</p>}
                  {!compact && r.id === 'weight' && <Button variant="secondary" className="mt-3 min-h-11 text-body-medium" onClick={() => openSheet('weight')}>Weight history</Button>}
                </article>
              ))}
            </div>
          ) : <p className="text-body-regular text-text-secondary">No direct measurements for this selection. The app cannot infer organ function from meals, steps or sleep.</p>}
          {compact && filtered.length > 6 && <Button variant="secondary" className="min-h-11 self-start text-body-medium" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer readings' : `Show all ${filtered.length} measures`}</Button>}
        </>
      )}
      {!selected && (layer === 'overview' || layer === 'nutrition') && (
        <section aria-label="Your logs" className="rounded-3xl border border-border-button-default bg-background-secondary-default p-4">
          <h3 className="text-headline-medium text-text-primary">Your logs, kept separate</h3>
          <p className="mt-2 text-body-regular text-text-secondary">{meals.length ? `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} logged today` : 'No meals logged today'} / {water > 0 ? `${(water / 1000).toLocaleString()} L water logged today` : 'No water logged today'}</p>
          {weight && <p className="mt-2 text-body-regular text-text-secondary">Weight log: {weight.kg} kg on {weight.day}</p>}
          <p className="mt-2 text-body-2-regular text-text-tertiary">Self-reported logs can be incomplete. Food estimates do not diagnose nutrient deficiencies; water logs do not measure hydration. Logs are not added to Health Connect totals.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" className="min-h-11 text-body-medium" onClick={() => openSheet('food')}>Log a meal</Button>
            <Button variant="secondary" className="min-h-11 text-body-medium" onClick={() => openSheet('water')}>Log water</Button>
            <Button variant="secondary" className="min-h-11 text-body-medium" onClick={() => openSheet('weight')}>Log weight</Button>
          </div>
        </section>
      )}
      {(!compact || layer === 'notes') && (
        <section aria-label="Your health notes" className="rounded-3xl border border-border-button-default p-4">
          <h3 className="text-headline-medium text-text-primary">Your health notes</h3>
          {notes.length ? <ul className="mt-2 flex flex-col gap-2">{notes.map(n => <li key={n.id} className="text-body-regular text-text-secondary"><bdi>{n.title}</bdi>{n.notes ? ` - ${n.notes}` : ''}</li>)}</ul> : <p className="mt-2 text-body-regular text-text-secondary">No notes for this selection. This does not mean a condition is absent.</p>}
          <Button variant="secondary" className="mt-3 min-h-11 text-body-medium" onClick={() => openSheet('records', { editor: 'note' })}>Add an injury or condition</Button>
        </section>
      )}
      <p className="text-caption-1-regular text-text-tertiary">General wellness information, not medical advice. Seek medical care for symptoms rather than relying on wearable readings.</p>
    </div>
  )
}
