/**
 * The AI summary of today: one card on Home and the same panel in a full page from the Add menu. Nothing is sent until the button is
 * tapped. The last summary of the day is kept, so opening the app again shows it for free.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader } from '../../../components/motion/loader'
import { TextShimmer } from '../../../components/motion/text-shimmer'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { app } from '../../core/store'
import { DEMO } from '../../core/util'
import { apiKey, chatKey } from '../../data/gemini'
import type { AppData } from '../../data/health'
import { REGION } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { cachedSummary, clearSummary, makeSummary } from '../../data/summary'
import type { Insight, Stored } from '../../data/summary'
import { HealthIcon } from '../../ui/HealthIcon'
import { aiError } from '../food/aiError'
import { HButton, HSheet } from '../ui'
import { AiCharts } from './AiCharts'
import { KitCard } from './primitives'
import { Ring } from './Ring'
import { STATUS_TONE } from './tones'

const NOTICE = 'When you ask for a summary, today’s numbers (steps, sleep, heart, oxygen, stress, meals and medicine names, not your location) are sent to the AI model you set up (Google Gemini or the Vercel AI Gateway) with your own key, as the coach chat does. On Gemini’s free tier Google may use them to improve its products.'

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function KeyBox({ done }: { done: () => void }) {
  const [text, setText] = useState('')
  return (
    <form
      className="mt-3 flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        apiKey.set(text)
        toast('Key saved on this phone.')
        done()
      }}
    >
      <input
        type="password"
        autoComplete="off"
        aria-label="Gemini API key"
        placeholder="Gemini API key (free at aistudio.google.com/apikey)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-12 min-w-0 flex-1 rounded-xl bg-surface-2 px-3.5 shadow-[inset_0_0_0_1px_var(--edge)]"
      />
      <HButton type="submit" tone="soft">
        Save key
      </HButton>
    </form>
  )
}

function Insights({ title, items, empty, tone }: { title: string; items: Insight[]; empty: string; tone: string }) {
  return (
    <section aria-label={title}>
      <h5 className="mb-1.5 text-sm font-semibold text-ink-2">{title}</h5>
      {!items.length ? (
        <p className="text-[0.9375rem] text-ink-2">{empty}</p>
      ) : (
        <div className="grid gap-2">
          {items.map((i) => (
            <div key={i.name} className="rounded-lg border border-l-[3px] border-line p-2.5 px-3" style={{ borderLeftColor: tone }}>
              <b className="font-semibold text-ink">{i.name}</b>
              {i.uses && (
                <p className="mt-1 text-[0.9375rem] text-ink">
                  <span className="text-ink-2">What it does: </span>
                  {i.uses}
                </p>
              )}
              {i.effect && (
                <p className="mt-1 text-[0.9375rem] text-ink">
                  <span className="text-ink-2">Effect on you: </span>
                  {i.effect}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Bullets({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <section aria-label={title}>
      <h5 className="mb-1.5 text-sm font-semibold text-ink-2">{title}</h5>
      <ul className="list-disc space-y-1 pl-5 text-[0.9375rem] text-ink">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  )
}

type View = { state: 'idle' | 'key' | 'busy' | 'done'; stored: Stored | null; error: string }

export interface AiSummaryPanelProps {
  data: AppData
  /** Start straight away when there is no summary for today yet (used from the Add menu). */
  auto?: boolean
  /** A body part chip was tapped. */
  onArea?: (id: RegionId) => void
}

/**
 * The AI summary without a card round it: the button (or the key box when no Gemini key is saved yet), then the day score, headline,
 * the numbers behind it, what the food and exercise are doing for you, what to do next, and the body parts it points at. It makes the
 * request only on a tap (or at once with `auto`), and asks the rest of the app to redraw when a new summary is kept, as the body picture does.
 */
