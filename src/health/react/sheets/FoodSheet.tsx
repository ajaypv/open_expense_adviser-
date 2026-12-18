/**
 * The food page: a Home-style nutrition overview, adding a meal (from a photo, from words, or typed in), water, the pictures of recent
 * meals, and the meals that were logged, by day. A photo can be taken, or chosen from the gallery (a screenshot too), and is kept on the phone
 * with the meal. Calories from a photo or from words are estimated by Google Gemini with the person's own key; the numbers can be changed
 * before the meal is added. Opened with `openSheet('food')`, or `openSheet('food', { mode: 'search' | 'manual' | 'photo' })`.
 */
import { useEffect, useReducer, useRef, useState, type ComponentType } from 'react'
import { RiArrowRightSLine, RiCameraLine, RiChat1Line, RiCloseLine, RiImageLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/motion/button/base'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/motion/tabs'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { cx } from '@/utils/cx'
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, errText, r0, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { scanPhotoIds } from '../../data/bodyScan'
import { newPhotoId, prunePhotos, savePhoto } from '../../data/foodPhotos'
import { apiKey, demoEstimate, estimateFromPhoto, estimateFromSearch, photoToJpeg } from '../../data/gemini'
import type { FoodEstimate } from '../../data/gemini'
import { calorieGoal } from '../../data/goals'
import { HealthIcon } from '../../ui/HealthIcon'
import { StrandsIcon } from '../../ui/StrandsIcon'
import { EntryForm, type EntryValues } from '../food/EntryForm'
import { DietBalanceDetails } from '../food/DietBalanceDetails'
import { KeyBox } from '../food/KeyBox'
import { MealLog } from '../food/MealLog'
import { PhotoDiary } from '../food/PhotoDiary'
import { WaterControl } from '../food/WaterControl'
import { aiError, keyRefused } from '../food/aiError'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

type Mode = 'photo' | 'search' | 'manual'

const PLACEHOLDER: Record<Mode, string> = {
  photo: 'Optional note, e.g. 2 rotis and dal',
  search: 'What did you eat? For example: 2 dosa with sambar',
  manual: '',
}

const MACROS = [
  { key: 'protein', name: 'Protein', tone: 'var(--h-activity)' },
  { key: 'carbs', name: 'Carbs', tone: 'var(--h-nutrition)' },
  { key: 'fat', name: 'Fat', tone: 'var(--h-water)' },
] as const

const PANEL = 'gap-0 rounded-3xl border-border-button-default bg-transparent py-0 shadow-none'
const ACTION = 'min-h-11 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring'

/** Today in one glance: calories against the goal as a bar, what is left, and the three macros. */
function TodayCard() {
  const today = useToday()
  const goal = calorieGoal()
  const from = startOfDay(today).getTime()
  const list = Food.inRange(from, Date.now())
  const t = Food.totalsOf(list)
  const left = goal - t.kcal
  return (
    <Card className={PANEL} aria-label="Today's nutrition">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="flex" style={{ color: 'var(--h-nutrition)' }}>
              <HealthIcon name="food" size={18} />
            </span>
            <span className="text-body-2-medium text-text-primary">Calories logged today</span>
          </div>
          <span className="shrink-0 text-caption-2-regular text-text-secondary">{list.length} {list.length === 1 ? 'log' : 'logs'}</span>
        </div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-title-1-bold text-text-primary tabular-nums">{r0(t.kcal)}</b>
          <span className="text-caption-1-regular text-text-secondary">{`kcal of ${r0(goal)}`}</span>
        </p>
        <Progress
          value={Math.min(100, (t.kcal / goal) * 100)}
          aria-valuenow={Math.min(100, (t.kcal / goal) * 100)}
          aria-label="Calories against the daily goal"
          style={{ color: 'var(--h-nutrition)' }}
          className="h-1 bg-background-tertiary-default *:data-[slot=progress-indicator]:bg-current"
        />
        <p className="text-caption-1-regular text-text-secondary">
          {list.length ? (left >= 0 ? `${r0(left)} kcal left for today` : `${r0(-left)} kcal over the goal`) : 'Nothing logged yet today'}
        </p>
        {list.length > 0 && (
          <dl className="grid grid-cols-3 gap-2 border-t border-separator-border pt-3 text-center">
            {MACROS.map((m, index) => (
              <div key={m.key} className={cx('flex flex-col gap-1', index > 0 && 'border-s border-separator-border')}>
                <dt className="order-2 flex items-center justify-center gap-1 text-caption-2-regular text-text-secondary">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: m.tone }} />
                  {m.name}
                </dt>
                <dd className="order-1 text-body-2-semibold text-text-primary tabular-nums">{`${r0(t[m.key])} g`}</dd>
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
    <Card className={PANEL} aria-label="Estimate">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          {photo && <img src={photo} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />}
          <div className="min-w-0 flex-1">
            <b className="block text-body-2-semibold text-text-primary"><bdi>{est.name}</bdi></b>
            <Badge variant="secondary" className="mt-1 rounded-full bg-background-secondary-default text-caption-2-regular text-text-secondary">{`${est.confidence} confidence`}</Badge>
          </div>
        </div>
        {est.items.length > 0 && (
          <ul className="divide-y divide-separator-border">
            {est.items.map((i, k) => (
              <li key={`${i.name}-${k}`} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <b className="block text-body-2-medium text-text-primary"><bdi>{i.name}</bdi></b>
                  <small className="text-caption-2-regular text-text-secondary">{[i.portion, `P ${r0(i.protein)} · C ${r0(i.carbs)} · F ${r0(i.fat)} g`].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="shrink-0 text-caption-1-semibold tabular-nums text-text-primary">{`${r0(i.calories)} kcal`}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-caption-1-regular text-text-secondary">{`Confidence: ${est.confidence}.${est.notes ? ` ${est.notes}` : ''} You can edit the numbers before adding.`}</p>
        {est.sources.length > 0 && (
          <p className="text-caption-1-regular text-text-secondary">
            Sources:{' '}
            {est.sources.slice(0, 4).map((s, i) => (
              <span key={s.uri}>
                {i > 0 && ', '}
                <a href={s.uri} dir="ltr" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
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
            <Button type="button" variant="secondary" className={ACTION} onClick={onAdjust}>
              Adjust ingredients
            </Button>
          )}
        </EntryForm>
      </CardContent>
    </Card>
  )
}

/** A plain button that is a file chooser underneath (a label around the hidden input, so it works with a tap and with a keyboard). */
function PickTile({ icon: Icon, label, capture, onFile }: { icon: ComponentType<{ className?: string }>; label: string; capture?: boolean; onFile: (input: HTMLInputElement) => void }) {
  return (
    <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-border-button-default px-2 py-3 text-center text-caption-1-medium text-text-primary hover:bg-background-secondary-default has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-border-focus-ring">
      <span aria-hidden="true" className="flex">
        <Icon className="size-5 text-foreground-icon-secondary" />
      </span>
      {label}
      <input type="file" aria-label={label} accept="image/*" {...(capture ? { capture: 'environment' as const } : {})} className="sr-only" onChange={(e) => onFile(e.currentTarget)} />
    </label>
  )
}

export default function FoodSheet({ onClose, props }: SheetViewProps) {
  const fade = useScrollFade()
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

  const reopen = (extra: Record<string, unknown> = {}) => openSheet('meal', { from: 'food', ...(props.dietBalance === true ? { dietBalance: true } : {}), ...extra })

  return (
    <HSheet open onClose={onClose} title="Food" variant="page" fill className="ai-scope">
      <div className="relative min-h-0 flex-1">
        <div onScroll={fade.onScroll} role="region" aria-label="Food content" tabIndex={0}
          className="h-full overflow-y-auto overscroll-contain pb-8 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <div className="flex flex-col gap-6">
            {props.dietBalance === true && <DietBalanceDetails onEdit={(id) => reopen({ id })} />}
            <TodayCard />

            <section aria-label="Add a meal" className="flex flex-col gap-3">
              <h2 className="text-body-semibold text-text-primary">Add a meal</h2>
              <Card className={PANEL}>
                <CardContent className="flex flex-col gap-3 p-3">
                  <Tabs<Mode> value={mode} onValueChange={setMode} variant="segment" className="w-full">
                    <TabsList aria-label="How to add" className="w-full rounded-xl bg-background-secondary-default">
                      {(
                        [
                          ['photo', 'Photo'],
                          ['search', 'Describe'],
                          ['manual', 'Type it in'],
                        ] as const
                      ).map(([id, label]) => (
                        <TabsTrigger key={id} value={id} className="min-h-11 flex-1 px-2 text-caption-1-medium text-text-primary [&_[data-tabs-label]]:text-text-primary" indicatorClassName="rounded-lg bg-background-primary-default">
                          {label}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                    <TabsContent value={mode} className="mt-3 flex flex-col gap-3">

                      {needKey ? (
                        <KeyBox
                          withModel
                          lead="Paste a free API key from aistudio.google.com/apikey to estimate calories. It stays on this phone. How your data is handled is explained under More, in the Gemini key card."
                          onSaved={() => {
                            setHasKey(true)
                            setChangeKey(false)
                            setMsg('Key saved. Now add a photo or description.')
                          }}
                        />
                      ) : mode === 'manual' ? (
                        <EntryForm key={formKey} idPrefix="manual" submitLabel="Add to my food log" onSubmit={add} />
                      ) : mode === 'photo' && !photo ? (
                        <div className="grid grid-cols-2 gap-2">
                          <PickTile icon={RiCameraLine} label="Take photo" capture onFile={(i) => void onPhoto(i)} />
                          <PickTile icon={RiImageLine} label="Choose photo" onFile={(i) => void onPhoto(i)} />
                        </div>
                      ) : (
                        <>
                          {mode === 'photo' && photo && (
                            <div className="relative">
                              <img src={photo.dataUrl} alt="Photo of your food" className="max-h-40 w-full rounded-2xl object-cover" />
                              <Button type="button" size="icon" variant="secondary" aria-label="Remove photo" onClick={dropPhoto} className="absolute end-2 top-2 size-11 rounded-full">
                                <RiCloseLine aria-hidden="true" className="size-5" />
                              </Button>
                            </div>
                          )}
                          <div className="flex items-center gap-2">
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
                              className="min-h-11 min-w-0 flex-1 rounded-xl border-border-button-default bg-transparent text-headline-regular text-text-primary placeholder:text-text-placeholder focus-visible:ring-border-focus-ring"
                            />
                            <Button className={cx(ACTION, 'shrink-0 px-3')} aria-label={mode === 'photo' ? 'Estimate from photo' : 'Estimate calories'} onClick={() => void estimateNow()} disabled={busy}>
                              <StrandsIcon />
                              Estimate
                            </Button>
                          </div>
                        </>
                      )}

                      <p role="status" className={msg ? 'text-caption-1-regular text-text-secondary' : 'sr-only'}>
                        {msg}
                      </p>
                      {!needKey && estimate && mode !== 'manual' && (
                        <Estimate est={estimate} photo={mode === 'photo' ? (photo?.dataUrl ?? null) : null} onAdd={add} onAdjust={() => reopen({ estimate, photo: mode === 'photo' ? photo?.dataUrl : undefined })} />
                      )}

                    </TabsContent>
                  </Tabs>
                  <Button type="button" variant="ghost" className="min-h-11 h-auto w-full gap-2 whitespace-normal rounded-xl px-2 text-caption-1-medium text-text-secondary" onClick={() => openSheet('chat', { start: 'type' })}>
                    <RiChat1Line aria-hidden="true" className="size-4 shrink-0" />
                    Or tell the Coach what you ate
                  </Button>
                </CardContent>
              </Card>
            </section>

            <section aria-label="Water" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-body-semibold text-text-primary">Water</h2>
                <Button type="button" variant="ghost" onClick={() => openSheet('water')} className="min-h-11 rounded-xl px-2 text-caption-1-medium text-text-secondary">
                  See the last 7 days<RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" />
                </Button>
              </div>
              <Card className={PANEL}>
                <CardContent className="p-4">
                  <WaterControl day={today} onChange={redraw} />
                </CardContent>
              </Card>
            </section>

            {Food.photoIds().size > 0 && (
              <section aria-label="Photos" className="flex flex-col gap-3">
                <h2 className="text-body-semibold text-text-primary">Photos</h2>
                <PhotoDiary onOpen={(id) => reopen({ id })} />
              </section>
            )}

            <section aria-label="Meals by day" className="flex flex-col gap-3">
              <h2 className="text-body-semibold text-text-primary">Meals by day</h2>
              <MealLog onEdit={(id) => reopen({ id })} onChange={redraw} />
            </section>
          </div>
        </div>
      <ScrollFade progress={fade.progress} surfaceClassName="from-background-full" />
      </div>
    </HSheet>
  )
}
