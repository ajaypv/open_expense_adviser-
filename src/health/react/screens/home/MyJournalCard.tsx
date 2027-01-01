/**
 * Compact MY JOURNAL 7-day check-in card matching the WHOOP reference layout.
 */
import { RiArrowRightSLine, RiCheckLine, RiLightbulbLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { dayKey } from '../../../core/util'
import { haptics } from '../../../core/haptics'
import { useHealthUi } from '../../HealthUi'

const DAY_LABELS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

function loggedKeys(): Set<string> {
  const keys = new Set<string>()
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k) continue
      if (k.startsWith('h2ai.journal') || k.startsWith('h2ai.checkin')) {
        const raw = localStorage.getItem(k) ?? ''
        const matches = raw.match(/\d{4}-\d{2}-\d{2}/g)
        if (matches) matches.forEach((d) => keys.add(d))
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return keys
}

export function MyJournalCard() {
  const { setTab } = useHealthUi()
  const logged = loggedKeys()
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return {
      key: dayKey(d),
      label: DAY_LABELS[d.getDay()],
      done: logged.has(dayKey(d)),
    }
  })

  return (
    <Card aria-label="My journal" className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4">
      <CardHeader className="gap-1 px-4 pb-3">
        <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
          My journal
        </CardTitle>
        <CardAction>
          <button
            type="button"
            aria-label="Open journal"
            onClick={() => {
              haptics.select()
              setTab('journal')
            }}
            className="flex size-7 items-center justify-center rounded-full text-text-secondary hover:bg-background-secondary-default"
          >
            <RiArrowRightSLine aria-hidden="true" className="size-4.5 rtl:rotate-180" />
          </button>
        </CardAction>
      </CardHeader>

      <CardContent className="px-4">
        <div className="grid grid-cols-7 gap-1 text-center">
          {days.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                haptics.select()
                setTab('journal')
              }}
              className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform"
              aria-label={`${d.label}${d.done ? ' logged' : ' not logged'}`}
            >
              <span className="text-[10px] font-bold tracking-wider text-text-secondary">{d.label}</span>
              <span
                className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                  d.done
                    ? 'bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.35)]'
                    : 'border border-border-button-default bg-background-secondary-default/40'
                }`}
              >
                {d.done && <RiCheckLine aria-hidden="true" className="size-4" />}
              </span>
            </button>
          ))}
        </div>

        <Button
          variant="secondary"
          onClick={() => {
            haptics.select()
            setTab('journal')
          }}
          className="mt-4 h-10 w-full rounded-xl text-[11px] font-bold uppercase tracking-wider"
        >
          <RiLightbulbLine data-icon="inline-start" aria-hidden="true" className="size-4" />
          Behavior insights
        </Button>
      </CardContent>
    </Card>
  )
}
