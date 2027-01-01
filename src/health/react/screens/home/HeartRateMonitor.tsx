import { RiArrowRightLine, RiArrowRightSLine, RiHeartPulseLine, RiInformationLine } from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { AnimatedNumber } from '@/components/motion/animated-number'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { dateTime, dayKey, startOfDay } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { STATUS_TEXT, type Vital } from '../../../data/vitals'
import { RecordedSessionMarkers } from '../../kit/RecordedSessionMarkers'

const CARD = 'health-reference-card gap-3 rounded-3xl border border-border-button-default p-4'
const bpm = (value: number) => `${Math.round(value)} bpm`
const integer = (value: number) => String(Math.round(value))

export function HeartRateMonitor({ data, resting, onResting, onExplain, onOpenHeart }: {
  data: AppData
  resting?: Vital
  onResting: () => void
  onExplain: (explanation: { title: string; description: string }) => void
  onOpenHeart: () => void
}) {
  const heart = data.byId.get('heartRate')
  const latest = heart?.latest
  const restSample = data.byId.get('restingHeartRate')?.latest
  const restValue = resting?.value ?? restSample?.value
  const period = data.days === 1 ? 'Today' : `Last ${data.days} days`
  const date = data.now.toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric' })
  const from = startOfDay(data.now)
  const to = new Date(from)
  to.setDate(to.getDate() + 1)
  const values = Array.from({ length: 25 }, (_, hour) => hour < 24 && hour <= data.now.getHours() ? heart?.hourly?.[hour] ?? null : null)
  const categories = values.map((_, hour) => `${String(hour).padStart(2, '0')}:00`)
  const hasHourly = values.some((value) => value !== null)
  const summary = [
    { title: 'Average', value: heart?.avg, description: `Average heart rate supplied by your health source for ${period.toLowerCase()}. This is not your resting heart rate.` },
    { title: 'Lowest', value: heart?.min, description: `Lowest recorded heart rate supplied for ${period.toLowerCase()}. This is not an hourly average or a personal baseline.` },
    { title: 'Highest', value: heart?.max, description: `Highest recorded heart rate supplied for ${period.toLowerCase()}. It is not a predicted maximum or a training target.` },
  ]
  const problems = data.problems.filter((problem) => problem.startsWith('Heart rate:') || problem.startsWith('Resting heart rate:'))
  return (
    <>
      <section aria-label="Latest recorded heart rate" className="flex flex-col items-center gap-3 py-5 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-background-secondary-default" style={{ color: 'var(--health-recovery)' }}><RiHeartPulseLine aria-hidden="true" className="size-7" /></span>
        <h2 className="text-body-2-medium text-text-secondary">Latest recorded heart rate</h2>
        <p aria-label={latest ? bpm(latest.value) : 'Heart rate not recorded'} className="text-display-1-bold text-text-primary">
          <span aria-hidden="true">{latest ? <AnimatedNumber value={latest.value} format={integer} /> : '--'} <span className="text-headline-medium text-text-secondary">bpm</span></span>
        </p>
        <p className="text-caption-1-regular text-text-secondary">{latest ? dateTime(latest.at) : data.denied.includes('Heart rate') ? 'Allow heart-rate access in Health Connect to see readings.' : 'No heart-rate sample has been shared yet.'}</p>
        {latest?.source && <p className="text-caption-2-regular text-text-secondary">Source: {latest.source}</p>}
      </section>
      {problems.length > 0 && <Card className={CARD}><h2 className="text-body-semibold text-text-primary">Some readings could not be loaded</h2>{problems.map((problem) => <p key={problem} className="text-body-2-regular text-text-secondary">{problem}</p>)}</Card>}
      <Card className={CARD}>
        <h2 className="text-body-semibold text-text-primary">Heart rate through the day</h2>
        <p className="text-caption-1-regular text-text-secondary">{date} / hourly averages</p>
        {hasHourly ? <>
          <RecordedSessionMarkers data={data} from={from.getTime()} to={to.getTime()} clockHours />
          <LineChart categories={categories} series={[{ id: 'heart-rate', name: 'Hourly average heart rate', color: 'var(--health-recovery)', values }]} curve="linear" formatValue={bpm} label={`Heart rate hourly averages, ${dayKey(data.now)}`}>
            <LineChartPlot height={210} showPointValues={values.filter(value => value !== null).length === 1} strokeWidth={2} showGrid={false} fadeEdges={false} /><LineChartTooltip />
          </LineChart>
          <p className="text-caption-2-regular text-text-secondary">Missing and future hours stay empty. Moon and activity icons mark recorded sessions. Hourly averages are not individual beats or continuous live readings.</p>
        </> : <p className="text-body-2-regular text-text-secondary">No hourly heart-rate readings for today. Your latest sample can still appear above even when no hourly history is available.</p>}
      </Card>
      <section aria-label="Recorded heart rate summary" className="flex flex-col gap-3">
        <h2 className="text-body-semibold text-text-primary">{period}</h2>
        <div className="grid grid-cols-3 gap-2">
          {summary.map((item) => <Button key={item.title} variant="secondary" onClick={() => onExplain({ title: `${item.title} heart rate`, description: item.description })} className="health-reference-card h-auto min-w-0 flex-col gap-1 whitespace-normal rounded-3xl border-border-button-default px-2 py-4">
            <span className="text-caption-1-medium text-text-secondary">{item.title}</span><span className="text-title-2-semibold text-text-primary">{item.value !== undefined ? integer(item.value) : '--'}</span><span className="text-caption-2-regular text-text-secondary">bpm</span>
          </Button>)}
        </div>
      </section>
      <Button data-monitor-focus="resting" variant="secondary" disabled={!resting} onClick={onResting} className="health-reference-card h-auto min-h-24 justify-start gap-3 whitespace-normal rounded-3xl border-border-button-default p-4 text-start">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background-secondary-default"><RiHeartPulseLine aria-hidden="true" className="size-5" /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-body-2-medium text-text-primary">Resting heart rate</span><span className="text-caption-1-regular text-text-secondary">{resting ? resting.status ? STATUS_TEXT[resting.status] : 'Learning your usual range' : restSample ? `Latest sample / ${dateTime(restSample.at)}` : 'No resting reading yet'}</span></span>
        <span className="shrink-0 text-end"><span className="block text-title-2-semibold text-text-primary">{restValue !== undefined ? integer(restValue) : '--'}</span><span className="text-caption-1-regular text-text-secondary">bpm</span></span>{resting && <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />}
      </Button>
      <Card className={CARD}>
        <h2 className="flex items-center gap-2 text-body-semibold text-text-primary"><RiInformationLine aria-hidden="true" className="size-5" />About these readings</h2>
        <p className="text-body-2-regular text-text-secondary">The large number is the latest shared sample, not a live sensor stream. Resting heart rate is a separate daily measure; tap it to explore the available recorded history and personal range.</p>
        <p className="text-caption-1-regular text-text-secondary">Readings update when your connected health source syncs and the app refreshes. No heart-rate zones or time-in-zone totals are inferred from hourly averages.</p>
      </Card>
      <Button variant="secondary" onClick={onOpenHeart} className="min-h-11 gap-2 whitespace-normal"><span className="text-body-2-medium">Open all Heart readings</span><RiArrowRightLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" /></Button>
    </>
  )
}
