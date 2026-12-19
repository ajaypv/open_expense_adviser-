import type { CSSProperties } from 'react'
import { haptics } from '../../core/haptics'
import { HealthIcon } from '../../ui/HealthIcon'
import { STEP_MS } from './tourEngine'
import type { Tour } from './tourEngine'

/**
 * The right-hand side of the tour: a timeline of segments along the top (behind: full, now: filling over the length of the step, ahead:
 * empty; a tap on one goes there), then the headline of the step coming in a piece at a time (the kicker, the title, the figure, what it
 * means) and going out to the left as the next one arrives. Skip ends it. Over the body's stage, to the right of the body, which has slid
 * across to the left by now. The text is announced politely, once per step.
 */
export function TourPanel({ tour }: { tour: Tour }) {
  const step = tour.steps[tour.index]
  if (tour.phase !== 'tour' || !step) return null
  const tone = step.tone === 'watch' ? 'var(--pin-watch)' : 'var(--pin-good)'
  return (
    <div className="absolute inset-y-0 right-0 flex w-[52%] flex-col justify-center gap-3 pr-0.5">
      <ol aria-label="Tour progress" className="flex gap-1">
        {tour.steps.map((s, i) => (
          <li key={s.id} className="min-w-0 flex-1">
            <button
              type="button"
              aria-label={`${s.title}${i === tour.index ? ', now showing' : ''}`}
              aria-current={i === tour.index ? 'step' : undefined}
              onClick={() => {
                haptics.select()
                tour.jump(i)
              }}
              className="flex h-6 w-full items-center"
            >
              <span aria-hidden="true" className="block h-1 w-full overflow-hidden rounded-full bg-[var(--line)]">
                <span
                  key={`${i}-${i === tour.index ? tour.index : 'x'}`}
                  className="block h-full rounded-full bg-[var(--ink)]"
                  style={i < tour.index ? { width: '100%' } : i === tour.index ? { animation: `tour-fill ${STEP_MS}ms linear forwards` } : { width: 0 }}
                />
              </span>
            </button>
          </li>
        ))}
      </ol>

      {/* One step. A new `key` starts its pieces coming in again; `leaving` sends them out. */}
      <div key={step.id} aria-live="polite" className={`flex min-h-[8.5rem] flex-col gap-1 ${tour.leaving ? 'tour-out' : 'tour-in'}`}>
        <p className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-ink-2" style={{ '--i': 0 } as CSSProperties}>
          <span aria-hidden="true" style={{ color: tone }}>
            <HealthIcon name={step.icon} size={16} />
          </span>
          {step.kicker}
        </p>
        <h3 className="text-lg font-semibold leading-snug text-ink" style={{ '--i': 1 } as CSSProperties}>
          {step.title}
        </h3>
        {step.value && (
          <p className="text-2xl font-bold leading-tight tracking-tight" style={{ '--i': 2, color: tone } as CSSProperties}>
            {step.value}
          </p>
        )}
        <p className={`${step.summary ? 'text-[0.9375rem] leading-6 text-ink' : 'text-sm leading-snug text-ink-2'}`} style={{ '--i': step.summary ? 2 : 3 } as CSSProperties}>
          {step.note}
        </p>
      </div>

      <button
        type="button"
        onClick={tour.skip}
        className="flex min-h-9 items-center self-start text-sm font-medium text-ink-2 underline underline-offset-4 active:opacity-70"
      >
        Skip the tour
      </button>
    </div>
  )
}
