/**
 * Body composition: the numbers a smart scale's app gives after a weigh-in (weight, BMI, body fat, muscle, water, bone, BMR, metabolic age,
 * visceral fat and more), kept on the phone by date. The latest scan is laid out flat, as the Sleep page is: the weight large under a wash of
 * light, then plain blocks of lines (composition, weights, metabolism), each with the scale's own word for it and how it moved since the scan
 * before; older scans are listed below. A scan is added by choosing a screenshot of the scale's report (the AI copies the numbers and the person checks them
 * before saving; the screenshot is kept on the phone too) or by typing the numbers in. Opened with `openSheet('scan')`.
 */
import { useState, useSyncExternalStore } from 'react'
import { ChevronDownIcon, ImagesIcon, PencilLineIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BTN, INPUT } from '@/lib/look'
import { cn } from '@/lib/utils'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, dayKey, errText } from '../../core/util'
import { SCAN_FIELDS, addScan, change, cleanValues, fieldOf, fmt, latestScan, onScans, removeScan, restoreScan, scanBefore, scanVersion, scans, toneOfLabel } from '../../data/bodyScan'
import type { BodyScan, ScanKey, ScanValues, Tone } from '../../data/bodyScan'
import { readBodyScan } from '../../data/bodyScanRead'
import type { ScanReading } from '../../data/bodyScanRead'
import { newPhotoId, savePhoto } from '../../data/foodPhotos'
import { chatKey, photoToJpeg } from '../../data/gemini'
import { KeyBox } from '../food/KeyBox'
import { onDeviceOcrSupported } from '../../../native/onDeviceOcr'
import { aiError, keyRefused } from '../food/aiError'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { DetailBlock } from '../kit/detail'
import { RaysBackdrop } from '../kit/RaysBackdrop'
import { usePhoto } from '../usePhoto'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

/** The colour of the dot beside the scale's word for a number. The word is always written out, so the colour only backs it up. */
const TONE_DOT: Record<Tone, string> = { good: 'var(--pin-good)', watch: 'var(--pin-watch)', bad: 'var(--critical)', note: 'var(--h-body)' }

