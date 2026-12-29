import { useState, useSyncExternalStore } from 'react'
import { RiAddLine, RiArrowRightSLine, RiArrowRightUpLine, RiEditLine, RiImageAddLine, RiKeyboardLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useBackClose } from '@/ui/backStack'
import { cx } from '@/utils/cx'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { onScans, scanVersion, type ScanKey } from '../../../data/bodyScan'
import { postCoachRequest } from '../../../data/coachRequest'
import { coachSnapshot } from '../../../data/coachSnapshot'
import type { AppData } from '../../../data/health'
import { myAge, myHeight, setMyAge, setMyHeight, validAge, validHeight } from '../../../data/profile'
import { useHealthUi } from '../../HealthUi'

const action = 'h-auto min-h-11 gap-2 whitespace-normal rounded-xl px-2 py-2 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring'
const scanDate = (day: string, year = true) => new Date(day + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined })

function ProfileForm({ height, close }: { height: number | null; close: () => void }) {
  const [years, setYears] = useState(() => String(myAge() ?? ''))
  const [cm, setCm] = useState(() => String(myHeight() ?? ''))
  const [error, setError] = useState('')
  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault()
      const age = years.trim() ? Number(years) : null
      const heightCm = cm.trim() ? Number(cm) : null
      if (age !== null && (!Number.isInteger(age) || !validAge(age))) return setError('Enter an age in whole years from 14 to 100.')
      if (heightCm !== null && !validHeight(heightCm)) return setError('Enter a height between 100 and 250 cm.')
      setMyAge(age)
      setMyHeight(heightCm)
      requestRefresh()
      haptics.success()
      close()
    }}>
      <DialogTitle className="text-title-3-semibold text-text-primary">Edit profile</DialogTitle>
      <DialogDescription className="text-body-2-regular text-text-secondary">
        {height ? `Leave height blank to use Health Connect (${Math.round(height)} cm).` : 'Leave a field blank to remove its value.'}
      </DialogDescription>
      <div className="grid grid-cols-2 gap-3 text-body-2-medium text-text-primary">
        <label className="flex min-w-0 flex-col gap-1">Age (years)
          <Input inputMode="numeric" value={years} onChange={(event) => { setError(''); setYears(event.target.value) }} className="h-11" />
        </label>
        <label className="flex min-w-0 flex-col gap-1">Height (cm)
          <Input inputMode="decimal" value={cm} placeholder={height ? String(Math.round(height)) : undefined} onChange={(event) => { setError(''); setCm(event.target.value.replace(',', '.')) }} className="h-11" />
        </label>
      </div>
      {error && <p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" className={action} onClick={close}>Cancel</Button>
        <Button type="submit" className={action}>Save</Button>
      </div>
    </form>
  )
}

