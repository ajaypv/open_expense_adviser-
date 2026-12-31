/**
 * Additional Sleep Stages Breakdown modeled on the reference HTML sleep record.
 * Built with shadcn/ui (Card, Progress) and the app's hatched progress track.
 * Uses real `night.stages` data.
 */
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import type { SleepSession } from '../../../data/types'

const fmtClockDur = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

export function SleepStagesBreakdown({ night }: { night: SleepSession }) {
  const awake = night.stages.awake ?? 0
  const light = night.stages.light ?? 0
  const deep = night.stages.deep ?? 0
  const rem = night.stages.rem ?? 0
  const total = awake + light + deep + rem
  if (total <= 0) return null

  const pctOf = (v: number) => Math.round((v / total) * 100)
  const restorative = deep + rem
  const restorativePct = pctOf(restorative)

  const stages = [
    { label: 'Awake', mins: awake, pct: pctOf(awake), zone: [5, 15] as [number, number], color: '#94A3B8' },
    { label: 'Light', mins: light, pct: pctOf(light), zone: [40, 60] as [number, number], color: '#818CF8' },
    { label: 'SWS (Deep)', mins: deep, pct: pctOf(deep), zone: [15, 25] as [number, number], color: '#F08DF5' },
    { label: 'REM', mins: rem, pct: pctOf(rem), zone: [20, 25] as [number, number], color: '#B56CF7' },
  ]

  return (
    <section aria-label="Sleep stages breakdown" className="flex flex-col gap-2.5">
      {/* Legend & Duration */}
      <div className="flex items-center justify-between px-0.5">
        <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-text-secondary">
          <span aria-hidden="true" className="inline-block h-3.5 w-3 border-x border-dashed border-ink/60 bg-ink/10" />
          Typical range
        </span>
        <span className="text-[11px] font-bold uppercase tracking-widest text-text-secondary">
          Duration <span className="tabular-nums ml-1 text-body-2-semibold font-bold text-text-primary">{fmtClockDur(night.asleepMinutes)}</span>
        </span>
      </div>

      {/* 4 Stage Cards */}
      {stages.map((s) => (
        <Card key={s.label} className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
          <CardContent className="flex flex-col gap-2 px-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="text-xs font-bold uppercase tracking-widest text-text-primary">{s.label}</span>
                <span className="tabular-nums text-xs font-bold" style={{ color: s.color }}>
                  {s.pct}%
                </span>
              </div>
              <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                {fmtClockDur(s.mins)}
              </span>
            </div>
            <div className="relative">
              <Progress
                value={Math.min(100, Math.max(0, s.pct))}
                aria-label={`${s.label}: ${s.pct}%`}
                className="hatched-progress h-3.5 rounded-md [&>[data-slot=progress-indicator]]:rounded-md [&>[data-slot=progress-indicator]]:bg-current"
                style={{ color: s.color }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-y-0.5 border-x-2 border-dashed border-ink/65 bg-ink/10"
                style={{ left: `${s.zone[0]}%`, width: `${s.zone[1] - s.zone[0]}%` }}
              />
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Restorative Sleep Summary Strip */}
      <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
        <CardContent className="flex items-center justify-between gap-2 px-4 text-caption-1-medium">
          <span className="text-text-secondary">Restorative sleep (SWS + REM)</span>
          <span className="tabular-nums font-bold text-text-primary">
            {fmtClockDur(restorative)}{' '}
            <span className="ml-1" style={{ color: 'var(--health-recovery, #2E947F)' }}>
              {restorativePct}%
            </span>
          </span>
        </CardContent>
      </Card>
    </section>
  )
}
