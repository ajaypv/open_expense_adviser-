import { RiAddLine, RiEditLine, RiSubtractLine } from '@remixicon/react'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { Button } from '@/components/motion/button/base'

interface Goal {
  label: string
  value: number
  unit: string
  step: number
  min: number
  max: number
  change: (by: number) => void
}

export function GoalEditor({ title, goals }: { title: string; goals: Goal[] }) {
  return (
    <BouncyAccordion classNames={{
      item: 'border border-border-button-default bg-transparent',
      trigger: 'min-h-11 gap-2 px-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring',
      title: 'text-body-2-medium text-text-primary',
      description: 'text-caption-1-regular text-text-secondary',
    }} items={[{
      id: 'goals',
      title: <span className="flex items-center gap-2 whitespace-normal"><RiEditLine aria-hidden="true" className="size-4 shrink-0" />{title}</span>,
      description: <div className="flex flex-col gap-3">
        {goals.map(({ label, value, unit, step, min, max, change }) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-20 flex-1">
              <span className="block text-caption-1-regular text-text-secondary">{label}</span>
              <span aria-live="polite" className="text-body-2-semibold text-text-primary tabular-nums">{value} {unit}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="icon" disabled={value <= min} onClick={() => change(-step)} aria-label={`Lower ${label} goal`}
                className="size-11 border-border-button-default text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiSubtractLine aria-hidden="true" className="size-5" />
              </Button>
              <Button variant="outline" size="icon" disabled={value >= max} onClick={() => change(step)} aria-label={`Raise ${label} goal`}
                className="size-11 border-border-button-default text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiAddLine aria-hidden="true" className="size-5" />
              </Button>
            </div>
          </div>
        ))}
        <p>Changes save automatically. Goals are suggestions, not medical advice.</p>
      </div>,
    }]} />
  )
}
