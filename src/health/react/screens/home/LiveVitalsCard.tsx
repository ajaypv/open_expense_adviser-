/**
 * Compact Home card showing key real-time wearable vitals (HR, RHR, HRV, SpO2)
 * pulled from Health Connect. Tapping opens Vitals directly on the Live view.
 */
import { RiArrowRightSLine, RiPulseLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { fmtVital, vitals } from '../../../data/vitals'
import { useHealthUi } from '../../HealthUi'
import { openVitalsOn } from '../VitalsMonitor'

export function LiveVitalsCard({ data }: { data: AppData }) {
  const { setTab } = useHealthUi()
  const list = vitals(data)
  const hr = data.byId.get('heartRate')?.latest?.value
  const rhr = list.find((v) => v.id === 'resting')
  const hrv = list.find((v) => v.id === 'hrv')
  const spo2 = list.find((v) => v.id === 'spo2')
  const withinCount = list.filter((v) => v.status === 'within' || v.tone === 'good').length

  if (!list.length && typeof hr !== 'number') return null

  const openFull = () => {
    haptics.select()
    openVitalsOn('live')
    setTab('vitals')
  }

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4 transition active:scale-[0.99]">
      <button
        type="button"
        onClick={openFull}
        className="w-full text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label="Open Live Vitals in Vitals"
      >
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-text-primary">
            <RiPulseLine aria-hidden="true" className="size-4 text-text-secondary" />
            Live vitals
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            {list.length > 0 && (
              <Badge
                variant="secondary"
                className="tabular-nums text-[10.5px] font-bold"
                style={{ color: 'var(--health-recovery, #2E947F)' }}
              >
                {withinCount}/{list.length} in range
              </Badge>
            )}
            <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
          </CardAction>
        </CardHeader>

        <CardContent className="px-4">
          <div className="grid grid-cols-4 gap-2">
            <div className="flex flex-col rounded-xl bg-background-secondary-default/55 px-2.5 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">HR</span>
              <span className="tabular-nums mt-0.5 text-body-2-semibold font-bold text-text-primary">
                {typeof hr === 'number' ? Math.round(hr) : '–'}
              </span>
              <span className="text-[9.5px] text-text-secondary">bpm</span>
            </div>

            <div className="flex flex-col rounded-xl bg-background-secondary-default/55 px-2.5 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">RHR</span>
              <span
                className="tabular-nums mt-0.5 text-body-2-semibold font-bold"
                style={{ color: rhr?.tone === 'warn' ? 'var(--h-nutrition, #E07A2E)' : 'var(--text-primary)' }}
              >
                {rhr ? fmtVital(rhr.value, 0) : '–'}
              </span>
              <span className="text-[9.5px] text-text-secondary">bpm</span>
            </div>

            <div className="flex flex-col rounded-xl bg-background-secondary-default/55 px-2.5 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">HRV</span>
              <span
                className="tabular-nums mt-0.5 text-body-2-semibold font-bold"
                style={{ color: hrv?.tone === 'good' ? 'var(--health-recovery, #2E947F)' : 'var(--text-primary)' }}
              >
                {hrv ? fmtVital(hrv.value, 0) : '–'}
              </span>
              <span className="text-[9.5px] text-text-secondary">ms</span>
            </div>

            <div className="flex flex-col rounded-xl bg-background-secondary-default/55 px-2.5 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">SpO₂</span>
              <span className="tabular-nums mt-0.5 text-body-2-semibold font-bold text-text-primary">
                {spo2 ? `${fmtVital(spo2.value, 0)}%` : '–'}
              </span>
              <span className="text-[9.5px] text-text-secondary">{spo2?.status === 'within' ? 'Optimal' : '–'}</span>
            </div>
          </div>
        </CardContent>
      </button>
    </Card>
  )
}
