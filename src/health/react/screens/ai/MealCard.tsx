import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { BTN, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { CheckIcon, ClockIcon, UtensilsCrossedIcon } from 'lucide-react'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import type { Action } from '../../../data/assistant'
import { nutritionFields, readNutritionFields } from '../../../data/nutritionExtras'
import { NutritionFields } from '../../food/NutritionFields'
import { HEADING, initialValues } from './chatActions'

const bare = '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
const MACROS = [
  { key: 'protein', label: 'Protein', dot: 'bg-emerald-500' },
  { key: 'carbs', label: 'Carbs', dot: 'bg-amber-500' },
  { key: 'fat', label: 'Fat', dot: 'bg-sky-500' },
] as const

const n = (s: string | undefined) => Math.max(0, Number(s) || 0)

/**
 * The "Log a meal" card in the chat: what the Coach worked out for a meal, as boxes to check before saving. The calories are the
 * large number, protein, carbs and fat sit in a row of three, and the time it was eaten can be changed. Nothing is saved until Save meal.
 */
export function MealCard({
  action,
  onSave,
  onDismiss,
  onViewFood,
}: {
  action: Extract<Action, { type: 'log_meal' }>
  onSave: (type: Action['type'], values: Record<string, string>) => Promise<void>
  onDismiss: () => void
  onViewFood?: () => void
}) {
  const [values, setValues] = useState(() => initialValues(action))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [extras, setExtras] = useState(() => nutritionFields(action))
  const set = (k: string, v: string) => setValues((cur) => ({ ...cur, [k]: v }))
  const fromMacros = Math.round(n(values.protein) * 4 + n(values.carbs) * 4 + n(values.fat) * 9)
  const noKcal = n(values.calories) <= 0

  if (saved) {
    return (
      <Alert role="status" className={cn(SOFT_CARD, 'px-4')}>
        <CheckIcon />
        <AlertTitle className="text-sm font-semibold text-ink-2">{HEADING.log_meal}</AlertTitle>
        <AlertDescription className="text-base text-ink">Saved.</AlertDescription>
        {onViewFood && (
          <Button type="button" variant="outline" className={cn(BTN, 'col-start-2 mt-2 w-fit border-0 bg-surface! text-ink shadow-[0_0_0_1px_var(--ring)]')} onClick={onViewFood}>
            View food log
          </Button>
        )}
      </Alert>
    )
  }

  async function save() {
    try { readNutritionFields(extras) } catch (e) {
      toast(errText(e))
      return
    }
    setBusy(true)
    try {
      await onSave('log_meal', { ...values, ...extras })
      haptics.success()
      setSaved(true)
    } catch (e) {
      setBusy(false)
      toast(errText(e))
    }
  }

  return (
    <Card className={cn(SOFT_CARD, 'px-4')}>
      <form
        aria-label={HEADING.log_meal}
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]" aria-hidden="true">
            <UtensilsCrossedIcon className="size-5" />
          </span>
          <h4 className="min-w-0 flex-1 text-base font-semibold text-ink">{HEADING.log_meal}</h4>
          <Badge variant="secondary" className="rounded-full bg-surface px-2.5 py-1 text-ink-2 shadow-[0_0_0_1px_var(--ring)]">
            Rough estimate
          </Badge>
        </div>

        <Input
          aria-label="Meal"
          type="text"
          maxLength={80}
          autoComplete="off"
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          className="h-12 rounded-xl border-0 bg-surface! px-3.5 text-base font-medium shadow-[inset_0_0_0_1px_var(--edge)]"
        />

        <div className="rounded-2xl bg-surface p-3 text-center shadow-[inset_0_0_0_1px_var(--edge)]">
          <div className="flex items-baseline justify-center gap-1">
            <Input
              aria-label="Calories"
              type="number"
              inputMode="decimal"
              min={0}
              value={values.calories}
              onChange={(e) => set('calories', e.target.value)}
              className={cn('h-14 w-28 rounded-xl border-0 bg-transparent! p-0 text-center text-4xl font-semibold tabular-nums shadow-none md:text-4xl', bare)}
            />
            <span className="text-base font-medium text-ink-2" aria-hidden="true">
              kcal
            </span>
          </div>
          {noKcal && (
            <p className="mt-1 text-sm text-ink-2">
              Add the calories to save.
              {fromMacros > 0 && (
                <>
                  {' '}
                  <button type="button" className="min-h-11 font-semibold text-ink underline underline-offset-2" onClick={() => set('calories', String(fromMacros))}>
                    {`Use ${fromMacros} from the macros`}
                  </button>
                </>
              )}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {MACROS.map((m) => (
            <label key={m.key} className="flex flex-col items-center gap-1 rounded-2xl bg-surface px-2 py-2.5 shadow-[inset_0_0_0_1px_var(--edge)]">
              <span className="flex items-center gap-1.5 text-sm font-medium text-ink-2" aria-hidden="true">
                <i className={cn('size-2 rounded-full', m.dot)} />
                {m.label}
              </span>
              <span className="flex items-baseline gap-1">
                <Input
                  aria-label={`${m.label} g`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={values[m.key]}
                  onChange={(e) => set(m.key, e.target.value)}
                  className={cn('h-10 w-14 rounded-lg border-0 bg-transparent! p-0 text-center text-xl font-semibold tabular-nums shadow-none md:text-xl', bare)}
                />
                <span className="text-sm text-ink-2" aria-hidden="true">
                  g
                </span>
              </span>
            </label>
          ))}
        </div>

        <NutritionFields value={extras} onChange={setExtras} idPrefix="chat-nutrition" />
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium text-ink-2">
          <span className="flex items-center gap-2">
            <ClockIcon className="size-4" aria-hidden="true" />
            Eaten at
          </span>
          <Input
            aria-label="Time eaten"
            type="time"
            value={values.when}
            onChange={(e) => set('when', e.target.value)}
            className="h-11 w-32 rounded-xl border-0 bg-surface! px-3 text-base shadow-[inset_0_0_0_1px_var(--edge)] md:text-base"
          />
        </label>

        <div className="flex gap-2">
          <Button type="submit" disabled={busy || noKcal} className={cn(BTN, 'flex-1')} onClick={() => haptics.tap()}>
            Save meal
          </Button>
          <Button type="button" variant="ghost" className={cn(BTN, 'text-ink-2')} onClick={onDismiss}>
            Not this
          </Button>
        </div>
      </form>
    </Card>
  )
}
