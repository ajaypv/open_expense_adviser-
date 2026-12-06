import { Suspense, lazy, useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { BTN, CARD } from '@/lib/look'
import { app } from '../../../core/store'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { DEMO, errText } from '../../../core/util'
import { chatKey } from '../../../data/gemini'
import type { AppData } from '../../../data/health'
import { myAge, setMyAge, validAge } from '../../../data/profile'
import { cachedSummary, makeSummary } from '../../../data/summary'
import { bodyAge, scoreWord, vitality, type BodyAge } from '../../../data/vitality'

const Ball = lazy(() => import('@/components/CrystalizedBall'))

/** Whether this phone can draw the ball (WebGL), and whether the person asked for less movement. */
const canDraw = () => {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The ball's colour follows the score: green when it is going well, through amber to a warm ember when it is low. */
const lookFor = (score: number | null) => (score === null ? 'frost' : score >= 70 ? 'aurora' : score >= 55 ? 'solar' : score >= 40 ? 'plasma' : 'ember')

const years = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'year' : 'years'}`
const signed = (n: number) => (n === 0 ? 'no change' : `${n < 0 ? '−' : '+'}${Math.abs(n)} ${Math.abs(n) === 1 ? 'year' : 'years'}`)

/**
 * The day in one figure, drawn inside a glowing ball (CrystalizedBall from React Bits, on a dark panel in light and dark themes alike, as the ball is made of light): the overall score, a blend of today's sleep, recovery and
 * activity. Under it, a body age: the person's real age (asked for once, kept on this phone) moved up or down by resting heart rate, fitness,
 * steps, sleep and weight. Both are estimates from watch data, and the card says so.
 */
export function VitalityCard({ data }: { data: AppData }) {
  const ageId = useId()
  const [age, setAge] = useState<number | null>(() => myAge())
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)
  const webgl = useMemo(canDraw, [])
  const still = useMemo(calm, [])

  const calc = useMemo(() => vitality(data), [data])
  const local = useMemo(() => (age === null ? null : bodyAge(data, age)), [data, age])

  // The AI's score for today, from everything logged (steps, workouts, sleep, food, water, heart, medicines, body); until there is one, the
  // phone's own blend of sleep, recovery and steps.
  const [stored, setStored] = useState(() => cachedSummary())
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const aiScore = stored?.summary.score ?? null
  // The body age the AI worked out, when it was for the age that is saved now; until there is one, the phone's own estimate.
  const aiBio = age !== null && stored?.summary.bodyAge?.age === age ? stored.summary.bodyAge : null
  const bio: (BodyAge & { ai: boolean }) | null = aiBio && age !== null
    ? { years: aiBio.years, younger: age - aiBio.years, factors: aiBio.factors.map((f) => ({ name: f.name, years: f.years, text: f.note })), ai: true }
    : local && { ...local, ai: false }
  const aiParts = stored?.summary.scoreParts ?? []
  const v =
    aiScore !== null
      ? { score: aiScore, word: scoreWord(aiScore), parts: aiParts.length ? aiParts.map((p) => ({ name: p.name, score: p.score, text: p.note })) : calc.parts }
      : calc

  async function scoreWithAi() {
    const key = chatKey()
    if (!key && !DEMO) {
      setProblem('Add an AI Gateway or Gemini key under More to get the AI score.')
      return
    }
    haptics.tap()
    setBusy(true)
    setProblem('')
    try {
      setStored(await makeSummary(key, app.data ?? data))
      requestRefresh()
    } catch (e) {
      setProblem(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    const n = Math.round(Number(draft))
    if (!validAge(n)) return
    setMyAge(n)
    setAge(n)
    setEditing(false)
    setDraft('')
    haptics.tap()
  }

  return (
    <Card className={`${CARD} gap-0 overflow-hidden`}>
      <CardContent className="px-4">
        <p className="text-[0.9375rem] text-ink-2">Overall score</p>

        <div className="relative mt-2 h-[236px] overflow-hidden rounded-2xl bg-[#0b1512]" role="img" aria-busy={busy} aria-label={busy ? 'The AI is working out your score' : v.score === null ? 'No overall score yet' : `Overall score ${v.score} out of 100, ${v.word}`}>
          {webgl && (
            <Suspense fallback={null}>
              <Ball
                className="absolute inset-0"
                preset={lookFor(v.score)}
                size={0.7}
                crackle={0.85}
                fill={0.5}
                interactive
                hoverStrength={0.7}
                strands={6}
                flares={0.65}
                glow={0.9}
                sparks={0.6}
                particleCount={15000}
                motion="rise"
                particleShape="square"
                depth={0.6}
                sway={0.5}
                twinkle={0.5}
                haze={0.7}
                dustSpeed={1}
                speed={1}
                intro
                paused={still}
              />
            </Suspense>
          )}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center text-center [text-shadow:0_0_10px_rgba(0,0,0,0.85),0_1px_3px_rgba(0,0,0,0.7)]">
            <div>
              <div className={`num text-[3.5rem] font-semibold leading-none tracking-tight text-white ${busy ? 'ai-shimmer ai-shimmer-dark' : ''}`}>{v.score ?? '–'}</div>
              <div className={`mt-1.5 text-[0.9375rem] font-medium text-white/85 ${busy ? 'ai-shimmer ai-shimmer-dark' : ''}`}>{busy ? 'Reading your day…' : v.word}</div>
            </div>
          </div>
        </div>

        {v.parts.length > 0 ? (
          <ul className={`mt-1 flex flex-wrap justify-center gap-2 transition-opacity ${busy ? 'animate-pulse motion-reduce:animate-none' : ''}`}>
            {v.parts.map((p) => (
              <li key={p.name} title={p.text} className="rounded-full bg-surface-2 px-3 py-1.5 text-[0.8125rem] text-ink-2">
                {p.name} <b className="num font-semibold text-ink">{p.score}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-center text-[0.9375rem] text-ink-2">Sleep, recovery and steps make this score. It appears once your watch shares them.</p>
        )}

        <div className="mt-3 text-center">
          <p className="text-[0.8125rem] leading-snug text-ink-2">
            {aiScore !== null ? 'Scored by the AI from everything you logged today: movement, sleep, food, water, heart and medicines. It also estimates your body age.' : 'This blends sleep, recovery and steps. The AI can score the whole day and estimate your body age from everything you logged.'}
          </p>
          <Button variant="secondary" className={`${BTN} mt-2`} onClick={() => void scoreWithAi()} disabled={busy}>
            {busy ? 'Updating score and body age…' : aiScore !== null ? 'Update score and body age' : 'Score my day with AI'}
          </Button>
          {problem && (
            <p role="alert" className="mt-2 text-sm text-critical">
              {problem}
            </p>
          )}
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[0.9375rem] text-ink-2">{bio?.ai ? 'Body age, by the AI' : 'Body age'}</p>
          {age === null || editing ? (
            <div className="mt-1">
              <label htmlFor={ageId} className="text-[0.9375rem] text-ink">
                {age === null ? 'How old are you? It stays on this phone and is only used for this estimate.' : 'Your age in years'}
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id={ageId}
                  inputMode="numeric"
                  autoFocus={editing}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  onKeyDown={(e) => e.key === 'Enter' && save()}
                  placeholder={age === null ? 'e.g. 34' : String(age)}
                  className="h-11 min-w-0 flex-1 rounded-xl border-0 bg-surface-2 px-3 text-center text-lg font-semibold tabular-nums text-ink outline-none select-text focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                />
                <Button className={`${BTN} shrink-0`} onClick={save} disabled={!validAge(Number(draft))}>
                  Save
                </Button>
                {editing && (
                  <Button variant="ghost" className={`${BTN} shrink-0`} onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          ) : bio ? (
            <>
              <div className="mt-0.5 flex items-baseline gap-2" aria-busy={busy}>
                <span className={`num text-[2.25rem] font-semibold leading-none tracking-tight text-ink ${busy ? 'ai-shimmer ai-shimmer-light' : ''}`}>{bio.years}</span>
                <span className={`text-[1.0625rem] text-ink ${busy ? 'ai-shimmer ai-shimmer-light' : ''}`}>
                  {bio.younger > 0 ? `${years(bio.younger)} younger than you are` : bio.younger < 0 ? `${years(bio.younger)} older than you are` : 'the same as your age'}
                </span>
              </div>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                  haptics.select()
                  setOpen((o) => !o)
                }}
                className="mt-2 text-sm font-semibold text-ink underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                {open ? 'Hide what moved it' : 'What moved it'}
              </button>
              {open && (
                <ul className="mt-3 grid gap-2.5">
                  {bio.factors.map((f) => (
                    <li key={f.name} className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
                      <span className="min-w-0">
                        <span className="font-medium text-ink">{f.name}</span>
                        <span className="ml-1.5 text-ink-2">{f.text}</span>
                      </span>
                      <span className="num shrink-0 font-semibold text-ink">{signed(f.years)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-1 text-[0.9375rem] text-ink-2">Not enough readings yet. It needs two of: resting heart rate, VO2 max, a few days of steps or sleep, and your weight and height.</p>
          )}
          {age !== null && !editing && (
            <button
              type="button"
              onClick={() => {
                setDraft('')
                setEditing(true)
              }}
              className="mt-3 block text-sm text-ink-2 underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              {`Your age: ${age}. Change`}
            </button>
          )}
          <p className="mt-3 text-[0.8125rem] leading-snug text-ink-2">{bio?.ai ? 'Estimated by the AI from your watch readings and what you logged. It is not a medical result.' : 'Estimates worked out from your watch readings. They are not a medical result.'}</p>
        </div>
      </CardContent>
    </Card>
  )
}
