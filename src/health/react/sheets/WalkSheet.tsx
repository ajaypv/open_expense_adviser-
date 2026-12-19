/**
 * Live walk: a figure that walks while steps come in, with the steps counted, the pace, speed, distance and calories, and the day's steps
 * against the goal. The steps come from the phone's step counter, or from a watch or band through Health Connect (every 15 seconds). The
 * walk begins when this opens and ends when it closes. Opened with `openSheet('walk')`.
 */
import { useEffect, useState } from 'react'
import { haptics } from '../../core/haptics'
import { distanceM, kcalOf, liveWalk, keepScreenOn, speedKmh, walkSource } from '../../data/liveWalk'
import type { LiveSource } from '../../data/liveWalk'
import { stepGoal } from '../../data/walking'
import { Walker } from '../kit/Walker'
import { HButton, HCard, HMeter, HSegmented, HSheet } from '../ui'
import { useLiveWalk } from '../useLiveWalk'
import type { SheetViewProps } from './index'

const n0 = (n: number) => Math.round(n).toLocaleString('en-US')

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <span className="block text-sm text-ink-2">{label}</span>
      <b className="block text-lg font-bold tabular-nums text-ink">{value}</b>
    </div>
  )
}

const HINTS: Record<LiveSource, string> = {
  phone: 'Counts with your phone’s step sensor, so keep the phone with you in a pocket or your hand. It counts while the app is open.',
  health: 'A watch or band sends its steps to Health Connect when it syncs, so this shows what has arrived, every 15 seconds. For steps as they happen, use the phone.',
}

export default function WalkSheet({ onClose }: SheetViewProps) {
  const s = useLiveWalk()
  const [source, setSource] = useState<LiveSource>(() => walkSource.get())
  const goal = stepGoal()

  // The walk begins when this opens (and again if the source is changed) and ends when it closes.
  useEffect(() => {
    void liveWalk.start(source)
    return () => void liveWalk.stop()
  }, [source])

  // The screen stays on while the walk is on, so the counting is not cut off by the screen going dark.
  const live = s.phase === 'live'
  useEffect(() => {
    if (!live) return
    let release = () => {}
    let gone = false
    void keepScreenOn().then((r) => {
      if (gone) r()
      else release = r
    })
    return () => {
      gone = true
      release()
    }
  }, [live])

  const problem = s.phase === 'blocked' || s.phase === 'unavailable' || s.phase === 'error'
  const distance = distanceM(s.steps)
  const pick = (v: LiveSource) => {
    haptics.select()
    walkSource.set(v)
    setSource(v)
  }

  return (
    <HSheet open onClose={onClose} title="Live walk">
      <div className="flex flex-col gap-4">
        <HCard>
          <div className="flex items-center gap-2 text-sm text-ink-2" role="status">
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${live ? (s.walking ? 'animate-pulse bg-emerald-500' : 'bg-emerald-500/60') : 'bg-ink-2/40'}`} />
            <span>{s.note || 'Starting…'}</span>
          </div>
          <Walker walking={live && s.walking} cadence={s.cadence} className="mx-auto mt-2 max-w-72" />
          <div className="mt-1 text-center">
            <b className="block type-greeting tabular-nums text-ink" aria-label={`${n0(s.steps)} steps this walk`}>
              {n0(s.steps)}
            </b>
            <span className="text-[0.9375rem] text-ink-2">steps this walk</span>
          </div>
          <div className="mt-4">
            <HMeter label="Steps today against your goal" fraction={Math.min(1, s.today / goal)} tone="var(--h-activity)" />
            <p className="mt-1.5 text-sm tabular-nums text-ink-2">{`${n0(s.today)} steps today · goal ${n0(goal)}`}</p>
          </div>
        </HCard>

        {problem && (
          <div role="alert" className="rounded-2xl bg-surface-2 p-4 text-ink">
            <p className="text-base">{s.note}</p>
            {source === 'phone' && (
              <div className="mt-3">
                <HButton tone="soft" onClick={() => pick('health')}>
                  Use my watch or band instead
                </HButton>
              </div>
            )}
          </div>
        )}

        <section aria-label="This walk" className="grid grid-cols-2 gap-2.5">
          <Tile label="Pace" value={s.walking && s.cadence > 0 ? `${s.cadence} steps/min` : s.walking ? 'Starting…' : 'Standing still'} />
          <Tile label="Speed" value={s.walking && s.cadence > 0 ? `${speedKmh(s.cadence).toFixed(1)} km/h` : '0 km/h'} />
          <Tile label="Distance (about)" value={distance >= 1000 ? `${(distance / 1000).toFixed(2)} km` : `${n0(distance)} m`} />
          <Tile label="Calories (about)" value={`${n0(kcalOf(s.steps))} kcal`} />
        </section>

        <div className="grid gap-2">
          <HSegmented<LiveSource>
            label="Where the steps come from"
            options={[
              ['phone', 'This phone'],
              ['health', 'Watch or band'],
            ]}
            value={source}
            onChange={pick}
          />
          <p className="text-sm leading-relaxed text-ink-2">{HINTS[source]}</p>
        </div>

        {live || s.phase === 'starting' ? (
          <HButton tone="soft" onClick={() => void liveWalk.stop()}>
            Stop
          </HButton>
        ) : (
          <HButton onClick={() => void liveWalk.start(source)}>{s.steps > 0 ? 'Start a new walk' : 'Start walking'}</HButton>
        )}
        <p className="text-sm text-ink-2">Distance and calories are estimates from your step count (about 0.75 m and 0.05 kcal a step). Nothing here leaves your phone.</p>
      </div>
    </HSheet>
  )
}
