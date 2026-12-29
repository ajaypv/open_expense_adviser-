import { Input } from '@/components/ui/input'
import { Button } from '@/components/motion/button/base'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { useId } from 'react'
import type { NutritionFields as Values } from '../../data/nutritionExtras'

export function NutritionFields({ value, onChange, idPrefix }: { value: Values; onChange: (value: Values) => void; idPrefix: string }) {
  const instance = useId()
  const prefix = `${idPrefix}-${instance}`
  const field = 'min-h-11 w-full rounded-xl border-border-button-default bg-transparent text-body-regular text-text-primary focus-visible:ring-border-focus-ring'
  return (
    <BouncyAccordion defaultValue={value.fiber || value.addedSugar || value.ultraProcessed ? 'nutrition' : null}
      classNames={{ item: 'border border-border-button-default bg-transparent', trigger: 'min-h-12 gap-2 px-3 text-start focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring', title: 'whitespace-normal text-body-2-medium text-text-primary' }}
      items={[{ id: 'nutrition', title: 'Fiber, added sugar & processing', description: <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="sr-only">More nutrition (optional)</legend>
      <p className="text-caption-1-regular text-text-secondary">Optional. Check estimates and leave unknown amounts blank.</p>
      <div className="grid grid-cols-2 gap-3">
        <label htmlFor={`${prefix}-fiber`} className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">Fiber g
          <Input id={`${prefix}-fiber`} name="fiber" type="number" inputMode="decimal" min={0} step="any" value={value.fiber} onChange={(e) => onChange({ ...value, fiber: e.target.value })} className={field} />
        </label>
        <label htmlFor={`${prefix}-sugar`} className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">Added sugar g
          <Input id={`${prefix}-sugar`} name="addedSugar" type="number" inputMode="decimal" min={0} step="any" value={value.addedSugar} onChange={(e) => onChange({ ...value, addedSugar: e.target.value })} className={field} />
        </label>
      </div>
      <span className="text-caption-1-medium text-text-secondary">Ultra-processed?</span>
      <div role="group" aria-label="Ultra-processed food" className="flex flex-wrap gap-2">
        {([['', 'Unknown'], ['yes', 'Yes'], ['no', 'No']] as const).map(([id, label]) => (
          <Button key={label} type="button" variant={value.ultraProcessed === id ? 'primary' : 'outline'} aria-pressed={value.ultraProcessed === id}
            onClick={() => onChange({ ...value, ultraProcessed: id })}
            className="min-h-11 flex-1 rounded-xl border-border-button-default px-2 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{label}</Button>
        ))}
      </div>
    </fieldset> }]} />
  )
}