export function BodyReadings({ data, onAsk, onMetric }: {
  data: AppData | null; onAsk: (question: string) => void; onMetric: (key: ScanKey) => void
}) {
  const { openSheet } = useHealthUi()
  const [editing, setEditing] = useState(false)
  useBackClose(editing, () => setEditing(false))
  useSyncExternalStore(onScans, scanVersion)
  const { you, body, connected, bodyDay, previousDay } = coachSnapshot(data)
  const compare = body.some((tile) => tile.delta !== null)
  const columns = cx('grid w-full items-center gap-1 px-3 text-start', compare
    ? 'grid-cols-[minmax(0,1fr)_auto_3.75rem_1rem]'
    : 'grid-cols-[minmax(0,1fr)_auto_1rem]')

  return (
    <>
      <section aria-label="You" className="coach-profile flex items-center rounded-3xl border border-border-button-default bg-background-primary-default px-2 py-1">
        {you.map((tile) => {
          const missing = tile.value === '–'
          const Icon = missing ? RiAddLine : RiArrowRightUpLine
          return (
            <Button key={tile.id} variant="ghost" onClick={() => missing ? setEditing(true) : onAsk(tile.ask)}
              aria-label={`${tile.label}: ${missing ? tile.note : `${tile.value} ${tile.unit}, ${tile.note}. Ask your coach about it.`}`}
              className="h-auto min-h-14 min-w-0 flex-1 flex-col items-start gap-1 whitespace-normal rounded-2xl px-2 py-1 text-start text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <span className="flex items-center gap-1 text-caption-1-medium text-text-secondary">{tile.label}<Icon aria-hidden="true" className="size-3.5 rtl:-rotate-90" /></span>
              <span className="text-title-3-semibold tabular-nums">{missing ? 'Add' : tile.value} <span className="text-caption-1-medium text-text-secondary">{tile.unit}</span></span>
            </Button>
          )
        })}
        <Dialog open={editing} onOpenChange={setEditing}>
          <DialogTrigger asChild>
            <Button variant="ghost" aria-label="Edit profile" className={cx(action, 'text-text-primary')}>
              <RiEditLine aria-hidden="true" className="size-4" />Edit
            </Button>
          </DialogTrigger>
          <DialogContent className="rounded-3xl border-border-button-default bg-background-primary-default p-5 sm:max-w-sm" showCloseButton={false}>
            <ProfileForm height={connected} close={() => setEditing(false)} />
          </DialogContent>
        </Dialog>
      </section>
      <section aria-label="Body composition" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-body-semibold text-text-primary">Body composition</h2>
            {bodyDay && <p className="text-caption-1-regular text-text-secondary">
              {scanDate(bodyDay)}
              {compare && previousDay && ` vs ${bodyDay === previousDay ? 'previous scan' : scanDate(previousDay, previousDay.slice(0, 4) !== bodyDay.slice(0, 4))}`}
            </p>}
          </div>
          {bodyDay && (
            <Button variant="ghost" onClick={() => openSheet('scan')} className={cx(action, 'gap-1 text-text-primary')}>
              All scans<RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
          )}
        </div>
        {body.length ? (
          <div className="health-reference-card overflow-hidden rounded-3xl border border-border-button-default">
            <div aria-hidden="true" className={cx(columns, 'min-h-9 text-caption-1-medium text-text-secondary')}>
              <span>Measurement</span><span>Latest</span>{compare && <span className="text-end">Change</span>}
            </div>
            {body.map(({ metric, label, value, unit, delta, note }) => (
              <Button key={metric} variant="ghost" onClick={() => { haptics.select(); onMetric(metric) }}
                aria-label={`${label}: ${value}${unit ? ` ${unit}` : ''}. ${note}. View trend.`}
                className={cx(columns, 'h-auto min-h-11 whitespace-normal rounded-none border-t border-separator-border py-1 text-body-2-medium text-text-primary tabular-nums outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring')}>
                <span>{label}</span>
                <span className="text-end text-body-2-semibold">{value}{unit && <span className="text-caption-1-medium text-text-secondary">{unit === '%' ? '%' : ` ${unit}`}</span>}</span>
                {compare && <span className="text-end text-caption-1-medium text-text-secondary">{delta === null ? '–' : delta > 0 ? `+${delta}` : delta}</span>}
                <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
              </Button>
            ))}
          </div>
        ) : (
          <p className="rounded-3xl border border-border-button-default bg-background-primary-default p-4 text-body-2-regular text-text-secondary">
            {bodyDay ? 'Open All scans to see the other measurements in this report.' : 'Add your first scale report to see your measurements here. A second report shows what changed.'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button aria-label="Add scale report photo" onClick={() => postCoachRequest({ start: 'scan' })} className={action}>
            <RiImageAddLine aria-hidden="true" className="size-4" />Add photo
          </Button>
          <Button variant="secondary" onClick={() => openSheet('scan', { start: 'manual' })} className={action}>
            <RiKeyboardLine aria-hidden="true" className="size-4" />Type it in
          </Button>
        </div>
      </section>
    </>
  )
}
