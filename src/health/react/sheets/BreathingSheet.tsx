import { useEffect, useId, useRef, useState } from 'react'
import { RiArrowDownSLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { askPermission } from '../../core/reminders'
import { NATIVE } from '../../core/util'
import { DEFAULT_LIMIT, LIMIT_MAX, LIMIT_MIN, agoText, alertPrefs, clampLimit, fireHeartAlert, readLiveHeart, saveAlertPrefs, type HeartAlertPrefs, type LiveHeart } from '../../data/heartAlert'
import { HealthIcon } from '../../ui/HealthIcon'
import { DetailBlock } from '../kit/detail'
import { RaysBackdrop } from '../kit/RaysBackdrop'
import { HButton, HSegmented, HSheet } from '../ui'
import type { SheetViewProps } from './index'
import { WindDown } from './WindDown'

/** `full` and `empty` are the pauses with the lungs full and with them empty. */
type Phase = 'ready' | 'in' | 'full' | 'out' | 'empty' | 'done'
type Step = 'in' | 'full' | 'out' | 'empty'

/**
 * The ways to breathe: the seconds breathing in, holding full, breathing out and holding empty (0 for no pause). Calm is the one it began with:
 * about six breaths a minute, with a longer breath out than in.
 */
export const PATTERNS = [
  { id: 'calm', name: 'Calm', sub: 'A longer breath out. Good for winding down.', secs: [4, 0, 6, 0], hint: 'Breathe in through your nose for 4 seconds and out slowly for 6. Slow breathing can help you feel calmer.' },
  { id: 'balanced', name: 'Balanced', sub: 'Equal breaths in and out, about six a minute.', secs: [5, 0, 5, 0], hint: 'Breathe in through your nose for 5 seconds and out for 5. An even rhythm is easy to keep.' },
  { id: 'box', name: 'Box', sub: 'Four even sides. Steadies you when you are tense.', secs: [4, 4, 4, 4], hint: 'Breathe in for 4 seconds, hold for 4, breathe out for 4 and hold for 4.' },
  { id: 'sleep', name: '4-7-8', sub: 'A long hold and a slow breath out. For falling asleep.', secs: [4, 7, 8, 0], hint: 'Breathe in through your nose for 4 seconds, hold for 7 and breathe out slowly through your mouth for 8.' },
] as const
export type PatternId = (typeof PATTERNS)[number]['id']
type Pattern = (typeof PATTERNS)[number]

const STEPS: Step[] = ['in', 'full', 'out', 'empty']

/** The steps of a pattern that last any time, in order, with how long each lasts. */
export const stepsOf = (p: Pattern): { step: Step; secs: number }[] => STEPS.map((step, i) => ({ step, secs: p.secs[i] })).filter((s) => s.secs > 0)

/** The pattern as it is read out: "in 4, out 6". */
const spoken = (p: Pattern) => stepsOf(p).map((s) => `${s.step === 'full' || s.step === 'empty' ? 'hold' : s.step} ${s.secs}`).join(', ')

const PATTERN_KEY = 'h2ai.breath.pattern'
const readPattern = (): Pattern => {
  try {
    return PATTERNS.find((p) => p.id === localStorage.getItem(PATTERN_KEY)) ?? PATTERNS[0]
  } catch {
    return PATTERNS[0]
  }
}

const GUIDE_KEY = 'h2ai.breath.haptics'
const readGuide = () => {
  try {
    return localStorage.getItem(GUIDE_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * The gap, in milliseconds, before the next pulse of the vibration guide, `p` being how far through the breath it is (0 to 1). Breathing in
 * is a run of firm pulses that come faster and faster, as if filling up; breathing out is a run of light ones that slow and thin out, as if
 * letting go. The two feel different with the eyes shut, and the end of a breath is felt as a change, not counted.
 */
export const pulseGap = (phase: 'in' | 'out', p: number) => (phase === 'in' ? 440 - 240 * p : 280 + 620 * p)

const clockText = (leftMs: number) => {
  const m = Math.floor(leftMs / 60_000)
  const sec = Math.ceil((leftMs % 60_000) / 1000)
  return sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, '0')}`
}

/** The newest heart rate reading, looked at again every ten seconds while the sheet is open. `null` until there is one. */
function useLiveHeart() {
  const [live, setLive] = useState<LiveHeart | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let alive = true
    const look = async () => {
      const r = await readLiveHeart()
      if (!alive) return
      setLive(r)
      setNow(Date.now())
    }
    void look()
    const id = window.setInterval(() => void look(), 10_000)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [])
  return { live, now }
}

/** A line with a switch on the right: a name, a line of explanation, and the switch (named for a screen reader by the name). */
function ToggleLine({ icon, title, sub, on, onChange, disabled }: { icon: 'activity' | 'heart'; title: string; sub: string; on: boolean; onChange: () => void; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex min-h-14 items-center gap-4 py-2.5">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name={icon} size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <p id={`${id}-t`} className="text-[1.0625rem] font-medium leading-snug text-ink">
          {title}
        </p>
        <p id={`${id}-s`} className="text-[0.9375rem] leading-snug text-ink-2">
          {sub}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-s`}
        disabled={disabled}
        onClick={onChange}
        className={`relative h-8 w-14 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50 ${on ? 'bg-btn' : 'bg-line'}`}
      >
        <span aria-hidden="true" className={`absolute left-1 top-1 size-6 rounded-full bg-surface shadow transition-transform motion-reduce:transition-none ${on ? 'translate-x-6' : ''}`} />
      </button>
    </div>
  )
}

