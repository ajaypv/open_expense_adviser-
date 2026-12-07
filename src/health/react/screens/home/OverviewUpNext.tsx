import { useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { showHomeView } from '../../../../ui/homeView'
import { haptics } from '../../../core/haptics'
import { dayPlan } from '../../../data/dayPlan'
import type { AppData } from '../../../data/health'
import { useVersion } from '../../kit/useVersion'
import { useMinute } from '../more/placesInit'
import { TimelineStop, clockOf } from './NextUp'
import { OV_CYCLE } from './overviewColors'

/** How many of the coming things the card shows; the Next page has the rest. */
const SHOWN = 3

/**
 * The next few things of the day as the same dotted timeline the Next page uses: the time above the name, a line about it and its icon at
 * the right. Tapping the card opens the Next page, where each one can be done. Nothing here changes the plan, it only reads it.
 */
export function OverviewUpNext({ data }: { data: AppData }) {
  const version = useVersion()
  const now = useMinute()
  const open = useMemo(() => {
    void version
    const left = dayPlan(data, now).filter((i) => i.state !== 'done')
    // What is due or still to come leads; what was missed waits on the Next page, and only shows here when nothing else is left.
    const coming = left.filter((i) => i.state !== 'missed')
    return coming.length ? coming : left
  }, [data, now, version])
  const next = open.slice(0, SHOWN)
  const open_ = () => {
    haptics.select()
    showHomeView('next')
  }

  return (
    <section aria-label="Up next" className="mt-8">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">Up next</h2>
        {open.length > SHOWN && <span className="shrink-0 text-[0.8125rem] text-ink-2">{`${open.length - SHOWN} more later`}</span>}
      </div>
      <Card className={`${CARD} gap-0`}>
        <CardContent className="px-2">
          {next.length === 0 ? (
            <p className="px-2 py-3 text-ink-2">All done for today. Nicely done.</p>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={open_}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  open_()
                }
              }}
              aria-label="Open the Next page"
              className="block w-full cursor-pointer rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              {next.map((i, n) => (
                <TimelineStop key={i.id} id={i.id} state={i.state} kind={i.kind} icon={i.icon} title={i.title} detail={i.detail} time={clockOf(i.at)} tone={OV_CYCLE[n % OV_CYCLE.length]} first={n === 0} last={n === next.length - 1} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