export function AiSummaryPanel({ data, auto = false, onArea }: AiSummaryPanelProps) {
  const [view, setView] = useState<View>(() => {
    const have = cachedSummary()
    return have ? { state: 'done', stored: have, error: '' } : { state: 'idle', stored: null, error: '' }
  })
  const [area, setArea] = useState<RegionId | null>(null)
  const busy = useRef(false)
  const started = useRef(false)

  const run = useCallback(async () => {
    if (busy.current) return
    const key = chatKey()
    if (!key && !DEMO) {
      setView({ state: 'key', stored: null, error: '' })
      return
    }
    busy.current = true
    haptics.tap()
    setView({ state: 'busy', stored: null, error: '' })
    try {
      const s = await makeSummary(key, app.data ?? data)
      busy.current = false
      setArea(null)
      setView({ state: 'done', stored: s, error: '' })
      requestRefresh()
    } catch (e) {
      busy.current = false
      setView({ state: 'idle', stored: null, error: aiError(e) })
    }
  }, [data])

  // Start by itself, once, when asked to and there is no summary for today yet (a beat after opening, so the page is up first).
  useEffect(() => {
    if (!auto) return
    const id = window.setTimeout(() => {
      if (started.current) return
      started.current = true
      if (cachedSummary() === null) void run()
    }, 0)
    return () => window.clearTimeout(id)
  }, [auto, run])

  if (view.state === 'busy') {
    return (
      <div role="status" className="flex items-center gap-2 py-4 text-ink-2">
        <span aria-hidden="true" className="flex">
          <Loader variant="dots" size={20} className="text-ink-2" />
        </span>
        <TextShimmer>Reading your day…</TextShimmer>
      </div>
    )
  }

  if (!view.stored) {
    return (
      <div>
        <p className="mt-2 text-ink">A short look at what went well, what may need attention, and a few practical next steps, based on your health data.</p>
        {view.error && (
          <p role="alert" className="mt-2 text-critical">
            {view.error}
          </p>
        )}
        {view.state === 'key' ? (
          <>
            <p className="mt-2 text-sm text-ink-2">Add your Gemini key (or an AI Gateway key under More) to use the summary. It is saved only on this phone.</p>
            <KeyBox done={() => void run()} />
          </>
        ) : (
          <>
            <div className="mt-3">
              <HButton onClick={() => void run()}>
                <span className="inline-flex items-center gap-2">
                  <HealthIcon name="sparkles" size={18} />
                  {view.error ? 'Try again' : 'Summarise my day'}
                </span>
              </HButton>
            </div>
            <p className="mt-3 text-sm text-ink-2">
              {DEMO && !chatKey()
                ? 'Demo preview: this sample summary is created locally; no health information is sent to Google.'
                : NOTICE}
            </p>
          </>
        )}
      </div>
    )
  }

  const s = view.stored
  const x = s.summary
  const picked = area ? x.areas.find((a) => a.region === area) : undefined
  const scoreTone = x.score === null ? '' : x.score >= 80 ? STATUS_TONE.good : x.score >= 50 ? STATUS_TONE.warn : STATUS_TONE.bad
  return (
    <div className="grid gap-4">
      <div className="mt-2 flex items-center gap-3.5">
        {x.score !== null && (
          <div role="img" aria-label={`Day score ${x.score} out of 100`} className="shrink-0">
            <Ring pct={x.score / 100} size={64} stroke={7} tone={scoreTone}>
              <b className="text-lg font-bold tabular-nums text-ink">{x.score}</b>
            </Ring>
          </div>
        )}
        <div className="min-w-0">
          {x.score !== null && <span className="text-sm font-semibold text-ink-2">{x.score >= 80 ? 'A good day' : x.score >= 50 ? 'A mixed day' : 'A day to look after'}</span>}
          <h4 className="type-title text-ink">{x.headline}</h4>
        </div>
      </div>
      <p className="text-ink">{x.today}</p>
      <AiCharts data={app.data ?? data} />
      <Insights title="Food today" items={x.food ?? []} empty="No meals logged today yet. Add one with the camera." tone="var(--h-activity)" />
      <Insights title="Exercise today" items={x.exercise ?? []} empty="No workout or long walk yet today." tone="var(--h-nutrition)" />
      <Bullets title="Do next" items={x.todo} />
      <Bullets title="Watch" items={x.watch} />
      <Bullets title="Going well" items={x.wins} />
      {x.areas.length > 0 && (
        <section aria-label="On your body">
          <h5 className="mb-1.5 text-sm font-semibold text-ink-2">On your body</h5>
          <div className="flex flex-wrap gap-2">
            {x.areas.map((a) => (
              <button
                key={a.region}
                type="button"
                aria-pressed={area === a.region}
                onClick={() => {
                  haptics.select()
                  setArea(a.region)
                  onArea?.(a.region)
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ${area === a.region ? 'bg-btn text-btn-ink' : 'bg-surface-2 text-ink'}`}
              >
                <span aria-hidden="true" className="size-2 rounded-full" style={{ background: a.level === 'good' ? STATUS_TONE.good : STATUS_TONE.warn }} />
                {REGION[a.region].label}
                <span className="sr-only">{a.level === 'good' ? ', going well' : ', to watch'}</span>
              </button>
            ))}
          </div>
          {picked && (
            <div className="mt-2 rounded-2xl bg-surface-2 p-3">
              <b className="font-semibold text-ink">{REGION[picked.region].label}</b>
              <p className="mt-1 text-[0.9375rem] text-ink">{picked.note}</p>
              {picked.tip && <p className="mt-1 text-sm text-ink-2">Try: {picked.tip}</p>}
            </div>
          )}
        </section>
      )}
      <p className="text-sm text-ink-2">{`Updated ${clock(s.at)}. A coach’s read of your numbers, not medical advice.`}</p>
      <div>
        <HButton
          tone="soft"
          onClick={() => {
            clearSummary()
            requestRefresh()
            void run()
          }}
        >
          Summarise again
        </HButton>
      </div>
    </div>
  )
}

export interface AiSummaryCardProps {
  data: AppData
  /** A body part chip was tapped (Home opens the body view on that part). */
  onArea?: (id: RegionId) => void
}

/** The card on Home: "Today's AI summary" with the panel in it. */
export function AiSummaryCard({ data, onArea }: AiSummaryCardProps) {
  return (
    <KitCard slug="body">
      <div className="flex items-center gap-2 text-ink-2">
        <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-ink">
          <HealthIcon name="sparkles" size={16} />
        </span>
        <h3 className="text-sm font-medium">Today’s AI summary</h3>
      </div>
      <AiSummaryPanel data={data} onArea={onArea} />
    </KitCard>
  )
}

export interface AiSummaryPageProps {
  data: AppData
  /** Called when the page is closed (the Home brief shows the latest summary, so redraw it then). */
  onClose: () => void
  /** A body part chip was tapped; the page closes first. */
  onArea?: (id: RegionId) => void
}

/**
 * A full-screen page for the summary, with its own title and close button: the whole day to scroll. Mount it only while it should be
 * open (as the sheets are). It starts the summary by itself when a Gemini key is saved (or in demo) and there is none for today yet.
 */
export function AiSummaryPage({ data, onClose, onArea }: AiSummaryPageProps) {
  const close = () => {
    onClose()
    requestRefresh()
  }
  return (
    <HSheet open onClose={close} title="Today’s summary" variant="page">
      <AiSummaryPanel
        data={data}
        auto={!!apiKey.get() || DEMO}
        onArea={(id) => {
          close()
          onArea?.(id)
        }}
      />
    </HSheet>
  )
}
