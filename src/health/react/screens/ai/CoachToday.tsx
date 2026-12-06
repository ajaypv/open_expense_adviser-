import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { ArrowUpRight } from 'lucide-react'
import { haptics } from '../../../core/haptics'
import { coachFacts, coachSignals } from '../../../data/coachDigest'
import type { AppData } from '../../../data/health'
import { useHealthUi } from '../../HealthUi'
import { HSection } from '../../ui'

const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/**
 * Today with the coach, without asking the AI anything: how far through today's plan the person is, what is next, and the few things that
 * stand out from the last weeks (each worked out from the logs by plain rules). Tapping one asks the coach about it.
 */
export function CoachToday({ data }: { data: AppData }) {
  const { openSheet } = useHealthUi()
  const { facts, signals } = useMemo(() => {
    const facts = coachFacts(data)
    return { facts, signals: coachSignals(data, Date.now(), facts).slice(0, 3) }
  }, [data])
  const plan = facts.plan
  if (!plan && signals.length === 0) return null
  const pct = plan && plan.total > 0 ? Math.round((plan.done / plan.total) * 100) : 0

  return (
    <HSection title="Today with your coach">
    <Card className={CARD}>
      <CardContent className="grid gap-4">
        {plan && (
          <div className="grid gap-2" role="group" aria-label="Today's plan">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-base font-semibold text-ink">{`${plan.done} of ${plan.total} done today`}</p>
              {plan.next[0] && <p className="text-sm text-ink-2">{`Next: ${plan.next[0].title}, ${clockOf(plan.next[0].at)}`}</p>}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Today's plan" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        {signals.length > 0 && (
          <ul className="grid gap-2" aria-label="What stands out">
            {signals.map((s) => (
              <li key={s.id}>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`${s.text}. Ask your coach.`}
                  onClick={() => {
                    haptics.select()
                    openSheet('chat', { start: 'type', question: s.ask })
                  }}
                  className="h-auto min-h-12 w-full justify-between gap-3 whitespace-normal rounded-2xl border-0 bg-surface! px-3.5 py-3 text-left text-[0.9375rem] font-medium leading-snug text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2 active:bg-surface-2"
                >
                  <span className="min-w-0">{s.text}</span>
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
    </HSection>
  )
}
