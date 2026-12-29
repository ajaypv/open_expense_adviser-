import type { RemixiconComponentType } from '@remixicon/react'
import {
  RiBodyScanLine, RiBatteryChargeLine, RiDropLine, RiFireLine, RiFootprintLine, RiHeartPulseLine, RiMoonLine, RiPulseLine, RiRestaurantLine, RiRulerLine, RiRunLine, RiUserLine,
} from '@remixicon/react'
import { useEffect, useState } from 'react'
import { collectOvernight, type StoredFeed } from '../../../data/overnight'
import { BodyMetricSheet } from './BodyMetricSheet'
import type { ScanKey } from '../../../data/bodyScan'
import { haptics } from '../../../core/haptics'
import { postCoachRequest } from '../../../data/coachRequest'
import { useHealthUi } from '../../HealthUi'
import { coachSnapshot, type SnapshotTile } from '../../../data/coachSnapshot'
import type { AppData } from '../../../data/health'

/** The colour and picture of each figure, from the Health palette, so a tile reads as sleep, heart or food before its words are read. */
const BODY_LOOK = { Icon: RiBodyScanLine, tone: 'var(--h-body)' }
const LOOK: Record<string, { Icon: RemixiconComponentType; tone: string }> = {
  age: { Icon: RiUserLine, tone: 'var(--h-body)' },
  height: { Icon: RiRulerLine, tone: 'var(--h-body)' },
  food: { Icon: RiRestaurantLine, tone: 'var(--h-nutrition)' },
  sleep: { Icon: RiMoonLine, tone: 'var(--h-sleep)' },
  recovery: { Icon: RiBatteryChargeLine, tone: 'var(--h-activity)' },
  strain: { Icon: RiFireLine, tone: 'var(--h-heart)' },
  steps: { Icon: RiFootprintLine, tone: 'var(--h-activity)' },
  water: { Icon: RiDropLine, tone: 'var(--h-water)' },
  activities: { Icon: RiRunLine, tone: 'var(--h-activity)' },
  heart: { Icon: RiHeartPulseLine, tone: 'var(--h-heart)' },
  stress: { Icon: RiPulseLine, tone: 'var(--h-stress)' },
}

function Tile({ tile, onAsk, wide = false }: { tile: SnapshotTile; onAsk: (question: string) => void; wide?: boolean }) {
  const { Icon, tone } = LOOK[tile.id] ?? BODY_LOOK
  const empty = tile.value === '–'
  return (
    <button
      type="button"
      onClick={() => {
        haptics.select()
        onAsk(tile.ask)
      }}
      aria-label={`${tile.label}: ${empty ? tile.note : `${tile.value}${tile.unit ? ` ${tile.unit}` : ''}, ${tile.note}`}. Ask your coach about it.`}
      className={`${wide ? 'col-span-2 ' : ''}flex min-h-[7.25rem] flex-col justify-between gap-3 rounded-3xl border border-border-button-default p-3.5 text-start outline-none transition-transform focus-visible:ring-2 focus-visible:ring-border-focus-ring active:scale-[0.98]`}
    >
      <span className="flex items-center gap-2 text-caption-1-medium text-text-secondary">
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full" style={{ color: tone, background: `color-mix(in oklab, ${tone} 14%, transparent)` }}>
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 truncate">{tile.label}</span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="flex items-baseline gap-1">
          <b className={`tabular-nums ${empty ? 'text-title-2-semibold text-text-secondary' : 'text-title-2-semibold text-text-primary'}`}>{tile.value}</b>
          {tile.unit && <span className="text-caption-1-regular text-text-secondary">{tile.unit}</span>}
        </span>
        {typeof tile.fraction === 'number' && (
          <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-separator-border">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(3, Math.min(100, tile.fraction * 100))}%`, background: tone }} />
          </span>
        )}
        <span className="text-caption-2-regular text-text-secondary">{tile.note}</span>
      </span>
    </button>
  )
}