/**
 * Guided breathing, opened with `openSheet('breathing')` (the stress card has the button): a circle that grows while you breathe in and
 * shrinks while you breathe out, for 1, 2 or 5 minutes, in a pattern chosen on the page (Calm 4 in and 6 out, Balanced 5 and 5, Box 4-4-4-4,
 * 4-7-8; the choice is remembered, and a pause holds the circle still and silences the vibration). Nothing is recorded and nothing leaves the phone. The words
 * ("Breathe in", "Breathe out") are announced, so the circle is not the only cue; with reduced motion the circle jumps instead of gliding.
 * The page is flat, in the layout of the Sleep page: the circle and the live heart rate, how long, then two plain blocks.
 * The vibration guide (on by default, remembered) lets you close your eyes: firm, quickening pulses while you breathe in, light, slowing
 * ones while you breathe out, and a firm tap where each breath turns. The heart rate alert (off by default) sends a notification with a strong
 * vibration when the live heart rate (the newest reading in Health Connect) goes above the number chosen here; `data/heartAlert.ts` does the watching.
 */
export default function BreathingSheet({ onClose, props }: SheetViewProps) {
  const winddown = props.winddown === true
  return (
    <HSheet open onClose={onClose} title={winddown ? 'Wind down' : 'Guided breathing'} variant="page">
      {winddown ? <div className="ai-scope flex flex-col gap-3">
        <WindDown />
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="secondary" className="group min-h-12 w-full justify-between rounded-xl text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              Guided breathing <RiArrowDownSLine aria-hidden="true" className="size-5 group-aria-expanded:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-4">
            <GuidedBreathing />
          </CollapsibleContent>
        </Collapsible>
      </div> : <GuidedBreathing />}
    </HSheet>
  )
}

