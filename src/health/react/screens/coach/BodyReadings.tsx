import { useState, useSyncExternalStore } from 'react'
import { RiAddLine, RiArrowRightSLine, RiArrowRightUpLine, RiCloseLine, RiEditLine, RiImageAddLine, RiKeyboardLine, RiRefreshLine, RiSmartphoneLine, RiSparklingLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { formatScreenTime, screenTimeSupported } from '@/native/screenTime'
import { useBackClose } from '@/ui/backStack'
import { cx } from '@/utils/cx'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { DEMO } from '../../../core/util'
import { onScans, scanVersion, type ScanKey } from '../../../data/bodyScan'
import { addMemory, coachMemory, MEMORY_KINDS, memoryVersion, onMemory, removeMemory } from '../../../data/coachMemory'
import { postCoachRequest } from '../../../data/coachRequest'
import { coachSnapshot } from '../../../data/coachSnapshot'
import type { AppData } from '../../../data/health'
import { myAge, myHeight, setMyAge, setMyHeight, validAge, validHeight } from '../../../data/profile'
import {
  onScreenTimeCtx,
  refreshScreenTimeContext,
  screenTimeCtxOn,
  screenTimeCtxVersion,
  screenTimeLoading,
  screenTimeSnapshot,
  setScreenTimeCtxOn,
} from '../../../data/screenTimeContext'
import { useHealthUi } from '../../HealthUi'

const action = 'h-auto min-h-11 gap-2 whitespace-normal rounded-xl px-2 py-2 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring'
const scanDate = (day: string, year = true) => new Date(day + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined })

function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalIn = cm / 2.54
  let ft = Math.floor(totalIn / 12)
  let inches = Math.round(totalIn % 12)
  if (inches === 12) {
    ft += 1
    inches = 0
  }
  return { ft, inches }
}

function ftInToCm(ft: number, inches: number): number {
  return Math.round((ft * 12 + inches) * 2.54 * 10) / 10
}