/**
 * What the coach knows, in plain view: who you are (age and height), then the day in tiles you can scroll through: yesterday's food, sleep,
 * recovery, strain, steps so far, water, activities, average heart rate and stress. Touching a tile puts a question about it to the coach.
 */
export function CoachDashboard({ data, onAsk }: { data: AppData | null; onAsk: (question: string) => void }) {
  const { you, day, body, bodyDay } = coachSnapshot(data)
  const { openSheet } = useHealthUi()
  const [metric, setMetric] = useState<ScanKey | null>(null)
  const [morning, setMorning] = useState<StoredFeed | null>(null)
  useEffect(() => { void collectOvernight().then(setMorning) }, [])
  return (
    <>
      {morning && (
        <section aria-label="Your morning note" className="flex flex-col gap-3 rounded-3xl border border-border-button-default p-4">
          <h2 className="text-body-semibold text-text-primary">{morning.feed.headline}</h2>
          {morning.feed.summary && <p className="text-body-2-regular text-text-secondary">{morning.feed.summary}</p>}
          <ul className="flex flex-col gap-2.5">
            {morning.feed.items.map((i) => (
              <li key={i.title} className="flex gap-2.5 text-body-2-regular text-text-secondary">
                <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: i.tone === 'good' ? '#22a06b' : i.tone === 'watch' ? '#f59e0b' : '#8b95a1' }} />
                <span><b className="text-text-primary">{i.title}.</b> {i.text}</span>
              </li>
            ))}
          </ul>
          {morning.feed.plan.length > 0 && (
            <div className="flex flex-col gap-1.5 rounded-2xl bg-surface-2 p-3">
              <p className="text-caption-1-medium text-text-primary">For today</p>
              <ul className="flex list-disc flex-col gap-1 ps-5 text-body-2-regular text-text-secondary">
                {morning.feed.plan.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          )}
          {morning.feed.tip && <p className="text-body-2-medium text-text-primary">Try: {morning.feed.tip}</p>}
          <p className="text-caption-2-regular text-text-secondary">Written overnight on this phone (beta) · {new Date(morning.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} · not medical advice</p>
        </section>
      )}
      <section aria-label="You" className="flex flex-col gap-3">
        <h2 className="text-body-semibold text-text-primary">You</h2>
        <div className="grid grid-cols-2 gap-3">
          {you.map((tile) => <Tile key={tile.id} tile={tile} onAsk={onAsk} />)}
        </div>
      </section>
      <section aria-label="Body composition" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-body-semibold text-text-primary">Body composition</h2>
          {body.length > 0 && (
            <button type="button" onClick={() => { haptics.select(); openSheet('scan') }} className="text-caption-1-medium text-text-secondary underline-offset-2 hover:underline">
              {bodyDay ? `Scan of ${new Date(bodyDay + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' })} · all numbers` : 'All numbers'}
            </button>
          )}
        </div>
        {body.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {body.map((tile) => <Tile key={tile.id} tile={tile} onAsk={() => setMetric(tile.id.slice(5) as ScanKey)} />)}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => { haptics.select(); postCoachRequest({ start: 'scan' }) }}
          className="flex min-h-14 items-center justify-between gap-3 rounded-3xl border border-dashed border-border-button-default p-3.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring active:scale-[0.99]"
        >
          <span className="text-caption-1-medium text-text-primary">{body.length ? 'Share a new report from your scale' : 'Share a photo of your scale’s body report'}</span>
          <span className="text-caption-2-regular text-text-secondary">Coach reads it</span>
        </button>
      </section>
      <section aria-label="Your day" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-body-semibold text-text-primary">Your day</h2>
          <span className="text-caption-2-regular text-text-secondary">Touch one to ask about it</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {day.map((tile, i) => <Tile key={tile.id} tile={tile} onAsk={onAsk} wide={day.length % 2 === 1 && i === day.length - 1} />)}
        </div>
      </section>
      <BodyMetricSheet k={metric} onClose={() => setMetric(null)} onAsk={onAsk} />
    </>
  )
}
