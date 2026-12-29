import { RiArrowRightSLine, RiScales2Line } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { weightPoints } from '../../../data/weight'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { kgText, short } from './WeightPanel'

export function WeightCard({ data, day }: { data: AppData; day: Date }) {
  useVersion()
  const { openSheet } = useHealthUi()
  const selected = dayKey(day)
  const latest = weightPoints(data.insights?.trends.weight).findLast((point) => point.day <= selected)
  return (
    <section aria-label="Weight" className="border-t border-separator-border">
      <Button variant="ghost" aria-haspopup="dialog" onClick={() => openSheet('weight')}
        className="h-auto min-h-12 w-full justify-start gap-3 whitespace-normal rounded-xl px-3 text-start text-body-2-medium text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
        <RiScales2Line aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
        Weight
        <span className="ms-auto text-end tabular-nums">
          {latest ? `${kgText(latest.kg)} kg` : 'Log weight'}
          {latest && latest.day !== selected && <span className="block text-caption-2-regular text-text-secondary">{short(latest.day)}</span>}
        </span>
        <RiArrowRightSLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary rtl:rotate-180" />
      </Button>
    </section>
  )
}
