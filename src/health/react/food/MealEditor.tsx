import { useState } from 'react'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { r0 } from '../../core/util'
import * as Food from '../../data/food'
import type { FoodEstimate } from '../../data/gemini'
import { HealthIcon } from '../../ui/HealthIcon'
import { HButton } from '../ui'

const STEPS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3]
const START = 4
const fmtQty = (q: number) => (q === 0 ? '0' : q === 0.25 ? '¼' : q === 0.5 ? '½' : q === 0.75 ? '¾' : q === 1.25 ? '1¼' : q === 1.5 ? '1½' : String(q))

interface Row {
  name: string
  portion: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  /** Index into STEPS: how many of it were eaten. */
  at: number
}

const rowsOf = (est: FoodEstimate): Row[] =>
  (est.items.length ? est.items : [{ name: est.name, portion: '', calories: est.calories, protein: est.protein, carbs: est.carbs, fat: est.fat }]).map((i) => ({
    name: i.name, portion: i.portion, kcal: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, at: START,
  }))

const stepButton = 'flex size-11 items-center justify-center rounded-full bg-surface text-lg font-semibold text-ink shadow-[0_0_0_1px_var(--ring)] disabled:opacity-40'

/**
 * The result of a meal photo (or search): one row per ingredient with an amount that can be changed. The totals follow as the amounts
 * move, and nothing is saved until Save meal is tapped. Used in the chat and in the meal sheet.
 */
export function MealEditor({ estimate, onSaved, onSkip }: { estimate: FoodEstimate; onSaved?: () => void; onSkip?: () => void }) {
  const [rows, setRows] = useState(() => rowsOf(estimate))
  const [saved, setSaved] = useState(false)

  const total = rows.reduce(
    (t, r) => {
      const q = STEPS[r.at]
      return { kcal: t.kcal + r.kcal * q, protein: t.protein + r.protein * q, carbs: t.carbs + r.carbs * q, fat: t.fat + r.fat * q }
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )

  const move = (i: number, by: number) => {
    haptics.select()
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, at: Math.min(STEPS.length - 1, Math.max(0, r.at + by)) } : r)))
  }

  function save() {
    if (total.kcal <= 0) return
    Food.addFood({
      at: Date.now(),
      name: estimate.name,
      kcal: Math.round(total.kcal),
      protein: Math.round(total.protein * 10) / 10,
      carbs: Math.round(total.carbs * 10) / 10,
      fat: Math.round(total.fat * 10) / 10,
      source: 'photo',
      confidence: estimate.confidence,
    })
    haptics.tap()
    setSaved(true)
    requestRefresh()
    onSaved?.()
  }

  if (saved) {
    return (
      <div className="flex items-center gap-2 rounded-2xl bg-surface-2 p-4 text-ink" role="status">
        <HealthIcon name="check" size={20} />
        <p>Saved.</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-surface-2 p-4" role="group" aria-label={`Meal: ${estimate.name}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h5 className="text-sm font-semibold text-ink-2">Meal</h5>
          <h4 className="font-semibold text-ink">{estimate.name}</h4>
        </div>
        <p className="shrink-0 text-right" aria-label={`Total ${r0(total.kcal)} kilocalories`}>
          <b className="type-greeting tabular-nums">{r0(total.kcal)}</b> <span className="text-ink-2">kcal</span>
        </p>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {(
          [
            ['Protein', total.protein],
            ['Carbs', total.carbs],
            ['Fat', total.fat],
          ] as const
        ).map(([label, v]) => (
          <div key={label} className="rounded-xl bg-surface p-2">
            <dd className="font-semibold tabular-nums text-ink">{`${r0(v)} g`}</dd>
            <dt className="text-sm text-ink-2">{label}</dt>
          </div>
        ))}
      </dl>
      <ul className="mt-3 divide-y divide-line">
        {rows.map((r, i) => {
          const q = STEPS[r.at]
          return (
            <li key={`${r.name}-${i}`} className={`flex items-center gap-2 py-2 ${q === 0 ? 'opacity-60' : ''}`}>
              <div className="min-w-0 flex-1">
                <b className="block font-semibold text-ink">{r.name}</b>
                <small className="text-sm text-ink-2">{r.portion ? `${r.portion} × ${fmtQty(q)}` : `× ${fmtQty(q)}`}</small>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{`${r0(r.kcal * q)} kcal`}</span>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" aria-label={`Less ${r.name}`} disabled={r.at === 0} onClick={() => move(i, -1)} className={stepButton}>
                  −
                </button>
                <span className="min-w-6 text-center tabular-nums text-ink" aria-hidden="true">
                  {fmtQty(q)}
                </span>
                <button type="button" aria-label={`More ${r.name}`} disabled={r.at === STEPS.length - 1} onClick={() => move(i, 1)} className={stepButton}>
                  +
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {estimate.notes && <p className="mt-2 text-sm text-ink-2">{estimate.notes}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <HButton onClick={save} disabled={total.kcal <= 0}>
          Save meal
        </HButton>
        <HButton tone="soft" onClick={() => onSkip?.()}>
          Not this
        </HButton>
      </div>
    </div>
  )
}
