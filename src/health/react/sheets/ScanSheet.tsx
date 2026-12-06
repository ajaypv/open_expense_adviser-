/**
 * Body composition: the numbers a smart scale's app gives after a weigh-in (weight, BMI, body fat, muscle, water, bone, BMR, metabolic age,
 * visceral fat and more), kept on the phone by date. The latest scan is shown as tiles, with how each number moved since the scan before; older
 * scans are listed below. A scan is added by choosing a screenshot of the scale's report (the AI copies the numbers and the person checks them
 * before saving; the screenshot is kept on the phone too) or by typing the numbers in. Opened with `openSheet('scan')`.
 */
import { useState, useSyncExternalStore } from 'react'
import { ChevronDownIcon, ImagesIcon, PencilLineIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BTN, CARD, INPUT, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, dayKey, errText } from '../../core/util'
import { SCAN_FIELDS, addScan, change, cleanValues, fmt, latestScan, onScans, removeScan, restoreScan, scanBefore, scanVersion, scans, toneOfLabel } from '../../data/bodyScan'
import type { BodyScan, ScanKey, ScanValues, Tone } from '../../data/bodyScan'
import { readBodyScan } from '../../data/bodyScanRead'
import type { ScanReading } from '../../data/bodyScanRead'
import { newPhotoId, savePhoto } from '../../data/foodPhotos'
import { chatKey, photoToJpeg } from '../../data/gemini'
import { KeyBox } from '../food/KeyBox'
import { aiError, keyRefused } from '../food/aiError'
import { usePhoto } from '../usePhoto'
import { HSection, HSheet } from '../ui'
import type { SheetViewProps } from './index'

const TONE_CLASS: Record<Tone, string> = {
  good: 'bg-emerald-700 text-white',
  watch: 'bg-orange-700 text-white',
  bad: 'bg-red-700 text-white',
  note: 'bg-sky-700 text-white',
}

const dayText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

function useScans() {
  return useSyncExternalStore(onScans, scanVersion)
}

/** How a number moved since the scan before: an arrow and the amount, in words for a screen reader. No colour: up is not always bad or good. */
function Delta({ now, before, k }: { now: BodyScan; before: BodyScan | null; k: ScanKey }) {
  const d = change(now, before, k)
  if (d === null) return null
  if (d === 0) return <small className="text-xs text-ink-2">No change</small>
  const f = SCAN_FIELDS.find((x) => x.key === k)!
  const amount = Math.abs(d).toLocaleString('en-US', { minimumFractionDigits: f.dp, maximumFractionDigits: f.dp })
  return (
    <small className="text-xs tabular-nums text-ink-2">
      <span aria-hidden="true">{d > 0 ? '▲' : '▼'} </span>
      <span className="sr-only">{d > 0 ? 'Up ' : 'Down '}</span>
      {amount}
      <span className="sr-only"> since the scan before</span>
    </small>
  )
}

function Tiles({ scan }: { scan: BodyScan }) {
  const before = scanBefore(scan)
  const has = SCAN_FIELDS.filter((f) => scan.values[f.key] !== undefined)
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {has.map((f) => {
        const label = scan.labels?.[f.key]
        const tone = toneOfLabel(label)
        return (
          <div key={f.key} className="flex min-h-24 flex-col gap-1 rounded-2xl bg-surface-2 p-3" aria-label={`${f.label}: ${fmt(f.key, scan.values[f.key] as number)} ${f.unit}${label ? `, ${label.toLowerCase()}` : ''}`} role="group">
            <span className="text-sm text-ink-2">{f.label}</span>
            <b className="text-xl font-bold tabular-nums text-ink">
              {fmt(f.key, scan.values[f.key] as number)}
              {f.unit && <span className="ml-1 text-sm font-medium text-ink-2">{f.unit}</span>}
            </b>
            {label && tone && <Badge className={cn('w-fit rounded-md text-xs font-semibold', TONE_CLASS[tone])}>{label}</Badge>}
            <Delta now={scan} before={before} k={f.key} />
          </div>
        )
      })}
      {scan.obesityLevel && (
        <div className="flex min-h-24 flex-col gap-1 rounded-2xl bg-surface-2 p-3" role="group" aria-label={`Obesity level: ${scan.obesityLevel}`}>
          <span className="text-sm text-ink-2">Obesity level</span>
          <b className="text-xl font-bold text-ink">{scan.obesityLevel}</b>
        </div>
      )}
      {scan.obesityGrade && (
        <div className="flex min-h-24 flex-col gap-1 rounded-2xl bg-surface-2 p-3" role="group" aria-label={`Obesity grade: ${scan.obesityGrade}`}>
          <span className="text-sm text-ink-2">Obesity grade</span>
          <b className="text-xl font-bold text-ink">{scan.obesityGrade}</b>
        </div>
      )}
    </div>
  )
}

