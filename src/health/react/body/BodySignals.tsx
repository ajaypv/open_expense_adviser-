import { Button } from '@/components/motion/button/base'
import type { BodySignal } from '../../data/bodySignals'
import type { RegionId } from '../../data/nutrients'
import { useHealthUi } from '../HealthUi'

const time = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function BodySignals({ signals, selected, onSelect, beforeNavigate }: {
  signals: BodySignal[]
  selected: RegionId | null
  onSelect: (region: RegionId) => void
  beforeNavigate?: () => void
}) {
  const { openSheet, setTab } = useHealthUi()
  const focused = signals.find(s => s.region === selected) ?? signals[0]
  if (!focused) return null
  const act = () => {
    beforeNavigate?.()
    if (focused.action === 'walk') openSheet('walk')
    else setTab(focused.action)
  }
  return (
    <section aria-label="What your data shows" className="ai-scope flex flex-col gap-3">
      <article aria-label={`${focused.label} insight`} className="rounded-3xl border border-border-button-default bg-background-primary-default p-4" aria-live="polite">
        <p className="text-caption-1-semibold text-text-secondary">{focused.fresh ? 'From your data' : 'Older record - refresh to compare'}</p>
        <h3 className="mt-2 text-title-3-semibold text-text-primary">{focused.headline}</h3>
        <p className="mt-2 text-body-2-regular text-text-secondary">{focused.detail}</p>
        <p className="mt-3 break-words text-caption-1-regular text-text-tertiary">{focused.source}{focused.at ? ` / ${time.format(new Date(focused.at))}` : ' / Today so far'}</p>
        <Button variant="secondary" className="mt-3 min-h-11 text-body-medium" onClick={act}>{focused.actionLabel}</Button>
      </article>
      <div role="group" aria-label="Choose a body signal" className="grid grid-cols-2 gap-2">
        {signals.map(s => (
          <Button key={s.id} variant={focused.id === s.id ? 'primary' : 'secondary'} aria-label={`${s.label} ${s.value}`} aria-pressed={focused.id === s.id} className="h-auto min-h-16 min-w-0 flex-col items-start rounded-xl px-3 py-3 text-start" onClick={() => onSelect(s.region)}>
            <span className="text-caption-1-semibold">{s.label}</span>
            <span className="break-words text-headline-medium">{s.value}</span>
          </Button>
        ))}
      </div>
    </section>
  )
}
