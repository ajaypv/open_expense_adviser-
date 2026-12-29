import { MotionConfig, motion } from 'motion/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { METRICS } from '../../../data/metrics'
import type { AppData } from '../../../data/health'
import { LEVELS, levelOf } from '../../../data/stress'
import { STATUS_TEXT, fmtVital, vitals, type Vital, type VitalId } from '../../../data/vitals'
import { agoText } from '../../../data/heartAlert'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useHealthUi } from '../../HealthUi'
import { DetailBlock, DetailHead, DetailLine } from '../../kit/detail'
import { RaysBackdrop } from '../../kit/RaysBackdrop'
import { CURRENT_WINDOW_MS, useCurrentHeart } from '../../kit/useCurrentHeart'
import { HButton } from '../../ui'
import { Switch } from '../more/common'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import { connectSensor, disconnectSensor, lastSensor, liveAvailable, setHeartbeatHaptics, useHeartbeatHaptics, useLiveSensor } from '../../../core/liveSensor'
import { HourlyLine } from './DayCharts'

const fmt = (id: string, v: number) => METRICS.find((m) => m.id === id)?.format(v) ?? String(Math.round(v))
const whole = (v: number) => `${Math.round(v)} bpm`

/** Where a reading sits against the person's own usual range, in one short line; or what is still missing before there is a range. */
const usual = (v: Vital | undefined, fallback?: string) => {
  if (!v) return fallback
  if (!v.range) return `Still learning your usual · ${v.left} more ${v.left === 1 ? 'day' : 'days'}`
  return `${STATUS_TEXT[v.status!]} · usual ${fmtVital(v.range.lo, v.digits)}–${fmtVital(v.range.hi, v.digits)}`
}

/**
 * The heart, in the Sleep page's flat layout but with a figure of its own: the heart rate now (the newest reading from the watch, kept fresh while
 * the page is open, with how long ago it was) in the middle of a soft ring that breathes at that rate (still for people who ask for less motion);
 * the resting rate is beside it, and is the figure itself when there has been no reading for three hours, under a wash of warm light; then plain blocks, each a title over lines with an
 * icon, a name and a figure: Today (the line through the day, then average, lowest, highest), Readings (HRV, blood oxygen, breathing,
 * VO2 max, blood pressure, each against the person's own usual range) and Stress. No cards. A line is left out when there is no reading for it.
 */