function ProfileForm({ height, close }: { height: number | null; close: () => void }) {
  const initialCm = myHeight()
  const initFtIn = initialCm !== null ? cmToFtIn(initialCm) : null
  const [years, setYears] = useState(() => String(myAge() ?? ''))
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>('cm')
  const [cm, setCm] = useState(() => (initialCm !== null ? String(Math.round(initialCm * 10) / 10) : ''))
  const [feet, setFeet] = useState(() => (initFtIn ? String(initFtIn.ft) : ''))
  const [inches, setInches] = useState(() => (initFtIn ? String(initFtIn.inches) : ''))
  const [error, setError] = useState('')

  const switchUnit = (next: 'cm' | 'ft') => {
    if (next === heightUnit) return
    setError('')
    if (next === 'ft') {
      const val = Number(cm.replace(',', '.'))
      if (cm.trim() && Number.isFinite(val) && val > 0) {
        const res = cmToFtIn(val)
        setFeet(String(res.ft))
        setInches(String(res.inches))
      }
    } else {
      const ft = Number(feet)
      const inc = inches.trim() ? Number(inches) : 0
      if ((feet.trim() || inches.trim()) && Number.isFinite(ft) && Number.isFinite(inc)) {
        setCm(String(ftInToCm(ft || 0, inc)))
      }
    }
    setHeightUnit(next)
  }

  const convertedPreview = (() => {
    if (heightUnit === 'cm') {
      const val = Number(cm.replace(',', '.'))
      if (!cm.trim() || !Number.isFinite(val) || !validHeight(val)) return null
      const { ft, inches: inc } = cmToFtIn(val)
      return `= ${ft} ft ${inc} in`
    }
    if (!feet.trim() && !inches.trim()) return null
    const ft = Number(feet || 0)
    const inc = Number(inches || 0)
    if (!Number.isFinite(ft) || !Number.isFinite(inc)) return null
    const c = ftInToCm(ft, inc)
    return validHeight(c) ? `= ${c} cm` : null
  })()

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault()
      const age = years.trim() ? Number(years) : null
      let heightCm: number | null = null
      if (heightUnit === 'cm') {
        heightCm = cm.trim() ? Number(cm.replace(',', '.')) : null
      } else if (feet.trim() || inches.trim()) {
        const ft = Number(feet || 0)
        const inc = Number(inches || 0)
        if (!Number.isFinite(ft) || !Number.isFinite(inc) || inc < 0 || inc >= 12) {
          return setError('Enter feet and inches (0–11 in).')
        }
        heightCm = ftInToCm(ft, inc)
      }
      if (age !== null && (!Number.isInteger(age) || !validAge(age))) return setError('Enter an age in whole years from 14 to 100.')
      if (heightCm !== null && !validHeight(heightCm)) return setError('Enter a height between 100 and 250 cm (3 ft 3 in – 8 ft 2 in).')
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
      <div className="flex flex-col gap-3 text-body-2-medium text-text-primary">
        <label className="flex min-w-0 flex-col gap-1">Age (years)
          <Input inputMode="numeric" value={years} onChange={(event) => { setError(''); setYears(event.target.value) }} className="h-11" />
        </label>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span>Height</span>
            <div role="tablist" aria-label="Height unit" className="inline-flex rounded-full border border-line/70 bg-surface/85 p-0.5">
              {(['cm', 'ft'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  role="tab"
                  aria-selected={heightUnit === u}
                  onClick={() => switchUnit(u)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${heightUnit === u ? 'bg-ink/15 text-text-primary' : 'text-text-secondary'}`}
                >
                  {u === 'cm' ? 'cm' : 'ft / in'}
                </button>
              ))}
            </div>
          </div>
          {heightUnit === 'cm' ? (
            <Input
              inputMode="decimal"
              value={cm}
              placeholder={height ? String(Math.round(height)) : 'e.g. 170'}
              onChange={(event) => { setError(''); setCm(event.target.value.replace(',', '.')) }}
              aria-label="Height in centimeters"
              className="h-11"
            />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-text-secondary">
                Feet
                <Input
                  inputMode="numeric"
                  value={feet}
                  placeholder="5"
                  onChange={(event) => { setError(''); setFeet(event.target.value.replace(/[^\d]/g, '')) }}
                  aria-label="Height in feet"
                  className="h-11 text-text-primary"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-text-secondary">
                Inches
                <Input
                  inputMode="decimal"
                  value={inches}
                  placeholder="7"
                  onChange={(event) => { setError(''); setInches(event.target.value.replace(',', '.')) }}
                  aria-label="Height in inches"
                  className="h-11 text-text-primary"
                />
              </label>
            </div>
          )}
          {convertedPreview && (
            <span className="tabular-nums text-[11px] text-text-secondary">{convertedPreview}</span>
          )}
        </div>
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
  const [memDraft, setMemDraft] = useState('')
  const [addingMem, setAddingMem] = useState(false)
  useBackClose(editing, () => setEditing(false))
  useSyncExternalStore(onScans, scanVersion)
  useSyncExternalStore(onMemory, memoryVersion)
  useSyncExternalStore(onScreenTimeCtx, screenTimeCtxVersion)
  const memories = coachMemory()
  const stSupported = screenTimeSupported() && !DEMO
  const stOn = screenTimeCtxOn()
  const stSnap = screenTimeSnapshot()
  const stBusy = screenTimeLoading()
  const stTopApps = stSnap?.today?.apps
    ? stSnap.today.apps.filter((a) => a.durationMs >= 60_000).slice().sort((a, b) => b.durationMs - a.durationMs).slice(0, 3)
    : []
  const { you, body, connected, bodyDay, previousDay } = coachSnapshot(data)
  const compare = body.some((tile) => tile.delta !== null)
  const columns = cx('grid w-full items-center gap-1 px-3 text-start', compare
    ? 'grid-cols-[minmax(0,1fr)_auto_4.25rem_1rem]'
    : 'grid-cols-[minmax(0,1fr)_auto_1rem]')

  const submitMemory = (e: React.FormEvent) => {
    e.preventDefault()
    if (!memDraft.trim()) return
    addMemory('preference', memDraft.trim())
    haptics.success()
    setMemDraft('')
    setAddingMem(false)
  }

  return (
    <div className="flex flex-col gap-3 pb-4">
      {/* Saved Coach Memories (editable & deletable) */}
      <section aria-label="Saved coach memories" className="health-reference-card flex flex-col gap-2.5 rounded-3xl border border-border-button-default p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <RiSparklingLine aria-hidden="true" className="size-4 text-[#818CF8]" />
            <h2 className="text-xs font-bold uppercase tracking-widest text-text-primary">Saved coach memories</h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAddingMem((v) => !v)}
            className="h-7 rounded-full px-2 text-[11px] font-bold text-text-secondary"
          >
            <RiAddLine data-icon="inline-start" aria-hidden="true" className="size-3.5" />
            Add
          </Button>
        </div>

        {addingMem && (
          <form onSubmit={submitMemory} className="flex items-center gap-2">
            <Input
              autoFocus
              value={memDraft}
              onChange={(e) => setMemDraft(e.target.value)}
              placeholder="e.g. Vegetarian, trains at 9 AM…"
              className="h-9 flex-1 rounded-xl text-caption-1-regular"
            />
            <Button type="submit" size="sm" variant="primary" className="h-9 rounded-xl px-3">Save</Button>
          </form>
        )}

        {memories.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            {memories.map((m) => {
              const kindLabel = MEMORY_KINDS.find((k) => k.id === m.kind)?.label ?? m.kind
              return (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-2 rounded-2xl bg-background-secondary-default/65 px-3 py-2"
                >
                  <div className="min-w-0 flex-1 leading-snug">
                    <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                      {kindLabel}
                    </span>
                    <span className="text-[12.5px] text-text-primary">{m.text}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove memory: ${m.text}`}
                    onClick={() => {
                      haptics.tap()
                      removeMemory(m.id)
                    }}
                    className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-text-secondary transition hover:bg-ink/10 hover:text-text-primary"
                  >
                    <RiCloseLine aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-caption-1-regular text-text-secondary">
            Nothing saved yet. Add diet preferences, lab focuses, or schedule notes so Coach stays personal.
          </p>
        )}
      </section>

      {/* Opt-in Android Phone Screen Time context */}
      <section aria-label="Phone screen time context" className="health-reference-card flex flex-col gap-2 rounded-3xl border border-border-button-default p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <RiSmartphoneLine aria-hidden="true" className="size-4 shrink-0 text-[#38BDF8]" />
            <div className="min-w-0 leading-tight">
              <h2 className="text-xs font-bold uppercase tracking-widest text-text-primary">Phone screen time</h2>
              <p className="mt-0.5 text-[11px] text-text-secondary">
                {stOn ? 'Shared with Coach (in-memory only)' : 'Share app usage & bedtime screen time'}
              </p>
            </div>
          </div>
          <Switch
            checked={stOn}
            aria-label="Share phone screen time with Coach"
            onCheckedChange={(checked) => {
              haptics.select()
              setScreenTimeCtxOn(checked)
              if (checked && stSupported) void refreshScreenTimeContext(data?.sleep ?? [])
            }}
          />
        </div>

        {stOn && (
          <div className="flex flex-col gap-1.5 rounded-2xl bg-background-secondary-default/60 px-3 py-2.5 text-[12px] text-text-secondary">
            {!stSupported ? (
              <span>Available on the Android app with Usage Access enabled.</span>
            ) : stBusy ? (
              <span>Reading Android Usage Access…</span>
            ) : stSnap?.access && stSnap.today ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text-primary">
                    Today: {formatScreenTime(stSnap.today.totalMs)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void refreshScreenTimeContext(data?.sleep ?? [])}
                    className="h-7 gap-1 rounded-full px-2 text-[11px]"
                  >
                    <RiRefreshLine aria-hidden="true" className="size-3.5" />
                    Refresh
                  </Button>
                </div>
                {stTopApps.length > 0 && (
                  <p className="text-[11px] text-text-secondary">
                    Top apps: {stTopApps.map((a) => `${a.label} (${formatScreenTime(a.durationMs)})`).join(', ')}
                  </p>
                )}
                {stSnap.lastNight?.screenOnMs !== null && stSnap.lastNight?.screenOnMs !== undefined && (
                  <p className="text-[11px] text-text-secondary">
                    Hour before sleep: {formatScreenTime(stSnap.lastNight.screenOnMs)}
                  </p>
                )}
              </>
            ) : (
              <span>{stSnap?.error ?? 'Allow Usage Access in Android Settings → Special app access → Usage access.'}</span>
            )}
          </div>
        )}
      </section>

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
        {/* Moved Add photo / Type it in ABOVE table to prevent bottom bar collision */}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" aria-label="Add scale report photo" onClick={() => postCoachRequest({ start: 'scan' })} className={cx(action, 'border border-line')}>
            <RiImageAddLine aria-hidden="true" className="size-4" />Add photo
          </Button>
          <Button variant="secondary" onClick={() => openSheet('scan', { start: 'manual' })} className={cx(action, 'border border-line')}>
            <RiKeyboardLine aria-hidden="true" className="size-4" />Type it in
          </Button>
        </div>
        {body.length ? (
          <div className="health-reference-card overflow-hidden rounded-3xl border border-border-button-default">
            <div aria-hidden="true" className={cx(columns, 'min-h-9 text-caption-1-medium text-text-secondary')}>
              <span>Measurement</span><span>Latest</span>{compare && <span className="text-end">Change</span>}
            </div>
            {body.map(({ metric, label, value, unit, delta, note }) => {
              const lowerIsGood = metric === 'weight' || metric === 'bodyFat' || metric === 'fatMass' || metric === 'visceralFat' || metric === 'subcutaneousFat' || metric === 'bmi'
              const higherIsGood = metric === 'muscleMass' || metric === 'muscleRate' || metric === 'skeletalMuscleMass' || metric === 'bodyWater' || metric === 'bodyScore'
              const deltaColor =
                delta === null || delta === 0
                  ? 'var(--ink-2)'
                  : lowerIsGood
                    ? delta < 0 ? '#10B981' : '#F59E0B'
                    : higherIsGood
                      ? delta > 0 ? '#10B981' : '#F59E0B'
                      : 'var(--ink-2)'
              return (
                <Button key={metric} variant="ghost" onClick={() => { haptics.select(); onMetric(metric) }}
                  aria-label={`${label}: ${value}${unit ? ` ${unit}` : ''}. ${note}. View trend.`}
                  className={cx(columns, 'h-auto min-h-11 whitespace-normal rounded-none border-t border-separator-border py-1 text-body-2-medium text-text-primary tabular-nums outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring')}>
                  <span>{label}</span>
                  <span className="text-end text-body-2-semibold">{value}{unit && <span className="text-caption-1-medium text-text-secondary">{unit === '%' ? '%' : ` ${unit}`}</span>}</span>
                  {compare && (
                    <span className="text-end text-caption-1-medium font-semibold" style={{ color: deltaColor }}>
                      {delta === null ? '–' : delta === 0 ? '0' : `${delta > 0 ? '↑ ' : '↓ '}${Math.abs(delta)}`}
                    </span>
                  )}
                  <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
                </Button>
              )
            })}
          </div>
        ) : (
          <p className="rounded-3xl border border-border-button-default bg-background-primary-default p-4 text-body-2-regular text-text-secondary">
            {bodyDay ? 'Open All scans to see the other measurements in this report.' : 'Add your first scale report to see your measurements here. A second report shows what changed.'}
          </p>
        )}
      </section>
    </div>
  )
}
