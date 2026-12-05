import { MotionConfig } from 'motion/react'
import { METRICS } from '../../../data/metrics'
import type { AppData } from '../../../data/health'
import { DetailBlock, DetailHead, DetailLine } from '../../kit/detail'
import { HourlyLine } from './DayCharts'

const fmt = (id: string, v: number) => METRICS.find((m) => m.id === id)?.format(v) ?? String(Math.round(v))
const whole = (v: number) => `${Math.round(v)} bpm`

/**
 * The heart in the Sleep page's layout: the heart rate through today as a line with its range, then the readings as plain lines (resting,
 * average, lowest, highest, HRV, blood oxygen, breathing). A line is left out when there is no reading for it.
 */
export function HeartDetail({ data: d }: { data: AppData }) {
  const hr = d.byId.get('heartRate')
  const resting = d.byId.get('restingHeartRate')
  const hrv = d.byId.get('heartRateVariability')
  const spo2 = d.byId.get('oxygenSaturation')
  const breathing = d.byId.get('respiratoryRate')
  const restingNow = resting?.latest?.value ?? resting?.avg
  const average = hr?.avg
  const hourly = hr?.hourly
  const hasHourly = !!hourly && hourly.filter((v) => v !== null).length >= 2
  const rows = [
    restingNow != null && <DetailLine key="rest" icon="heart" title="Resting" sub="Usually 60–100 for adults at rest" value={whole(restingNow)} />,
    average != null && <DetailLine key="avg" icon="pulse" title="Average" value={whole(average)} />,
    hr?.min != null && <DetailLine key="min" icon="waves" title="Lowest" value={whole(hr.min)} />,
    hr?.max != null && <DetailLine key="max" icon="zap" title="Highest" value={whole(hr.max)} />,
  ].filter(Boolean)
  const others = [
    hrv && (hrv.latest?.value ?? hrv.avg) != null && <DetailLine key="hrv" icon="activity" title="Heart rate variability" sub="Higher usually means you are well recovered" value={fmt('heartRateVariability', (hrv.latest?.value ?? hrv.avg)!)} />,
    spo2 && (spo2.latest?.value ?? spo2.avg) != null && <DetailLine key="spo2" icon="droplet" title="Blood oxygen" sub="Usually 95–100% at rest" value={fmt('oxygenSaturation', (spo2.latest?.value ?? spo2.avg)!)} />,
    breathing && (breathing.latest?.value ?? breathing.avg) != null && <DetailLine key="resp" icon="wind" title="Breathing rate" value={fmt('respiratoryRate', (breathing.latest?.value ?? breathing.avg)!)} />,
  ].filter(Boolean)
  if (!hasHourly && !rows.length && !others.length) return null

  return (
    <MotionConfig reducedMotion="user">
      <div className="mt-8">
        <DetailBlock title="Heart rate" className="">
          {hasHourly && (
            <div className="mt-4">
              <DetailHead icon="pulse" title="Through today" aside={average != null ? whole(average) : undefined} sub={average != null ? '(average)' : undefined} />
              <HourlyLine values={hourly!} label={`Heart rate by hour today, from ${Math.round(Math.min(...hourly!.filter((v): v is number => v !== null)))} to ${Math.round(Math.max(...hourly!.filter((v): v is number => v !== null)))} beats a minute`} />
            </div>
          )}
          {rows.length > 0 && <div className="mt-3">{rows}</div>}
        </DetailBlock>
        {others.length > 0 && (
          <DetailBlock title="Other readings">
            <div className="mt-2">{others}</div>
          </DetailBlock>
        )}
      </div>
    </MotionConfig>
  )
}
