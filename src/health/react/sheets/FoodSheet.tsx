/**
 * The food page: today's calories against the goal, adding a meal (from a photo, from words, or typed in), water, the pictures of recent
 * meals, and the meals that were logged, by day. A photo can be taken, or chosen from the gallery (a screenshot too), and is kept on the phone
 * with the meal. Calories from a photo or from words are estimated by Google Gemini with the person's own key; the numbers can be changed
 * before the meal is added. Opened with `openSheet('food')`, or `openSheet('food', { mode: 'search' | 'manual' | 'photo' })`.
 */
import { useEffect, useReducer, useRef, useState } from 'react'
import { CameraIcon, ImagesIcon, MessageCircleIcon, SparklesIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BTN, CARD, INPUT, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, DAY, errText, r0, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { scanPhotoIds } from '../../data/bodyScan'
import { newPhotoId, prunePhotos, savePhoto } from '../../data/foodPhotos'
import { apiKey, demoEstimate, estimateFromPhoto, estimateFromSearch, photoToJpeg } from '../../data/gemini'
import type { FoodEstimate } from '../../data/gemini'
import { calorieGoal } from '../../data/goals'
import { HealthIcon } from '../../ui/HealthIcon'
import { EntryForm, type EntryValues } from '../food/EntryForm'
import { KeyBox } from '../food/KeyBox'
import { MealLog } from '../food/MealLog'
import { PhotoDiary } from '../food/PhotoDiary'
import { WaterControl } from '../food/WaterControl'
import { aiError, keyRefused } from '../food/aiError'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HSection, HSheet } from '../ui'
import type { SheetViewProps } from './index'

type Mode = 'photo' | 'search' | 'manual'

const PLACEHOLDER: Record<Mode, string> = {
  photo: 'Optional note, e.g. 2 rotis and dal',
  search: 'What did you eat? For example: 2 dosa with sambar',
  manual: '',
}

const SETTINGS_NOTE =
  'Calories are estimated by Google Gemini with your own free API key from aistudio.google.com/apikey, saved only on this phone. On the free plan Google may use what you send, including photos, to improve its products, and people may read it, so avoid photos of other people or anything private. Estimates are approximate. Photos of your meals are kept only on this phone.'

const MACROS = [
  { key: 'protein', name: 'Protein', tone: '#e0523f' },
  { key: 'carbs', name: 'Carbs', tone: '#d9730d' },
  { key: 'fat', name: 'Fat', tone: '#3b82c4' },
] as const

/** Today in one glance: calories against the goal as a bar, what is left, and the three macros. */
function TodayCard() {
  const today = useToday()
  const goal = calorieGoal()
  const from = startOfDay(today).getTime()
  const list = Food.inRange(from, from + DAY - 1)
  const t = Food.totalsOf(list)
  const left = goal - t.kcal
  return (
    <Card className={CARD}>
      <CardContent>
        <div className="flex items-center gap-2 text-ink-2">
          <span aria-hidden="true" className="flex" style={{ color: 'var(--h-nutrition)' }}>
            <HealthIcon name="food" size={18} />
          </span>
          <span className="text-sm font-medium">Calories logged today</span>
        </div>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
          <b className="type-greeting tabular-nums">{r0(t.kcal)}</b>
          <span className="text-ink-2">{`kcal of ${r0(goal)}`}</span>
        </p>
        <Progress
          value={Math.min(100, (t.kcal / goal) * 100)}
          aria-label="Calories against the daily goal"
          className="mt-2 h-2 bg-surface-2 *:data-[slot=progress-indicator]:bg-[var(--h-nutrition)]"
        />
        <p className="mt-2 text-sm text-ink-2">
          {list.length ? (left >= 0 ? `${r0(left)} kcal left for today` : `${r0(-left)} kcal over the goal`) : 'Nothing logged yet today'}
        </p>
        {list.length > 0 && (
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {MACROS.map((m) => (
              <div key={m.key} className="rounded-2xl bg-surface-2 p-2.5">
                <dd className="font-semibold tabular-nums text-ink">{`${r0(t[m.key])} g`}</dd>
                <dt className="flex items-center justify-center gap-1.5 text-sm text-ink-2">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: m.tone }} />
                  {m.name}
                </dt>
              </div>
            ))}
          </dl>
        )}
      </CardContent>
    </Card>
  )
}

