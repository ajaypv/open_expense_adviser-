import { useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/motion/button/base'
import { nutritionFields, readNutritionFields, type NutritionExtras } from '../../data/nutritionExtras'
import { NutritionFields } from './NutritionFields'

export interface EntryValues extends NutritionExtras {
  name: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  /** Only when the form has a time box. */
  at?: number
}

export interface EntryInitial extends NutritionExtras {
  name?: string
  kcal?: number
  protein?: number
  carbs?: number
  fat?: number
  at?: number
}

const num = (s: string) => Math.max(0, Number(s) || 0)
const show = (n: number | undefined) => (n === undefined ? '' : String(Math.round(n * 10) / 10))
const pad = (n: number) => String(n).padStart(2, '0')
const dateValue = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const timeValue = (ms: number) => {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function Box({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-caption-1-medium text-text-secondary">
        {label}
      </label>
      {children}
    </div>
  )
}

/**
 * A meal as plain boxes: its name, calories, protein, carbs and fat (and, when `withTime`, the day and time it was eaten). Used for
 * typing a meal in, for the numbers an estimate came back with (they can be changed before adding) and for editing a logged meal.
 * Calories are required. The parent sets `key` to start the form again from new `initial` values.
 */
export function EntryForm({
  initial,
  submitLabel,
  withTime = false,
  idPrefix = 'meal',
  onSubmit,
  children,
  top,
}: {
  initial?: EntryInitial
  submitLabel: string
  withTime?: boolean
  idPrefix?: string
  onSubmit: (v: EntryValues) => void
  /** Extra buttons beside the submit button. */
  children?: ReactNode
  /** Something above the boxes (the picture of a logged meal). */
  top?: ReactNode
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [kcal, setKcal] = useState(show(initial?.kcal))
  const [protein, setProtein] = useState(show(initial?.protein))
  const [carbs, setCarbs] = useState(show(initial?.carbs))
  const [fat, setFat] = useState(show(initial?.fat))
  const [extras, setExtras] = useState(() => nutritionFields(initial))
  const [day, setDay] = useState(() => (initial?.at ? dateValue(initial.at) : ''))
  const [clock, setClock] = useState(() => (initial?.at ? timeValue(initial.at) : ''))
  const [error, setError] = useState('')

  function submit() {
    if (!num(kcal)) {
      setError('Enter the calories first.')
      return
    }
    let nutrition: NutritionExtras
    try { nutrition = readNutritionFields(extras) } catch (e) {
      setError(e instanceof Error ? e.message : 'Check nutrition amounts.')
      return
    }
    setError('')
    let at: number | undefined
    if (withTime) {
      const [y, m, d] = day.split('-').map(Number)
      const [h, min] = clock.split(':').map(Number)
      const when = day && clock ? new Date(y, m - 1, d, h, min).getTime() : NaN
      at = Number.isFinite(when) ? when : initial?.at
    }
    onSubmit({ name: name.trim() || 'Meal', kcal: num(kcal), protein: num(protein), carbs: num(carbs), fat: num(fat), at, ...nutrition })
  }

  const p = idPrefix
  const field = 'min-h-11 w-full min-w-0 rounded-xl border-border-button-default bg-transparent text-headline-regular text-text-primary focus-visible:ring-border-focus-ring'
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {top}
      <Box id={`${p}-name`} label="Meal name">
        <Input id={`${p}-name`} type="text" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={field} />
      </Box>
      <div className="grid grid-cols-2 gap-3">
        <Box id={`${p}-kcal`} label="Calories">
          <Input id={`${p}-kcal`} type="number" inputMode="decimal" min={0} value={kcal} onChange={(e) => setKcal(e.target.value)} className={field} />
        </Box>
        <Box id={`${p}-protein`} label="Protein g">
          <Input id={`${p}-protein`} type="number" inputMode="decimal" min={0} value={protein} onChange={(e) => setProtein(e.target.value)} className={field} />
        </Box>
        <Box id={`${p}-carbs`} label="Carbs g">
          <Input id={`${p}-carbs`} type="number" inputMode="decimal" min={0} value={carbs} onChange={(e) => setCarbs(e.target.value)} className={field} />
        </Box>
        <Box id={`${p}-fat`} label="Fat g">
          <Input id={`${p}-fat`} type="number" inputMode="decimal" min={0} value={fat} onChange={(e) => setFat(e.target.value)} className={field} />
        </Box>
      </div>
      <NutritionFields value={extras} onChange={setExtras} idPrefix={p} />
      {withTime && (
        <div className="grid grid-cols-2 gap-3">
          <Box id={`${p}-day`} label="Day">
            <Input id={`${p}-day`} type="date" value={day} onChange={(e) => setDay(e.target.value)} className={field} />
          </Box>
          <Box id={`${p}-time`} label="Time">
            <Input id={`${p}-time`} type="time" value={clock} onChange={(e) => setClock(e.target.value)} className={field} />
          </Box>
        </div>
      )}
      {error && (
        <p role="alert" className="text-caption-1-regular text-text-error-primary">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11 w-full rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">{submitLabel}</Button>
        {children}
      </div>
    </form>
  )
}