/** The lines of the page, in blocks: which numbers go under which title, in order, and the icon of each. */
const BLOCKS: { title: string; keys: ScanKey[] }[] = [
  { title: 'Composition', keys: ['bodyFat', 'muscleRate', 'bodyWater', 'visceralFat', 'subcutaneousFat', 'bmi'] },
  { title: 'Weights', keys: ['fatMass', 'muscleMass', 'skeletalMuscleMass', 'fatFreeWeight', 'waterWeight', 'boneMass', 'proteinMass', 'idealWeight'] },
  { title: 'Metabolism', keys: ['bmr', 'metabolicAge', 'bodyScore'] },
]
const ICON: Record<ScanKey, IconName> = {
  weight: 'scale', bmi: 'gauge', bodyFat: 'percent', muscleRate: 'dumbbell', bodyWater: 'droplet', boneMass: 'shield', bmr: 'flame', metabolicAge: 'timer',
  visceralFat: 'flame', subcutaneousFat: 'flame', proteinMass: 'meat', muscleMass: 'dumbbell', fatFreeWeight: 'scale', skeletalMuscleMass: 'dumbbell',
  idealWeight: 'ruler', waterWeight: 'droplet', fatMass: 'scale', bodyScore: 'medal',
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

/** The scale's own word for a number, with a dot of its tone in front. */
function Word({ label }: { label: string }) {
  const tone = toneOfLabel(label)
  return (
    <span className="inline-flex items-center gap-1.5">
      {tone && <i aria-hidden="true" className="block size-2 rounded-full" style={{ background: TONE_DOT[tone] }} />}
      {label}
    </span>
  )
}

/** One number: its icon, its name, the scale's word and how it moved under the name, and the figure on the right. */
function ScanLine({ scan, before, k }: { scan: BodyScan; before: BodyScan | null; k: ScanKey }) {
  const f = fieldOf(k)
  const v = scan.values[k] as number
  const label = scan.labels?.[k]
  const moved = change(scan, before, k)
  return (
    <div role="group" aria-label={`${f.label}: ${fmt(k, v)} ${f.unit}${label ? `, ${label.toLowerCase()}` : ''}`} className="flex min-h-14 items-center gap-4 py-2.5">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name={ICON[k]} size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[1.0625rem] font-medium leading-snug text-ink">{f.label}</p>
        {(label || moved !== null) && (
          <p className="flex flex-wrap items-center gap-x-3 text-[0.9375rem] leading-snug text-ink-2">
            {label && <Word label={label} />}
            <Delta now={scan} before={before} k={k} />
          </p>
        )}
      </div>
      <span className="num shrink-0 text-base text-ink-2">{`${fmt(k, v)}${f.unit ? ` ${f.unit}` : ''}`}</span>
    </div>
  )
}

/** A line with a plain value, for what the report says in words (the obesity level and grade). */
function WordLine({ title, value }: { title: string; value: string }) {
  return (
    <div role="group" aria-label={`${title}: ${value}`} className="flex min-h-14 items-center gap-4 py-2.5">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name="info" size={24} />
      </span>
      <p className="min-w-0 flex-1 text-[1.0625rem] font-medium leading-snug text-ink">{title}</p>
      <span className="shrink-0 text-base text-ink-2">{value}</span>
    </div>
  )
}

/** The latest (or picked) scan: the weight large in the middle, then the blocks of numbers. A block with no number in it is left out. */
function ScanBody({ scan }: { scan: BodyScan }) {
  const before = scanBefore(scan)
  const w = scan.values.weight
  const wl = scan.labels?.weight
  return (
    <>
      {w !== undefined && (
        <div role="group" aria-label={`Body weight: ${fmt('weight', w)} kg${wl ? `, ${wl.toLowerCase()}` : ''}`} className="my-8 text-center">
          <b className="num block text-[3.25rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-body)]">
            {fmt('weight', w)}
            <span className="ml-1.5 text-xl font-normal text-ink-2">kg</span>
          </b>
          <p className="mt-2 flex flex-wrap items-center justify-center gap-x-3 text-[0.9375rem] text-ink-2">
            <span>Body weight</span>
            {wl && <Word label={wl} />}
            <Delta now={scan} before={before} k="weight" />
          </p>
        </div>
      )}
      {BLOCKS.map((b) => {
        const keys = b.keys.filter((k) => scan.values[k] !== undefined)
        if (!keys.length) return null
        return (
          <DetailBlock key={b.title} title={b.title} className={w !== undefined || b !== BLOCKS[0] ? 'mt-9' : 'mt-6'}>
            <div className="mt-2">
              {keys.map((k) => (
                <ScanLine key={k} scan={scan} before={before} k={k} />
              ))}
            </div>
          </DetailBlock>
        )
      })}
      {(scan.obesityLevel || scan.obesityGrade) && (
        <DetailBlock title="The report says" className="mt-9">
          <div className="mt-2">
            {scan.obesityLevel && <WordLine title="Obesity level" value={scan.obesityLevel} />}
            {scan.obesityGrade && <WordLine title="Obesity grade" value={scan.obesityGrade} />}
          </div>
        </DetailBlock>
      )}
    </>
  )
}

function Shot({ id }: { id: string }) {
  const src = usePhoto(id, 'full')
  if (!src) return null
  return (
    <Collapsible className="mt-3">
      <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between rounded-2xl text-[1.0625rem] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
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
    <div className="flex flex-col gap-3">
      <div>
        <h4 className="text-[1.375rem] font-medium leading-tight text-ink">{heading}</h4>
      </div>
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
    </div>
  )
}

export default function ScanSheet({ onClose, props }: SheetViewProps) {
  useScans()
  const all = scans()
  const [picked, setPicked] = useState<string | null>(null)
  const shown = (picked && all.find((s) => s.id === picked)) || latestScan()
  const [draft, setDraft] = useState<{ reading: ScanReading; photo?: string; source: BodyScan['source'] } | null>(
    props.start === 'manual' ? { reading: { values: {}, labels: {} }, source: 'typed' } : null,
  )
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [needKey, setNeedKey] = useState(false)

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (!DEMO && !onDeviceOcrSupported() && !chatKey()) return setNeedKey(true)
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
      <div className="pb-10">
        {draft ? (
          <ScanForm key={JSON.stringify(draft.reading.values)} heading={draft.source === 'screenshot' ? 'Check what was read' : 'Type in your scan'} initial={draft.reading} photo={draft.photo} onSave={commit} onCancel={() => setDraft(null)} />
        ) : (
          <>
            {shown ? (
              <section aria-label="Scan" className="relative isolate pt-4">
                <div className="absolute -inset-x-5 -top-6 -z-10 h-80">
                  <RaysBackdrop color="#0f8f9d" darkColor="#3cc3d1" strength={1} className="size-full" />
                </div>
                <h2 className="text-[1.375rem] font-medium leading-tight text-ink">{shown.id === latestScan()?.id ? 'Latest scan' : 'Scan'}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-ink-2">
                  <HealthIcon name="scale" size={16} />
                  <span>{dayText(shown.day)}</span>
                </p>
                {shown.about?.age !== undefined && <p className="mt-0.5 text-[0.9375rem] text-ink-2">{`Age ${shown.about.age}${shown.about.gender ? ` · ${shown.about.gender}` : ''}${shown.about.height ? ` · ${shown.about.height} ft` : ''}`}</p>}
                <ScanBody scan={shown} />
                {shown.photo && <Shot id={shown.photo} />}
                <p className="mt-6 text-[0.9375rem] leading-snug text-ink-2">These are the numbers your scale gave. They are estimates from body impedance, not a medical measurement.</p>
              </section>
            ) : (
              <section aria-label="No scans" className="relative isolate pt-4">
                <div className="absolute -inset-x-5 -top-6 -z-10 h-80">
                  <RaysBackdrop color="#0f8f9d" darkColor="#3cc3d1" strength={1} className="size-full" />
                </div>
                <h2 className="text-[1.375rem] font-medium leading-tight text-ink">No body scans yet</h2>
                <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2">Keep what your smart scale shows after a weigh-in: body fat, muscle, water, bone, BMR, metabolic age and more. Add the first one below.</p>
              </section>
            )}

            <DetailBlock title="Add a scan" className="mt-10">
              <div className="mt-3 flex flex-col gap-3">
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
                <p role="status" className="min-h-5 text-[0.9375rem] leading-snug text-ink-2">
                  {msg || 'Take a screenshot of the report in your scale’s app and choose it here. The AI copies the numbers, you check them, and the screenshot stays on this phone.'}
                </p>
              </div>
            </DetailBlock>

            {all.length > 0 && (
              <DetailBlock title="Earlier scans" className="mt-10">
                <div className="mt-2">
                  {all.map((s) => (
                    <div key={s.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Open the scan of ${dayText(s.day)}`}
                        aria-pressed={shown?.id === s.id}
                        onClick={() => {
                          haptics.select()
                          setPicked(s.id)
                        }}
                        className="flex min-h-14 min-w-0 flex-1 items-center gap-4 rounded-2xl py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      >
                        <span aria-hidden="true" className="flex w-7 shrink-0 justify-center" style={{ color: shown?.id === s.id ? 'var(--h-body)' : 'var(--ink-2)' }}>
                          <HealthIcon name={shown?.id === s.id ? 'check' : 'scale'} size={24} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate text-[1.0625rem] font-medium text-ink">{dayText(s.day)}</b>
                          <small className="text-[0.9375rem] text-ink-2">{[s.values.bodyFat !== undefined && `Fat ${fmt('bodyFat', s.values.bodyFat)}%`, s.values.bodyScore !== undefined && `Score ${fmt('bodyScore', s.values.bodyScore)}`].filter(Boolean).join(' · ') || 'Scan'}</small>
                        </span>
                        {s.values.weight !== undefined && <span className="num shrink-0 text-base text-ink-2">{`${fmt('weight', s.values.weight)} kg`}</span>}
                      </button>
                      <button type="button" aria-label={`Delete the scan of ${dayText(s.day)}`} onClick={() => drop(s)} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:bg-surface-2">
                        <XIcon aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </DetailBlock>
            )}
          </>
        )}
      </div>
    </HSheet>
  )
}