function Estimate({ est, photo, onAdd, onAdjust }: { est: FoodEstimate; photo: string | null; onAdd: (v: EntryValues) => void; onAdjust: () => void }) {
  return (
    <Card className={SOFT_CARD} aria-label="Estimate">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          {photo && <img src={photo} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />}
          <div className="min-w-0 flex-1">
            <b className="block font-semibold text-ink">{est.name}</b>
            <Badge variant="secondary" className="mt-1 rounded-full text-xs">{`${est.confidence} confidence`}</Badge>
          </div>
        </div>
        {est.items.length > 0 && (
          <ul className="divide-y divide-line rounded-2xl bg-surface px-3">
            {est.items.map((i, k) => (
              <li key={`${i.name}-${k}`} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <b className="block font-semibold text-ink">{i.name}</b>
                  <small className="text-sm text-ink-2">{[i.portion, `P ${r0(i.protein)} · C ${r0(i.carbs)} · F ${r0(i.fat)} g`].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{`${r0(i.calories)} kcal`}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-ink-2">{`Confidence: ${est.confidence}.${est.notes ? ` ${est.notes}` : ''} You can edit the numbers before adding.`}</p>
        {est.sources.length > 0 && (
          <p className="text-sm text-ink-2">
            Sources:{' '}
            {est.sources.slice(0, 4).map((s, i) => (
              <span key={s.uri}>
                {i > 0 && ', '}
                <a href={s.uri} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  {s.title.slice(0, 40)}
                </a>
              </span>
            ))}
          </p>
        )}
        <EntryForm
          key={`${est.name}-${est.calories}`}
          idPrefix="est"
          initial={{ name: est.name, kcal: Math.round(est.calories), protein: Math.round(est.protein), carbs: Math.round(est.carbs), fat: Math.round(est.fat) }}
          submitLabel="Add to my food log"
          onSubmit={onAdd}
        >
          {est.items.length > 0 && (
            <Button type="button" variant="secondary" className={BTN} onClick={onAdjust}>
              Adjust ingredients
            </Button>
          )}
        </EntryForm>
      </CardContent>
    </Card>
  )
}

/** A big, plain button that is a file chooser underneath (a label around the hidden input, so it works with a tap and with a keyboard). */
function PickTile({ icon, label, hint, capture, onFile }: { icon: React.ReactNode; label: string; hint: string; capture?: boolean; onFile: (input: HTMLInputElement) => void }) {
  return (
    <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl bg-surface-2 p-3 text-center text-ink active:opacity-80 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink">
      <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-surface">
        {icon}
      </span>
      <b className="font-semibold">{label}</b>
      <small className="text-sm text-ink-2">{hint}</small>
      <input type="file" aria-label={label} accept="image/*" {...(capture ? { capture: 'environment' as const } : {})} className="sr-only" onChange={(e) => onFile(e.currentTarget)} />
    </label>
  )
}

export default function FoodSheet({ onClose, props }: SheetViewProps) {
  const { openSheet } = useHealthUi()
  const today = useToday()
  useHealth()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [mode, setModeState] = useState<Mode>(props.mode === 'search' || props.mode === 'manual' ? props.mode : 'photo')
  const [hasKey, setHasKey] = useState(() => !!apiKey.get())
  const [changeKey, setChangeKey] = useState(false)
  const [photo, setPhoto] = useState<{ base64: string; dataUrl: string } | null>(null)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [estimate, setEstimate] = useState<FoodEstimate | null>(null)
  const [formKey, setFormKey] = useState(0)
  const run = useRef(0)

  // Pictures of meals that were deleted are cleaned away (the ones kept for a while, so Undo still has its picture). Screenshots of body scans are kept.
  useEffect(() => {
    void prunePhotos(new Set([...Food.photoIds(), ...scanPhotoIds()]))
  }, [])

  const needKey = mode !== 'manual' && (changeKey || (!DEMO && !hasKey))

  function setMode(m: Mode) {
    if (m === mode) return
    setModeState(m)
    setMsg('')
    setEstimate(null)
    run.current++
    setBusy(false)
  }

  async function onPhoto(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setMsg('Preparing photo…')
    try {
      const packed = await photoToJpeg(file)
      setPhoto({ base64: packed.base64, dataUrl: packed.dataUrl })
      setEstimate(null)
      setMsg('Add a note if you like, then tap Estimate.')
    } catch (e) {
      setPhoto(null)
      setMsg(errText(e))
    }
  }

  function dropPhoto() {
    haptics.tap()
    run.current++
    setBusy(false)
    setPhoto(null)
    setEstimate(null)
    setMsg('')
  }

  async function estimateNow() {
    const text = note.trim()
    if (mode === 'photo' && !photo) {
      setMsg('Take or choose a photo first.')
      return
    }
    if (mode === 'search' && !text) {
      setMsg('Type what you ate first.')
      return
    }
    const key = apiKey.get()
    if (!DEMO && !key) {
      setChangeKey(true)
      return
    }
    const mine = ++run.current
    setBusy(true)
    setMsg(mode === 'photo' ? 'Looking at your food…' : 'Searching the web…')
    setEstimate(null)
    try {
      const est = DEMO ? await demoEstimate(mode === 'search', text) : mode === 'photo' ? await estimateFromPhoto(key, photo!.base64, text) : await estimateFromSearch(key, text)
      if (mine !== run.current) return
      setEstimate(est)
      setMsg('')
      haptics.success()
    } catch (e) {
      if (mine !== run.current) return
      setMsg(aiError(e))
      if (keyRefused(e)) setChangeKey(true)
    } finally {
      if (mine === run.current) setBusy(false)
    }
  }

  function add(v: EntryValues) {
    // The picture is kept on the phone with the meal, so it can be looked at later.
    const picture = mode === 'photo' && photo ? newPhotoId() : undefined
    if (picture && photo) void savePhoto(picture, photo.dataUrl)
    Food.addFood({
      at: Date.now(),
      name: v.name,
      kcal: v.kcal,
      protein: v.protein,
      carbs: v.carbs,
      fat: v.fat,
      source: mode,
      confidence: estimate?.confidence,
      ...(picture ? { photo: picture } : {}),
    })
    setEstimate(null)
    setPhoto(null)
    setNote('')
    setMsg('')
    setFormKey((n) => n + 1)
    requestRefresh()
    redraw()
    haptics.success()
    toast('Added to your food log')
  }

  const reopen = (extra: Record<string, unknown> = {}) => openSheet('meal', { from: 'food', ...extra })

  return (
    <HSheet open onClose={onClose} title="Food" variant="page">
      <div className="flex flex-col gap-4 pb-10">
        <TodayCard />

        <HSection title="Add a meal">
          <Card className={CARD}>
            <CardContent className="flex flex-col gap-3">
              <Button type="button" variant="secondary" className={cn(BTN, 'w-full')} onClick={() => openSheet('chat', { start: 'type' })}>
                <MessageCircleIcon aria-hidden="true" />
                Tell the Coach what you ate
              </Button>
              <p className="-mt-1 text-sm text-ink-2">Write it the way you would say it, like “two eggs and toast”. The Coach works out the calories and you check them before saving.</p>

              <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
                <TabsList aria-label="How to add" className="grid h-12 w-full grid-cols-3 rounded-full bg-surface-2 p-1">
                  {(
                    [
                      ['photo', 'Photo'],
                      ['search', 'Describe'],
                      ['manual', 'Type it in'],
                    ] as const
                  ).map(([id, label]) => (
                    <TabsTrigger key={id} value={id} className="h-full rounded-full text-base font-semibold text-ink-2 data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-[0_0_0_1px_var(--ring)]">
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              {needKey ? (
                <KeyBox
                  withModel
                  lead="Calories are estimated by Google Gemini. Paste a free API key from aistudio.google.com/apikey. It is saved only on this phone. Photos and text you add are sent to Google."
                  onSaved={() => {
                    setHasKey(true)
                    setChangeKey(false)
                    setMsg('Key saved. Now add a photo or description.')
                  }}
                />
              ) : mode === 'manual' ? (
                <EntryForm key={formKey} idPrefix="manual" submitLabel="Add to my food log" onSubmit={add} />
              ) : (
                <>
                  {mode === 'photo' &&
                    (photo ? (
                      <div className="relative">
                        <img src={photo.dataUrl} alt="Photo of your food" className="max-h-64 w-full rounded-2xl object-cover" />
                        <Button type="button" size="icon" variant="secondary" aria-label="Remove photo" onClick={dropPhoto} className="absolute right-2 top-2 size-11 rounded-full">
                          <XIcon aria-hidden="true" />
                        </Button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <PickTile icon={<CameraIcon className="size-5" />} label="Take photo" hint="Use the camera" capture onFile={(i) => void onPhoto(i)} />
                        <PickTile icon={<ImagesIcon className="size-5" />} label="Choose photo" hint="Gallery or screenshot" onFile={(i) => void onPhoto(i)} />
                      </div>
                    ))}
                  <Input
                    type="text"
                    autoComplete="off"
                    aria-label="Description"
                    placeholder={PLACEHOLDER[mode]}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && mode === 'search') void estimateNow()
                    }}
                    className={INPUT}
                  />
                  <Button className={BTN} onClick={() => void estimateNow()} disabled={busy}>
                    {mode === 'photo' ? <CameraIcon aria-hidden="true" /> : <SparklesIcon aria-hidden="true" />}
                    {mode === 'photo' ? 'Estimate from photo' : 'Estimate calories'}
                  </Button>
                </>
              )}

              <p role="status" className="min-h-5 text-sm text-ink-2">
                {msg}
              </p>
              {!needKey && estimate && mode !== 'manual' && (
                <Estimate est={estimate} photo={mode === 'photo' ? (photo?.dataUrl ?? null) : null} onAdd={add} onAdjust={() => reopen({ estimate, photo: mode === 'photo' ? photo?.dataUrl : undefined })} />
              )}
            </CardContent>
          </Card>
        </HSection>

        <HSection title="Water">
          <Card className={CARD}>
            <CardContent>
              <WaterControl day={today} onChange={redraw} />
              <button type="button" onClick={() => openSheet('water')} className="mt-3 min-h-11 rounded-full px-1 text-sm font-medium text-ink underline decoration-ink/30 underline-offset-4">
                See the last 7 days
              </button>
            </CardContent>
          </Card>
        </HSection>

        {Food.photoIds().size > 0 && (
          <HSection title="Photos">
            <PhotoDiary onOpen={(id) => reopen({ id })} />
          </HSection>
        )}

        <HSection title="Meals by day">
          <MealLog onEdit={(id) => reopen({ id })} onChange={redraw} />
        </HSection>

        <HSection title="Food settings">
          <Card className={CARD}>
            <CardContent>
              <p className="text-sm text-ink-2">{SETTINGS_NOTE}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  className={BTN}
                  onClick={() => {
                    setMode(mode === 'manual' ? 'photo' : mode)
                    setChangeKey(true)
                  }}
                >
                  {hasKey ? 'Change key' : 'Add Gemini key'}
                </Button>
                {hasKey && (
                  <Button
                    variant="secondary"
                    className={BTN}
                    onClick={() => {
                      apiKey.clear()
                      setHasKey(false)
                      setChangeKey(false)
                      requestRefresh()
                      toast('Key removed from this phone')
                    }}
                  >
                    Remove key
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </HSection>
      </div>
    </HSheet>
  )
}