function Shot({ id }: { id: string }) {
  const src = usePhoto(id, 'full')
  if (!src) return null
  return (
    <Collapsible className="mt-3">
      <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between rounded-full bg-surface-2 px-4 text-sm font-semibold text-ink">
        Your screenshot
        <ChevronDownIcon aria-hidden="true" className="size-4 transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <img src={src} alt="Screenshot of the scale's report" className="mt-2 max-h-[28rem] w-full rounded-2xl object-contain" />
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The numbers as boxes, to check what was read from a screenshot or to type a scan in. */
function ScanForm({ initial, photo, onSave, onCancel, heading }: { initial: ScanReading; /** The screenshot the numbers were read from, shown so they can be compared with it. */ photo?: string; onSave: (r: ScanReading) => void; onCancel: () => void; heading: string }) {
  const [day, setDay] = useState(initial.day ?? dayKey(new Date()))
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(SCAN_FIELDS.map((f) => [f.key, initial.values[f.key] === undefined ? '' : String(initial.values[f.key])])))
  const [error, setError] = useState('')

  function save() {
    const values: ScanValues = cleanValues(vals)
    const given = SCAN_FIELDS.filter((f) => vals[f.key].trim() !== '').length
    if (given === 0) return setError('Enter at least one number.')
    if (Object.keys(values).length < given) return setError('A number looks wrong. Check the ones with a unit that is out of range.')
    if (!day) return setError('Pick the day of the weigh-in.')
    setError('')
    onSave({ ...initial, values, day })
  }

  return (
    <Card className={CARD}>
      <CardContent className="flex flex-col gap-3">
        <h3 className="font-semibold text-ink">{heading}</h3>
        {photo && (
          <>
            <p className="text-sm text-ink-2">The AI can make mistakes. Check each number against your screenshot before saving.</p>
            <img src={photo} alt="Your screenshot, to check the numbers against" className="max-h-72 w-full rounded-2xl bg-surface-2 object-contain" />
          </>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="scan-day" className="text-sm font-medium text-ink-2">
            Day
          </Label>
          <Input id="scan-day" type="date" max={dayKey(new Date())} value={day} onChange={(e) => setDay(e.target.value)} className={INPUT} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {SCAN_FIELDS.map((f) => (
            <div key={f.key} className="flex flex-col gap-1.5">
              <Label htmlFor={`scan-${f.key}`} className="text-sm font-medium text-ink-2">
                {f.unit ? `${f.label} (${f.unit})` : f.label}
              </Label>
              <Input id={`scan-${f.key}`} type="number" inputMode="decimal" step="any" min={0} value={vals[f.key]} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} className={INPUT} />
            </div>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-critical">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button className={BTN} onClick={save}>
            Save scan
          </Button>
          <Button variant="secondary" className={BTN} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export default function ScanSheet({ onClose }: SheetViewProps) {
  useScans()
  const all = scans()
  const [picked, setPicked] = useState<string | null>(null)
  const shown = (picked && all.find((s) => s.id === picked)) || latestScan()
  const [draft, setDraft] = useState<{ reading: ScanReading; photo?: string; source: BodyScan['source'] } | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [needKey, setNeedKey] = useState(false)

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (!DEMO && !chatKey()) return setNeedKey(true)
    setBusy(true)
    setMsg('Reading your report…')
    try {
      // A report is a tall, small-print picture, so it is kept larger than a meal photo.
      const packed = await photoToJpeg(file, 2400, 0.85)
      const reading = await readBodyScan(packed.base64)
      setDraft({ reading, photo: packed.dataUrl, source: 'screenshot' })
      setMsg('')
      haptics.success()
    } catch (e) {
      setMsg(aiError(e) || errText(e))
      if (keyRefused(e)) setNeedKey(true)
    } finally {
      setBusy(false)
    }
  }

  function commit(r: ScanReading) {
    const picture = draft?.photo ? newPhotoId() : undefined
    if (picture && draft?.photo) void savePhoto(picture, draft.photo)
    const s = addScan({ day: r.day ?? dayKey(new Date()), values: r.values, labels: r.labels, obesityLevel: r.obesityLevel, obesityGrade: r.obesityGrade, about: r.about, photo: picture, source: draft?.source ?? 'typed' })
    setDraft(null)
    setPicked(s.id)
    haptics.success()
    requestRefresh()
    toast('Body scan saved')
  }

  function drop(s: BodyScan) {
    haptics.tap()
    removeScan(s.id)
    if (picked === s.id) setPicked(null)
    requestRefresh()
    toast('Scan deleted', { label: 'Undo', run: () => { restoreScan(s); requestRefresh() } })
  }

  const pick = 'flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground active:opacity-80 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink'

  return (
    <HSheet open onClose={onClose} title="Body composition" variant="page">
      <div className="flex flex-col gap-4 pb-10">
        {draft ? (
          <ScanForm key={JSON.stringify(draft.reading.values)} heading={draft.source === 'screenshot' ? 'Check what was read' : 'Type in your scan'} initial={draft.reading} photo={draft.photo} onSave={commit} onCancel={() => setDraft(null)} />
        ) : (
          <>
            {shown ? (
              <Card className={CARD}>
                <CardContent>
                  <div className="mb-3 flex items-baseline justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-ink">{shown.id === latestScan()?.id ? 'Latest scan' : 'Scan'}</h2>
                      <p className="text-sm text-ink-2">{dayText(shown.day)}</p>
                    </div>
                    {shown.about?.age !== undefined && <p className="text-right text-sm text-ink-2">{`Age ${shown.about.age}${shown.about.gender ? ` · ${shown.about.gender}` : ''}${shown.about.height ? ` · ${shown.about.height} ft` : ''}`}</p>}
                  </div>
                  <Tiles scan={shown} />
                  {shown.photo && <Shot id={shown.photo} />}
                  <p className="mt-3 text-sm text-ink-2">These are the numbers your scale gave. They are estimates from body impedance, not a medical measurement.</p>
                </CardContent>
              </Card>
            ) : (
              <Card className={CARD}>
                <CardContent>
                  <h2 className="text-lg font-semibold text-ink">No body scans yet</h2>
                  <p className="mt-1 text-ink-2">Keep what your smart scale shows after a weigh-in: body fat, muscle, water, bone, BMR, metabolic age and more. Add the first one below.</p>
                </CardContent>
              </Card>
            )}

            <HSection title="Add a scan">
              <Card className={CARD}>
                <CardContent className="flex flex-col gap-3">
                  {needKey && (
                    <KeyBox chat lead="Reading a screenshot needs your AI key (a Gemini key, or a Vercel AI Gateway key that starts with vck_). It is saved only on this phone, and the screenshot is sent to the AI to read." onSaved={() => { setNeedKey(false); setMsg('Key saved. Choose the screenshot again.') }} />
                  )}
                  <div className="flex flex-wrap gap-2">
                    <label className={cn(pick, busy && 'pointer-events-none opacity-60')}>
                      <ImagesIcon aria-hidden="true" className="size-4" />
                      Read a screenshot
                      <input type="file" accept="image/*" aria-label="Choose a screenshot of the report" className="sr-only" disabled={busy} onChange={(e) => void onFile(e.currentTarget)} />
                    </label>
                    <Button variant="secondary" className={cn(BTN, 'flex-1')} onClick={() => setDraft({ reading: { values: {}, labels: {} }, source: 'typed' })}>
                      <PencilLineIcon aria-hidden="true" />
                      Type it in
                    </Button>
                  </div>
                  <p role="status" className="min-h-5 text-sm text-ink-2">
                    {msg || 'Take a screenshot of the report in your scale’s app and choose it here. The AI copies the numbers, you check them, and the screenshot stays on this phone.'}
                  </p>
                </CardContent>
              </Card>
            </HSection>

            {all.length > 0 && (
              <HSection title="Earlier scans">
                <div className="flex flex-col gap-2">
                  {all.map((s) => (
                    <Card key={s.id} className={cn(SOFT_CARD, 'py-0', shown?.id === s.id && 'shadow-[0_0_0_2px_var(--ink)]')}>
                      <CardContent className="flex items-center gap-1 px-1 py-1">
                        <button type="button" aria-label={`Open the scan of ${dayText(s.day)}`} aria-pressed={shown?.id === s.id} onClick={() => { haptics.select(); setPicked(s.id) }} className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl px-3 text-left active:bg-surface">
                          <span className="min-w-0">
                            <b className="block truncate font-semibold text-ink">{dayText(s.day)}</b>
                            <small className="text-sm text-ink-2">{[s.values.bodyFat !== undefined && `Fat ${fmt('bodyFat', s.values.bodyFat)}%`, s.values.bodyScore !== undefined && `Score ${fmt('bodyScore', s.values.bodyScore)}`].filter(Boolean).join(' · ') || 'Scan'}</small>
                          </span>
                          {s.values.weight !== undefined && <span className="shrink-0 font-semibold tabular-nums text-ink">{`${fmt('weight', s.values.weight)} kg`}</span>}
                        </button>
                        <button type="button" aria-label={`Delete the scan of ${dayText(s.day)}`} onClick={() => drop(s)} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 active:bg-surface">
                          <XIcon aria-hidden="true" className="size-4" />
                        </button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </HSection>
            )}
          </>
        )}
      </div>
    </HSheet>
  )
}
