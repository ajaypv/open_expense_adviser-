import { useState } from 'react'
import { haptics } from '../../../core/haptics'
import { DEMO } from '../../../core/util'
import { apiKey } from '../../../data/gemini'
import type { AppData } from '../../../data/health'
import type { RegionId } from '../../../data/nutrients'
import { cachedSummary } from '../../../data/summary'
import { HealthIcon } from '../../../ui/HealthIcon'
import { AiSummaryPage, Ring, STATUS_TONE } from '../../kit'

const Badge = () => (
  <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
    <HealthIcon name="sparkles" size={22} />
  </span>
)
const Go = () => (
  <span aria-hidden="true" className="shrink-0 text-ink-2">
    <HealthIcon name="chevron" size={20} />
  </span>
)

/**
 * One row at the top of Home: the AI read of the day (its score and headline) as a single tappable row, or an invitation to make one.
 * It opens the full summary page, which keeps the latest summary so this row shows it next time.
 */
export function DayBrief({ data, onArea }: { data: AppData; onArea: (id: RegionId) => void }) {
  const [open, setOpen] = useState(false)
  const s = cachedSummary()
  const row = 'mt-4 flex w-full items-center gap-3.5 rounded-3xl bg-surface p-4 text-left shadow-[0_0_0_1px_var(--ring)] active:bg-surface-2 [@media(hover:hover)]:hover:bg-surface-2'
  const press = () => {
    haptics.tap()
    setOpen(true)
  }

  let content
  if (!s) {
    const hasKey = !!apiKey.get() || DEMO
    content = (
      <button type="button" onClick={press} className={row}>
        <Badge />
        <span className="min-w-0 flex-1">
          <b className="block font-semibold text-ink">Read my day</b>
          <span className="block text-[0.9375rem] text-ink-2">{hasKey ? 'A plain summary of food, movement and sleep, with what to do next.' : 'Add a Gemini key to get a plain summary of your day.'}</span>
        </span>
        <Go />
      </button>
    )
  } else {
    const x = s.summary
    const score = typeof x.score === 'number' ? x.score : null
    const tone = score === null || score >= 80 ? STATUS_TONE.good : score >= 50 ? STATUS_TONE.warn : STATUS_TONE.bad
    const kicker = score === null ? 'Today’s read' : score >= 80 ? 'A good day' : score >= 50 ? 'A mixed day' : 'A day to look after'
    const counts = [x.todo.length ? `${x.todo.length} to do` : '', x.watch.length ? `${x.watch.length} to watch` : ''].filter(Boolean).join(' · ')
    content = (
      <button type="button" onClick={press} className={row}>
        {score !== null ? (
          <Ring pct={score / 100} size={56} stroke={6} tone={tone}>
            <b className="text-base font-bold tabular-nums text-ink">{score}</b>
          </Ring>
        ) : (
          <Badge />
        )}
        <span className="min-w-0 flex-1">
          <small className="block text-sm font-semibold text-ink-2">{kicker}</small>
          <h3 className="font-semibold leading-snug text-ink">{x.headline}</h3>
          {counts && <span className="block text-sm text-ink-2">{counts}</span>}
        </span>
        <Go />
      </button>
    )
  }

  return (
    <>
      {content}
      {open && <AiSummaryPage data={data} onClose={() => setOpen(false)} onArea={onArea} />}
    </>
  )
}
