/**
 * The food page: today's calories against the goal, adding a meal (from a photo, from a web search, or typed in), water, and the meals
 * that were logged, by day. Calories from a photo or a search are estimated by Google Gemini with the person's own key; the numbers can be
 * changed before the meal is added. Opened with `openSheet('food')`, or `openSheet('food', { mode: 'search' | 'manual' | 'photo' })`.
 */
import { useReducer, useRef, useState } from 'react'
import { useToday } from '../../../data/useToday'
import { field } from '../../../screens/settings/parts'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, DAY, errText, r0, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { apiKey, demoEstimate, estimateFromPhoto, estimateFromSearch, photoToJpeg } from '../../data/gemini'
import type { FoodEstimate } from '../../data/gemini'
import { calorieGoal } from '../../data/goals'
import { HealthIcon } from '../../ui/HealthIcon'
import { EntryForm, type EntryValues } from '../food/EntryForm'
import { KeyBox } from '../food/KeyBox'
import { MealLog } from '../food/MealLog'
import { WaterControl } from '../food/WaterControl'
import { aiError, keyRefused } from '../food/aiError'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HButton, HCard, HCardHead, HMeter, HSection, HSegmented, HSheet } from '../ui'
import type { SheetViewProps } from './index'

type Mode = 'photo' | 'search' | 'manual'

const PLACEHOLDER: Record<Mode, string> = {
  photo: 'Optional note, for example: 2 rotis, small bowl of dal',
  search: 'What did you eat? For example: 2 dosa with sambar',
  manual: '',
}

const SETTINGS_NOTE =
  'Calories are estimated by Google Gemini with your own free API key from aistudio.google.com/apikey, saved only on this phone. On the free plan Google may use what you send, including photos, to improve its products, and people may read it, so avoid photos of other people or anything private. Estimates are approximate.'

const pickButton =
  'flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full bg-surface-2 px-5 font-semibold text-ink active:opacity-80 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink'

function TodayCard() {
  const today = useToday()
  const goal = calorieGoal()
  const from = startOfDay(today).getTime()
  const list = Food.inRange(from, from + DAY - 1)
  const t = Food.totalsOf(list)
  return (
    <HCard>
      <HCardHead icon="food" label="Calories logged today" tone="var(--h-nutrition)" />
      <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
        <b className="type-greeting tabular-nums">{r0(t.kcal)}</b>
        <span className="text-ink-2">{`kcal of ${r0(goal)}`}</span>
      </p>
      <div className="mt-2">
        <HMeter label="Calories against the daily goal" fraction={t.kcal / goal} tone="var(--h-nutrition)" />
      </div>
      <p className="mt-2 text-sm text-ink-2">{list.length ? `Protein ${r0(t.protein)} g · Carbs ${r0(t.carbs)} g · Fat ${r0(t.fat)} g` : 'Nothing logged yet today'}</p>
    </HCard>
  )
}

function Estimate({ est, onAdd, onAdjust }: { est: FoodEstimate; onAdd: (v: EntryValues) => void; onAdjust: () => void }) {
  return (
    <div className="flex flex-col gap-3" aria-label="Estimate">
      {est.items.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl bg-surface-2 px-3">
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
          <HButton tone="soft" onClick={onAdjust}>
            Adjust ingredients
          </HButton>
        )}
      </EntryForm>
    </div>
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
    Food.addFood({
      at: Date.now(),
      name: v.name,
      kcal: v.kcal,
      protein: v.protein,
      carbs: v.carbs,
      fat: v.fat,
      source: mode,
      confidence: estimate?.confidence,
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

        <HSection title="Add food">
          <HCard>
            <div className="flex flex-col gap-3">
              <HSegmented
                label="How to add"
                options={[
                  ['photo', 'Photo'],
                  ['search', 'Web search'],
                  ['manual', 'Type it in'],
                ]}
                value={mode}
                onChange={setMode}
              />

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
                  {mode === 'photo' && (
                    <div className="flex flex-col gap-3">
                      <div className="flex gap-2">
                        <label className={pickButton}>
                          Take photo
                          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void onPhoto(e.currentTarget)} />
                        </label>
                        <label className={pickButton}>
                          Choose photo
                          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onPhoto(e.currentTarget)} />
                        </label>
                      </div>
                      {photo && <img src={photo.dataUrl} alt="Photo of your food" className="max-h-56 w-full rounded-2xl object-cover" />}
                    </div>
                  )}
                  <input
                    type="text"
                    autoComplete="off"
                    aria-label="Description"
                    placeholder={PLACEHOLDER[mode]}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && mode === 'search') void estimateNow()
                    }}
                    className={field}
                  />
                  <HButton onClick={() => void estimateNow()} disabled={busy}>
                    <span className="inline-flex items-center gap-2">
                      <HealthIcon name={mode === 'photo' ? 'camera' : 'search'} size={18} />
                      {mode === 'photo' ? 'Estimate from photo' : 'Search calories'}
                    </span>
                  </HButton>
                </>
              )}

              <p role="status" className="min-h-5 text-sm text-ink-2">
                {msg}
              </p>
              {!needKey && estimate && mode !== 'manual' && (
                <Estimate
                  est={estimate}
                  onAdd={add}
                  onAdjust={() => reopen({ estimate })}
                />
              )}
            </div>
          </HCard>
        </HSection>

        <HSection title="Water">
          <HCard>
            <WaterControl day={today} onChange={redraw} />
            <button type="button" onClick={() => openSheet('water')} className="mt-3 min-h-11 rounded-full px-1 text-sm font-medium text-ink underline decoration-ink/30 underline-offset-4">
              See the last 7 days
            </button>
          </HCard>
        </HSection>

        <HSection title="Meals by day">
          <MealLog onEdit={(id) => reopen({ id })} onChange={redraw} />
        </HSection>

        <HSection title="Food settings">
          <HCard>
            <p className="text-sm text-ink-2">{SETTINGS_NOTE}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <HButton tone="soft" onClick={() => { setMode(mode === 'manual' ? 'photo' : mode); setChangeKey(true) }}>
                {hasKey ? 'Change key' : 'Add Gemini key'}
              </HButton>
              {hasKey && (
                <HButton
                  tone="soft"
                  onClick={() => {
                    apiKey.clear()
                    setHasKey(false)
                    setChangeKey(false)
                    requestRefresh()
                    toast('Key removed from this phone')
                  }}
                >
                  Remove key
                </HButton>
              )}
            </div>
          </HCard>
        </HSection>
      </div>
    </HSheet>
  )
}