export function HeartDetail({ data: d }: { data: AppData }) {
  const { openSheet } = useHealthUi()
  const hr = d.byId.get('heartRate')
  const resting = d.byId.get('restingHeartRate')
  const hrv = d.byId.get('heartRateVariability')
  const spo2 = d.byId.get('oxygenSaturation')
  const breathing = d.byId.get('respiratoryRate')
  const vo2 = d.byId.get('vo2Max')
  const pressure = d.byId.get('bloodPressure')
  const vs = new Map<VitalId, Vital>(vitals(d).map((v) => [v.id, v]))

  const restingNow = resting?.latest?.value ?? resting?.avg
  // The heart rate now: the newest reading Health Connect has (looked at again every 20 seconds), or the one read with the page's data if that is newer.
  const { heart: seen0, now: now0 } = useCurrentHeart()
  // A Bluetooth sensor, when one is connected, is the live reading: second by second, no waiting for Health Connect.
  const sensor = useLiveSensor()
  const beatOn = useHeartbeatHaptics()
  const sensorLive = sensor.status === 'live' && sensor.bpm !== null
  const seen = sensorLive ? { bpm: sensor.bpm!, at: sensor.at } : seen0
  const now = sensorLive ? Math.max(now0, sensor.at) : now0
  const read = hr?.latest ? { bpm: Math.round(hr.latest.value), at: new Date(hr.latest.at).getTime() } : null
  const newest = [seen, read].filter((x): x is { bpm: number; at: number } => !!x && Number.isFinite(x.at) && Date.now() - x.at <= CURRENT_WINDOW_MS).sort((a, b) => b.at - a.at)[0] ?? null
  const main = newest?.bpm ?? restingNow ?? hr?.latest?.value
  const average = hr?.avg
  const hourly = hr?.hourly
  const have = hourly ? hourly.filter((v): v is number => v !== null) : []
  const hasHourly = have.length >= 2

  const today = [
    newest && restingNow != null && <DetailLine key="rest" icon="heart" title="Resting heart rate" sub={usual(vs.get('resting'))} value={whole(restingNow)} />,
    average != null && <DetailLine key="avg" icon="pulse" title="Average" value={whole(average)} />,
    hr?.min != null && <DetailLine key="min" icon="waves" title="Lowest" value={whole(hr.min)} />,
    hr?.max != null && <DetailLine key="max" icon="zap" title="Highest" value={whole(hr.max)} />,
  ].filter(Boolean)
  const readings = [
    hrv && (hrv.latest?.value ?? hrv.avg) != null && <DetailLine key="hrv" icon="activity" title="Heart rate variability" sub={usual(vs.get('hrv'), 'Higher usually means well recovered')} value={fmt('heartRateVariability', (hrv.latest?.value ?? hrv.avg)!)} />,
    spo2 && (spo2.latest?.value ?? spo2.avg) != null && <DetailLine key="spo2" icon="droplet" title="Blood oxygen" sub={usual(vs.get('spo2'), 'Usually 95–100% at rest')} value={fmt('oxygenSaturation', (spo2.latest?.value ?? spo2.avg)!)} />,
    breathing && (breathing.latest?.value ?? breathing.avg) != null && <DetailLine key="resp" icon="wind" title="Breathing rate" sub={usual(vs.get('breathing'))} value={fmt('respiratoryRate', (breathing.latest?.value ?? breathing.avg)!)} />,
    vo2?.latest && <DetailLine key="vo2" icon="gauge" title="VO2 max" sub="How well your body uses oxygen" value={vo2.latest.text ?? fmt('vo2Max', vo2.latest.value)} />,
    pressure?.latest && <DetailLine key="bp" icon="heart" title="Blood pressure" value={pressure.latest.text ?? fmt('bloodPressure', pressure.latest.value)} />,
  ].filter(Boolean)

  const st = d.stress ? (d.days === 1 ? (d.stress.now?.score ?? d.stress.today) : d.stress.today) : null
  if (main === undefined && !hasHourly && !today.length && !readings.length && st === null) return null

  const goLive = async () => {
    const last = lastSensor()
    if (!last) return toast('Set up your sensor once in More, under Meditation.')
    try {
      await connectSensor(last.id, last.name)
    } catch (e) {
      toast(`Could not connect. ${errText(e)}`)
    }
  }
  const beat = main !== undefined ? Math.min(1.5, Math.max(0.5, 60 / main)) : 1
  const rest = vs.get('resting')

  return (
    <MotionConfig reducedMotion="user">
      <div className="ai-scope font-gsans relative isolate mt-4">
        {/* Warm light from the top; brighter the nearer the resting rate is to a calm one. */}
        <RaysBackdrop color="#e0523f" darkColor="#ff7a66" strength={0.55} className="absolute -inset-x-5 -top-2 -z-10 h-80" />
        <h4 className="text-[1.375rem] font-medium leading-tight text-ink">{newest ? 'Heart rate now' : restingNow != null ? 'Resting heart rate' : 'Heart rate'}</h4>
        <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-ink-2">
          <HealthIcon name="heart" size={16} />
          <span>{sensorLive ? `Live from ${sensor.name ?? 'your sensor'}${restingNow != null ? ` · resting ${Math.round(restingNow)}` : ''}` : newest ? `${agoText(newest.at, Math.max(now, newest.at))}${restingNow != null ? ` · resting ${Math.round(restingNow)}` : ''}` : restingNow != null ? (usual(rest) ?? 'Latest reading') : 'Latest reading'}</span>
        </p>

        {main !== undefined && (
          <div className="relative mx-auto my-8 grid size-52 place-items-center" role="img" aria-label={`${Math.round(main)} beats a minute`}>
            {[0, 1].map((i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                className="absolute inset-0 rounded-full"
                style={{ boxShadow: 'inset 0 0 0 1.5px var(--h-heart)', background: 'color-mix(in srgb, var(--h-heart) 8%, transparent)' }}
                animate={{ scale: [1 - i * 0.12, 1.08 - i * 0.12, 1 - i * 0.12], opacity: [0.55 - i * 0.2, 0.9 - i * 0.3, 0.55 - i * 0.2] }}
                transition={{ duration: beat, repeat: Infinity, ease: 'easeInOut', delay: i * 0.12 }}
              />
            ))}
            <span className="relative text-center">
              <b className="num block text-[3.5rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-heart)]">{Math.round(main)}</b>
              <span className="mt-1 block text-[0.9375rem] text-ink-2">beats a minute</span>
            </span>
          </div>
        )}

        {liveAvailable() && (
          <div className="mx-auto -mt-2 mb-2 flex max-w-sm flex-col gap-2">
            {sensorLive || sensor.status === 'connecting' ? (
              <>
                <Switch label="Feel my heartbeat" detail="The phone taps with each beat, in time with the live heart rate." checked={beatOn} onChange={setHeartbeatHaptics} />
                <HButton tone="soft" onClick={() => void disconnectSensor()}>{sensor.status === 'connecting' ? 'Connecting… cancel' : 'Stop live'}</HButton>
              </>
            ) : (
              <HButton tone="soft" onClick={() => void goLive()}>{sensor.status === 'lost' ? 'Sensor lost. Reconnect live' : 'Go live with my sensor'}</HButton>
            )}
          </div>
        )}

        {(hasHourly || today.length > 0) && (
          <DetailBlock title="Today" className="mt-8">
            {hasHourly && (
              <div className="mt-4">
                <DetailHead icon="pulse" title="Through the day" aside={average != null ? whole(average) : undefined} sub={average != null ? '(average)' : undefined} />
                <HourlyLine values={hourly!} label={`Heart rate by hour today, from ${Math.round(Math.min(...have))} to ${Math.round(Math.max(...have))} beats a minute`} />
              </div>
            )}
            {today.length > 0 && <div className="mt-3">{today}</div>}
          </DetailBlock>
        )}

        {readings.length > 0 && (
          <DetailBlock title="Readings">
            <div className="mt-2">{readings}</div>
          </DetailBlock>
        )}

        {vo2?.daily && vo2.daily.length >= 2 && (
          <DetailBlock title="VO2 max trend">
            <div className="mt-4">
              <LineChart categories={vo2.daily.map((point) => point.date)} series={[{ id: 'vo2', name: 'VO2 max', color: 'var(--chart-1)', values: vo2.daily.map((point) => point.value) }]}
                label="VO2 max over the last 30 days" formatValue={(value) => `${value.toFixed(1)} ml/kg/min`} curve="linear">
                <LineChartPlot height={170} showGrid={false} /><LineChartTooltip />
              </LineChart>
            </div>
            <p className="mt-2 text-caption-1-regular text-text-secondary">Recorded readings from Health Connect over the last 30 days. Devices estimate VO2 max differently.</p>
          </DetailBlock>
        )}

        {st !== null && (
          <DetailBlock title="Stress">
            <div className="mt-2">
              <DetailLine icon="brain" title="Body stress" sub="Estimated from your heart rate when you were still" value={`${LEVELS[levelOf(st)]} · ${Math.round(st)}`} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <HButton tone="soft" onClick={() => openSheet('breathing')}>
                Breathe for 2 minutes
              </HButton>
              <HButton tone="soft" onClick={() => openSheet('info', { info: 'stress' })}>
                How it is worked out
              </HButton>
            </div>
          </DetailBlock>
        )}

        <p className="mt-10 text-[0.9375rem] leading-snug text-ink-2">Estimates from your watch readings, not a medical result. Samsung Health, Fitbit and Garmin keep their own stress score to themselves, so this one is worked out here.</p>
      </div>
    </MotionConfig>
  )
}
