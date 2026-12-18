import { Button } from '@/components/motion/button/base'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { errText, r0 } from '../../core/util'
import { dietBalanceOn, dietBalanceTrend, reviewDietDay, yesterdayFoodDay } from '../../data/dietBalance'
import { useToday } from '../../../data/useToday'
import { useVersion } from '../kit/useVersion'
import { ReferenceGauge } from '../kit/ReferenceGauge'

export function DietBalanceDetails({ onEdit }: { onEdit: (id: string) => void }) {
  useVersion()
  const today = useToday()
  const day = yesterdayFoodDay(today)
  const balance = dietBalanceOn(day)
  const trend = dietBalanceTrend(day)
  const change = balance.score !== null && trend.average !== null ? balance.score - trend.average : null
  const review = () => {
    try {
      reviewDietDay(day, !balance.reviewed)
      requestRefresh()
      haptics.success()
    } catch (error) {
      toast(errText(error))
    }
  }

  return (
    <section aria-label="Yesterday's diet balance" className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-body-semibold text-text-primary">Diet balance</h2>
        <span className="rounded-full bg-background-secondary-default px-3 py-1 text-caption-2-medium text-text-secondary">Yesterday</span>
      </div>
      <div className="flex items-center gap-4">
        <div className="w-24 shrink-0">
          <ReferenceGauge compact label="Diet balance yesterday" value={balance.score ?? 0} missing={balance.score === null}
            color={balance.score === null ? 'var(--ink-2)' : balance.status === 'Balanced' ? 'var(--h-activity)' : 'var(--h-nutrition)'} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="text-title-3-semibold text-text-primary">{balance.status}</h3>
          <p className="text-caption-1-regular text-text-secondary">{day.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</p>
          <p className="text-caption-1-regular text-text-secondary">{balance.score === null ? balance.reason : 'From your completed food log.'}</p>
        </div>
      </div>
      <BouncyAccordion classNames={{
        item: 'border border-border-button-default bg-transparent',
        trigger: 'min-h-11 gap-2 px-4 text-start focus-visible:ring-2 focus-visible:ring-border-focus-ring',
        title: 'text-body-2-medium text-text-primary',
        description: 'px-0 pb-0 text-body-2-regular text-text-secondary',
        chevron: 'text-foreground-icon-secondary',
      }} items={[{
        id: 'review',
        title: "Review yesterday's diet",
        description: <div className="flex flex-col gap-4">
          <p className="text-caption-1-regular text-text-secondary">{balance.reason}</p>
          {balance.totals && <dl className="grid grid-cols-4 gap-2 text-center">
            {([
              ['kcal', balance.totals.kcal],
              ['Protein g', balance.totals.protein],
              ['Carbs g', balance.totals.carbs],
              ['Fat g', balance.totals.fat],
            ] as const).map(([label, amount]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="order-2 text-caption-2-regular text-text-secondary">{label}</dt>
                <dd className="order-1 text-body-2-semibold text-text-primary tabular-nums">{r0(amount)}</dd>
              </div>
            ))}
          </dl>}
          {balance.entries.length > 0 && <>
            <p className="text-caption-1-regular text-text-secondary">Include every meal, snack and drink. Add ingredient names where possible. Any edit requires confirmation again.</p>
            <ul className="flex flex-col">
              {balance.entries.map((entry) => (
                <li key={entry.id}>
                  <Button variant="ghost" onClick={() => onEdit(entry.id)} aria-label={`Review ${entry.name || 'unnamed meal'}`} disabled={typeof entry.id !== 'string' || !entry.id}
                    className="min-h-11 w-full justify-between gap-3 rounded-xl px-2 text-start focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                    <span className="min-w-0 flex-1 truncate text-body-2-medium text-text-primary"><bdi>{entry.name || 'Unnamed meal'}</bdi></span>
                    <span className="shrink-0 text-caption-1-regular text-text-secondary tabular-nums">{Number.isFinite(entry.kcal) && entry.kcal >= 0 ? `${r0(entry.kcal)} kcal` : 'Amount missing'}</span>
                  </Button>
                </li>
              ))}
            </ul>
            <Button variant={balance.reviewed ? 'secondary' : 'primary'} onClick={review}
              className="min-h-11 w-full rounded-xl px-3 text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              {balance.reviewed ? 'Mark as incomplete' : 'My log is complete'}
            </Button>
          </>}
          {balance.parts.length > 0 && <div className="flex flex-col gap-3 border-t border-separator-border pt-3">
            <h3 className="text-body-2-semibold text-text-primary">How this score works</h3>
            <dl className="flex flex-col gap-3">
              {balance.parts.map((part) => (
                <div key={part.name}>
                  <dt className="flex justify-between gap-3 text-body-2-medium text-text-primary">
                    <span>{part.name}</span><span className="shrink-0 tabular-nums">{part.points}/25</span>
                  </dt>
                  <dd className="text-caption-1-regular text-text-secondary">{part.detail}</dd>
                </div>
              ))}
            </dl>
          </div>}
          <div className="flex flex-col gap-1 border-t border-separator-border pt-3">
            <h3 className="text-body-2-semibold text-text-primary">Recent trend</h3>
            <p className="text-caption-1-regular text-text-secondary">{change === null
              ? `Available after three earlier days have complete, assessable logs (${trend.days}/3 so far).`
              : `${change > 0 ? '+' : ''}${change} points versus ${trend.days} assessed days in the previous week. Missing days are excluded.`}</p>
          </div>
          <p className="text-caption-1-regular text-text-secondary">This app-defined estimate gives each of the four parts 25 points. Balanced requires 75/100 overall and at least half credit in every part, so a gap cannot be hidden by other parts. Fiber and produce use rough food-table matches and typical servings, not measured portions. Protein and fiber are compared per calorie, not against your calorie goal. Sugar, sodium and food processing are not scored because reliable amounts are not stored. Your personal history affects the trend only. This is not a validated nutrition or medical rating.</p>
        </div>,
      }]} />
    </section>
  )
}
