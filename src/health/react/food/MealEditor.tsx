import { useState } from 'react'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { r0 } from '../../core/util'
import * as Food from '../../data/food'
import { newPhotoId, savePhoto } from '../../data/foodPhotos'
import type { FoodEstimate } from '../../data/gemini'
import { nutritionFields, readNutritionFields } from '../../data/nutritionExtras'
import { NutritionFields } from './NutritionFields'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { BTN, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { CheckIcon } from 'lucide-react'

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

const stepButton = 'size-11 rounded-full border-0 bg-surface! text-lg font-semibold text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2 disabled:opacity-40'

/**
 * The result of a meal photo (or search): one row per ingredient with an amount that can be changed. The totals follow as the amounts
 * move, and nothing is saved until Save meal is tapped. Used in the chat and in the meal sheet.
 */
export function MealEditor({ estimate, photo, onSaved, onSkip, onViewFood }: { estimate: FoodEstimate; /** The picture the estimate came from (a data URL); it is kept on the phone with the meal. */ photo?: string; onSaved?: () => void; onSkip?: () => void; onViewFood?: () => void }) {
  const [rows, setRows] = useState(() => rowsOf(estimate))
  const [saved, setSaved] = useState(false)
  const [extras, setExtras] = useState(() => nutritionFields(estimate))
  const [nutritionError, setNutritionError] = useState('')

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
    setExtras(nutritionFields())
    setNutritionError('Portions changed. Re-enter optional nutrition amounts if known.')
  }

  function save() {
    if (total.kcal <= 0) return
    let nutrition
    try { nutrition = readNutritionFields(extras) } catch (e) {
      setNutritionError(e instanceof Error ? e.message : 'Check nutrition amounts.')
      return
    }
    const picture = photo ? newPhotoId() : undefined
    if (picture && photo) void savePhoto(picture, photo)
    Food.addFood({
      at: Date.now(),
      name: estimate.name,
      kcal: Math.round(total.kcal),
      protein: Math.round(total.protein * 10) / 10,
      carbs: Math.round(total.carbs * 10) / 10,
      fat: Math.round(total.fat * 10) / 10,
      ...nutrition,
      source: 'photo',
      confidence: estimate.confidence,
      ...(picture ? { photo: picture } : {}),
    })
    haptics.tap()
    setSaved(true)
    requestRefresh()
    onSaved?.()
  }

  if (saved) {
    return (
      <Alert role="status" className={cn(SOFT_CARD, 'px-4')}>
        <CheckIcon />
        <AlertDescription className="text-base text-ink">Saved.</AlertDescription>
        {onViewFood && (
          <Button type="button" variant="outline" className={cn(BTN, 'col-start-2 mt-2 w-fit border-0 bg-surface! text-ink shadow-[0_0_0_1px_var(--ring)]')} onClick={onViewFood}>
            View food log
          </Button>
        )}
      </Alert>
    )
  }

  return (
    <Card className={SOFT_CARD} role="group" aria-label={`Meal: ${estimate.name}`}>
      <CardContent>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h5 className="text-sm font-semibold text-ink-2">Meal</h5>
          <h4 className="font-semibold text-ink">{estimate.name}</h4>
          {estimate.confidence && (
            <Badge variant="secondary" className="mt-1 rounded-full text-xs">
              {`${estimate.confidence} confidence`}
            </Badge>
          )}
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
                <Button type="button" variant="outline" aria-label={`Less ${r.name}`} disabled={r.at === 0} onClick={() => move(i, -1)} className={stepButton}>
                  −
                </Button>
                <span className="min-w-6 text-center tabular-nums text-ink" aria-hidden="true">
                  {fmtQty(q)}
                </span>
                <Button type="button" variant="outline" aria-label={`More ${r.name}`} disabled={r.at === STEPS.length - 1} onClick={() => move(i, 1)} className={stepButton}>
                  +
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="mt-4"><NutritionFields value={extras} onChange={(value) => { setExtras(value); setNutritionError('') }} idPrefix="estimate-nutrition" /></div>
      {nutritionError && <p role="status" className="mt-2 text-caption-1-regular text-text-secondary">{nutritionError}</p>}
      {estimate.notes && <p className="mt-2 text-sm text-ink-2">{estimate.notes}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className={BTN} onClick={save} disabled={total.kcal <= 0}>
          Save meal
        </Button>
        <Button variant="secondary" className={BTN} onClick={() => onSkip?.()}>
          Not this
        </Button>
      </div>
      </CardContent>
    </Card>
  )
}