function GuidedBreathing() {
  const [minutes, setMinutes] = useState<'1' | '2' | '5'>('2')
  const [pattern, setPattern] = useState<Pattern>(readPattern)
  const [phase, setPhase] = useState<Phase>('ready')
  const [leftMs, setLeftMs] = useState(0)
  const timer = useRef(0)
  const [calm, setCalm] = useState(false)
  const [guide, setGuide] = useState(readGuide)
  const [alert, setAlert] = useState<HeartAlertPrefs>(alertPrefs)
  const { live, now } = useLiveHeart()
  // The interval below reads the latest choice from here, so switching the guide on or off mid-session takes effect at once.
  const guideOn = useRef(guide)
  guideOn.current = guide
  // A pause (holding the breath) is still the session running: the clock keeps counting and Stop stays.
  const running = phase === 'in' || phase === 'full' || phase === 'out' || phase === 'empty'

  useEffect(() => () => window.clearInterval(timer.current), [])

  const stop = (done: boolean) => {
    window.clearInterval(timer.current)
    setPhase(done ? 'done' : 'ready')
    if (done) haptics.success()
  }

  const start = () => {
    setCalm(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    const started = Date.now()
    const end = started + Number(minutes) * 60_000
    const steps = stepsOf(pattern)
    const cycle = steps.reduce((n, s) => n + s.secs, 0)
    let last: Phase = 'ready'
    let phaseAt = started
    let nextPulse = 0
    const tick = () => {
      const left = end - Date.now()
      if (left <= 0) {
        stop(true)
        return
      }
      setLeftMs(left)
      let t = ((Date.now() - started) / 1000) % cycle
      let now = steps[0]
      for (const s of steps) {
        now = s
        if (t < s.secs) break
        t -= s.secs
      }
      const next: Phase = now.step
      const at = Date.now()
      if (next !== last) {
        last = next
        phaseAt = at
        setPhase(next)
        // Where the breath turns is a firm tap with the guide on, and the light tick it always was without it.
        if (guideOn.current) haptics.medium()
        else haptics.select()
        // A pause is felt as stillness: the pulses stop until the breath moves again.
        nextPulse = next === 'in' || next === 'out' ? at + pulseGap(next, 0) : Infinity
      } else if (guideOn.current && (next === 'in' || next === 'out') && at >= nextPulse) {
        const p = Math.min(1, (at - phaseAt) / (now.secs * 1000))
        if (next === 'in') haptics.medium()
        else haptics.tap()
        nextPulse = at + pulseGap(next, p)
      }
    }
    tick()
    timer.current = window.setInterval(tick, 80)
  }

  const toggleGuide = () => {
    const next = !guide
    setGuide(next)
    try {
      localStorage.setItem(GUIDE_KEY, next ? '1' : '0')
    } catch {
      /* blocked */
    }
    if (next) haptics.medium()
  }

  const change = (p: HeartAlertPrefs) => {
    setAlert(p)
    saveAlertPrefs(p)
  }
  const toggleAlert = async () => {
    if (alert.on) return change({ ...alert, on: false })
    // Asked from this tap, which says why: the alert is a notification.
    if (!(await askPermission())) {
      toast('Allow notifications to get heart rate alerts.')
      return
    }
    haptics.medium()
    change({ ...alert, on: true })
  }
  const step = (by: number) => {
    haptics.select()
    change({ ...alert, limit: clampLimit(alert.limit + by) })
  }
  const test = async () => {
    haptics.tap()
    const ok = await fireHeartAlert({ bpm: Math.max(live?.bpm ?? 0, alert.limit), at: Date.now() }, alert.limit)
    if (!ok) toast('Could not show the test alert. Check that notifications are allowed.')
  }

  const cue = phase === 'in' ? 'Breathe in' : phase === 'out' ? 'Breathe out' : phase === 'full' || phase === 'empty' ? 'Hold' : phase === 'done' ? 'Well done' : 'Ready'
  const clock = running ? clockText(leftMs) : phase === 'done' ? 'Notice how you feel' : `${minutes}:00`
  // The circle glides over the length of a breath in or out and stays put through a pause.
  const seconds = calm ? 0 : phase === 'in' ? pattern.secs[0] : phase === 'out' ? pattern.secs[2] : 0
  const big = phase === 'in' || phase === 'full'
  const choose = (p: Pattern) => {
    haptics.select()
    setPattern(p)
    try {
      localStorage.setItem(PATTERN_KEY, p.id)
    } catch {
      /* blocked */
    }
  }
  const above = live !== null && live.bpm >= alert.limit

  return (
      <div className="ai-scope font-gsans relative isolate">
        <RaysBackdrop color="#6c66e0" darkColor="#8b86f0" strength={running ? 0.9 : 0.5} className="absolute -inset-x-5 -top-6 -z-10 h-80" />
        <p className="text-ink-2">{pattern.hint}</p>

        <div className="relative mx-auto my-5 grid h-60 w-60 place-items-center">
          <div aria-hidden="true" className="absolute size-[216px] rounded-full shadow-[inset_0_0_0_1px_var(--edge)]" />
          <div
            aria-hidden="true"
            data-testid="breath-orb"
            data-phase={phase}
            className="absolute size-[160px] rounded-full shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--h-sleep)_45%,transparent)]"
            style={{
              background: 'color-mix(in srgb, var(--h-sleep) 22%, transparent)',
              transform: `scale(${big ? 1.3 : 0.75})`,
              transition: running ? `transform ${seconds}s ease-in-out` : 'none',
            }}
          />
          <div className="relative z-10 text-center">
            <div aria-live="polite" className="text-xl font-semibold text-ink">
              {cue}
            </div>
            <div className="mt-0.5 text-sm tabular-nums text-ink-2">{clock}</div>
          </div>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-[0.9375rem] text-ink-2" aria-live="off">
          <span aria-hidden="true" className={above ? 'text-[var(--critical)]' : 'text-[var(--h-heart)]'}>
            <HealthIcon name="heart" size={16} />
          </span>
          {live ? (
            <span>
              <b className={`num font-semibold ${above ? 'text-[var(--critical)]' : 'text-ink'}`}>{live.bpm} bpm</b>
              {` · ${agoText(live.at, now)}`}
            </span>
          ) : (
            <span>No recent heart rate from your watch</span>
          )}
        </p>

        {!running && (
          <DetailBlock title="Pattern" className="mt-8">
            <ul className="mt-2">
              {PATTERNS.map((p) => {
                const on = p.id === pattern.id
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={`${p.name}: ${spoken(p)}`}
                      onClick={() => choose(p)}
                      className="flex min-h-14 w-full items-center gap-4 rounded-2xl py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center" style={{ color: on ? 'var(--h-sleep)' : 'var(--ink-2)' }}>
                        <HealthIcon name={on ? 'check' : 'wind'} size={24} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block text-[1.0625rem] font-medium leading-snug text-ink">{p.name}</b>
                        <small className="text-[0.9375rem] leading-snug text-ink-2">{p.sub}</small>
                      </span>
                      <span aria-hidden="true" className="num shrink-0 text-base text-ink-2">
                        {stepsOf(p).map((s) => s.secs).join(' · ')}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </DetailBlock>
        )}

        {!running && (
          <div className="mt-6">
            <HSegmented<'1' | '2' | '5'> label="How long" options={[['1', '1 min'], ['2', '2 min'], ['5', '5 min']]} value={minutes} onChange={setMinutes} />
          </div>
        )}
        <HButton className="mt-4 w-full" onClick={() => (running ? stop(false) : start())}>
          {running ? 'Stop' : 'Start'}
        </HButton>

        <DetailBlock title="Feel the rhythm" className="mt-9">
          <div className="mt-1">
            <ToggleLine
              icon="activity"
              title="Vibration guide"
              sub={
                !NATIVE
                  ? 'Works in the phone app: quick pulses as you breathe in, slow ones as you breathe out.'
                  : !haptics.enabled()
                    ? 'Vibration is switched off for the app. Turn it on under More.'
                    : 'Close your eyes and follow it: quick pulses as you breathe in, slow ones as you breathe out.'
              }
              on={guide}
              onChange={toggleGuide}
            />
          </div>
        </DetailBlock>

        <DetailBlock title="Heart rate alert" className="mt-8">
          <div className="mt-1">
            <ToggleLine
              icon="heart"
              title="Alert me when it is high"
              sub={
                !NATIVE
                  ? 'Works in the phone app, from the heart rate your watch shares with Health Connect.'
                  : alert.on
                    ? `A notification and a strong vibration above ${alert.limit} bpm.`
                    : 'Get a notification and a strong vibration when your heart rate goes above a number you choose.'
              }
              on={alert.on}
              onChange={() => void toggleAlert()}
              disabled={!NATIVE}
            />
            {alert.on && (
              <>
                <div className="flex min-h-14 items-center gap-4 py-2.5">
                  <span aria-hidden="true" className="w-7 shrink-0" />
                  <p id="alert-limit" className="min-w-0 flex-1 text-[1.0625rem] font-medium text-ink">
                    Alert me above
                  </p>
                  <button type="button" aria-label="5 bpm lower" disabled={alert.limit <= LIMIT_MIN} onClick={() => step(-5)} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-xl font-semibold text-ink outline-none active:scale-95 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
                    −
                  </button>
                  <span role="status" aria-labelledby="alert-limit" className="num w-20 text-center text-lg font-semibold text-ink">{`${alert.limit} bpm`}</span>
                  <button type="button" aria-label="5 bpm higher" disabled={alert.limit >= LIMIT_MAX} onClick={() => step(5)} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-xl font-semibold text-ink outline-none active:scale-95 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
                    +
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <HButton tone="soft" onClick={() => void test()}>
                    Send a test alert
                  </HButton>
                  {alert.limit !== DEFAULT_LIMIT && (
                    <button type="button" onClick={() => change({ ...alert, limit: DEFAULT_LIMIT })} className="text-sm font-semibold text-ink underline underline-offset-2">
                      Back to {DEFAULT_LIMIT}
                    </button>
                  )}
                </div>
                <p className="mt-3 text-[0.9375rem] leading-snug text-ink-2">
                  It uses the newest heart rate your watch has shared with Health Connect, checked every 20 seconds while the app is running, and only when that reading is under 10 minutes old. Exercise raises it too, so pick a number above your usual workout rate.
                </p>
              </>
            )}
          </div>
        </DetailBlock>

        <p className="mt-9 text-[0.9375rem] leading-snug text-ink-2">Stop if you feel dizzy. This is relaxation, not medical advice.</p>
      </div>
  )
}
