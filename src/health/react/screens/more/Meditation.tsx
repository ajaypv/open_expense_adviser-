import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import { breathingRate, rmssd, summarize, type LiveSample, type SessionSummary } from '../../../data/liveHeart'
import { connectSensor, disconnectSensor, liveGaps, setHeartbeatHaptics, useHeartbeatHaptics, useLiveSensor } from '../../../core/liveSensor'
import { findSensors, heartSensorAvailable, readyForSensor, type SensorFound } from '../../../../native/heartSensor'
import { HButton, HCard, HCardHead, HSheet } from '../../ui'
import { Small, Switch } from './common'

const KEY = 'h2ai.meditation.v1'
/** Intervals from the last minute are what the live breathing and variability are worked out from. */
const WINDOW_MS = 60_000

interface Sitting extends SessionSummary {
  at: number
}

const past = (): Sitting[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? (v as Sitting[]) : []
  } catch {
    return []
  }
}
const remember = (s: Sitting) => {
  try {
    localStorage.setItem(KEY, JSON.stringify([s, ...past()].slice(0, 30)))
  } catch {
    /* storage full or off: the summary is still on screen */
  }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const mins = (s: number) => (s < 90 ? `${Math.round(s)} sec` : `${Math.round(s / 60)} min`)

type Phase = 'idle' | 'finding' | 'connecting' | 'live' | 'done'

/** The heart rate across the sitting as one soft line. */
function Line({ samples, seconds }: { samples: LiveSample[]; seconds: number }) {
  if (samples.length < 2) return null
  const vals = samples.map((s) => s.bpm)
  const lo = Math.min(...vals) - 2
  const hi = Math.max(...vals) + 2
  const w = 300
  const h = 80
  const span = Math.max(1, seconds * 1000)
  const pts = samples.map((s) => `${((s.t / span) * w).toFixed(1)},${(h - ((s.bpm - lo) / (hi - lo)) * h).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-20 w-full" role="img" aria-label={`Heart rate from ${Math.min(...vals)} to ${Math.max(...vals)} beats a minute`} preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke="var(--h-heart)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Figure({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="flex-1 rounded-2xl bg-surface-2 px-3 py-3 text-center">
      <b className="num block text-2xl font-medium leading-none text-ink">
        {value}
        {unit && <span className="ml-0.5 text-sm font-normal text-ink-2">{unit}</span>}
      </b>
      <span className="mt-1 block text-xs text-ink-2">{label}</span>
    </div>
  )
}

function Result({ s, before }: { s: SessionSummary; before?: Sitting }) {
  const drop = s.startBpm !== null && s.endBpm !== null ? s.endBpm - s.startBpm : null
  const hrvUp = s.hrvStart !== null && s.hrvEnd !== null ? s.hrvEnd - s.hrvStart : null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Figure value={s.avgBpm !== null ? String(s.avgBpm) : '–'} unit="bpm" label="Average" />
        <Figure value={s.minBpm !== null ? String(s.minBpm) : '–'} unit="bpm" label="Lowest" />
        <Figure value={s.breaths !== null ? String(Math.round(s.breaths)) : '–'} unit="/min" label="Breathing" />
      </div>
      <ul className="flex flex-col gap-1.5 text-[0.9375rem] text-ink">
        {drop !== null && (
          <li>
            {Math.abs(drop) < 2
              ? `Your heart rate stayed steady, about ${s.endBpm} beats a minute.`
              : drop < 0
                ? `Your heart rate settled from ${s.startBpm} to ${s.endBpm} beats a minute.`
                : `Your heart rate went from ${s.startBpm} up to ${s.endBpm} beats a minute.`}
          </li>
        )}
        {s.hrv !== null && (
          <li>
            {hrvUp !== null && Math.abs(hrvUp) >= 3
              ? `Heart rate variability ${hrvUp > 0 ? 'rose' : 'fell'} from ${s.hrvStart} to ${s.hrvEnd} ms${hrvUp > 0 ? ', a sign of relaxing.' : '.'}`
              : `Heart rate variability averaged ${s.hrv} ms.`}
          </li>
        )}
        {s.breaths !== null && <li>You breathed about {Math.round(s.breaths)} times a minute{s.breaths <= 8 ? ', slow and deep.' : '.'}</li>}
        {!s.hasIntervals && <li className="text-ink-2">This sensor sends only the heart rate, with no beat-to-beat gaps, so variability and breathing could not be worked out. A chest strap (such as a Polar H10) sends them.</li>}
        {before && before.avgBpm !== null && s.avgBpm !== null && <li className="text-ink-2">Last time: {before.avgBpm} beats a minute on average, {mins(before.seconds)}.</li>}
      </ul>
    </div>
  )
}

/**
 * A meditation sitting with a Bluetooth heart rate sensor (a chest strap, or a band or watch that shares the standard "Heart Rate" service):
 * live heart rate, and from the gaps between beats the heart rate variability and the breathing rate, then a short summary. Read straight over
 * Bluetooth, so it is live to the second instead of waiting for Health Connect. Everything stays on the phone.
 */
export function MeditationCard() {
  const available = heartSensorAvailable()
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [found, setFound] = useState<SensorFound[]>([])
  const [all, setAll] = useState(false)
  const [vars, setVars] = useState<{ hrv: number | null; breaths: number | null }>({ hrv: null, breaths: null })
  const [elapsed, setElapsed] = useState(0)
  const [result, setResult] = useState<SessionSummary | null>(null)
  const [err, setErr] = useState('')
  const [history, setHistory] = useState<Sitting[]>(() => past())

  const live = useLiveSensor()
  const beatOn = useHeartbeatHaptics()
  const stopScan = useRef<(() => Promise<void>) | null>(null)
  const started = useRef(0)
  const samples = useRef<LiveSample[]>([])
  const phaseRef = useRef<Phase>('idle')
  phaseRef.current = phase

  const stopLooking = async () => {
    await stopScan.current?.().catch(() => undefined)
    stopScan.current = null
  }
  useEffect(() => () => void stopLooking(), [])

  /** The beat gaps since the sitting began; `from` limits to the last part. */
  const gapsSince = (from: number) => liveGaps().filter((g) => g.t >= from).map((g) => g.ms)

  // Each reading while the sitting is on goes into the sitting; the first one starts the clock.
  useEffect(() => {
    if (live.status !== 'live' || !live.bpm) return
    if (phaseRef.current === 'connecting') {
      started.current = Date.now()
      setPhase('live')
    }
    if (phaseRef.current === 'live' || phaseRef.current === 'connecting') samples.current.push({ t: Math.max(0, live.at - started.current), bpm: live.bpm })
  }, [live.packets]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (live.status === 'lost' && phaseRef.current === 'live') {
      toast('The sensor disconnected. Your sitting so far is saved.')
      void finish()
    }
  }, [live.status]) // eslint-disable-line react-hooks/exhaustive-deps

  // The clock and the live variability / breathing (worked out every few seconds from the last minute of intervals).
  useEffect(() => {
    if (phase !== 'live') return
    const id = window.setInterval(() => {
      const recent = gapsSince(Date.now() - WINDOW_MS)
      const v = rmssd(recent)
      setVars({ hrv: v !== null ? Math.round(v) : null, breaths: breathingRate(recent) })
    }, 2000)
    const tick = window.setInterval(() => setElapsed((Date.now() - started.current) / 1000), 500)
    return () => {
      window.clearInterval(id)
      window.clearInterval(tick)
    }
  }, [phase])

  async function search() {
    setErr('')
    setFound([])
    setAll(false)
    setPhase('finding')
    try {
      await readyForSensor()
      stopScan.current = await findSensors((s) => setFound((f) => (f.some((x) => x.id === s.id) ? f : [...f, s])), 15)
      window.setTimeout(() => {
        if (phaseRef.current === 'finding') void stopLooking()
      }, 16_000)
    } catch (e) {
      setErr(errText(e))
      setPhase('idle')
    }
  }

  async function begin(s: { id: string; name: string }) {
    haptics.tap()
    await stopLooking()
    samples.current = []
    setVars({ hrv: null, breaths: null })
    setElapsed(0)
    started.current = Date.now()
    if (live.status === 'live' && live.id === s.id) {
      // Already connected from the heart page: start counting from now.
      setPhase('live')
      return
    }
    setPhase('connecting')
    try {
      await connectSensor(s.id, s.name)
      window.setTimeout(() => {
        if (phaseRef.current === 'connecting') {
          setErr('Connected, but no heart rate came. On a Galaxy Fit3 start a workout on the band first, make sure it is on your skin, and that no other app holds it.')
          void disconnectSensor()
          setPhase('idle')
        }
      }, 20_000)
    } catch (e) {
      setErr(`Could not connect. ${errText(e)}`)
      setPhase('idle')
    }
  }

  async function finish() {
    const seconds = Math.max(1, (Date.now() - started.current) / 1000)
    const rr = gapsSince(started.current)
    await disconnectSensor()
    const s = summarize(samples.current, rr, seconds)
    if (samples.current.length >= 5) {
      remember({ ...s, at: Date.now() })
      setHistory(past())
      setResult(s)
      setPhase('done')
    } else {
      setErr('The sitting was too short to show anything.')
      setPhase('idle')
    }
  }

  function close() {
    if (phase === 'live') void finish()
    else {
      void stopLooking()
      if (phase === 'connecting') void disconnectSensor()
    }
    setOpen(false)
    if (phase !== 'done') setPhase('idle')
  }

  const bpm = live.bpm
  const contact = live.contact
  const shown = all ? found : found.filter((s) => s.likely)
  const beat = bpm ? Math.min(1.5, Math.max(0.5, 60 / bpm)) : 1
  const sittings = history.length

  return (
    <HCard>
      <HCardHead icon="heart" label="Meditation" />
      {!available ? (
        <p className="mt-2 text-ink-2">Meditation with a heart rate sensor works in the Android app, over Bluetooth.</p>
      ) : (
        <>
          <p className="mt-2 text-ink-2">
            Sit with a Bluetooth heart rate sensor and watch your heart rate, heart rate variability and breathing change as you settle. Read live over Bluetooth, and kept on this phone.
          </p>
          {sittings > 0 && history[0].avgBpm !== null && (
            <Small>
              Last sitting: {mins(history[0].seconds)}, {history[0].avgBpm} beats a minute on average{history[0].breaths !== null ? `, ${Math.round(history[0].breaths)} breaths a minute` : ''}.
            </Small>
          )}
          <div className="mt-3">
            <HButton
              onClick={() => {
                setResult(null)
                setErr('')
                setPhase('idle')
                setOpen(true)
              }}
            >
              Start a sitting
            </HButton>
          </div>
        </>
      )}

      <HSheet open={open} onClose={close} title="Meditation" variant="page">
        <div className="flex flex-col gap-4 pb-8">
          {(phase === 'idle' || phase === 'finding') && (
            <>
              <p className="text-ink-2">
                Put the sensor on and keep it close. Chest straps (Polar H10, H9 and others) share beat-to-beat gaps, which breathing and variability are worked out from. A band or watch may share only the heart rate.
              </p>
              {err && <p role="alert" className="text-[var(--danger,#d33)]">{err}</p>}
              {phase === 'idle' ? (
                <HButton onClick={() => void search()}>Find my sensor</HButton>
              ) : (
                <>
                  <p className="text-ink-2" aria-live="polite">{shown.length ? 'Choose your sensor' : 'Looking for sensors nearby…'}</p>
                  <div className="flex flex-col gap-2">
                    {shown.map((s) => (
                      <button key={s.id} type="button" onClick={() => void begin(s)} className="flex min-h-12 items-center justify-between rounded-2xl bg-surface-2 px-4 text-left active:opacity-80">
                        <span className="font-medium text-ink">{s.name}</span>
                        <span className="text-sm text-ink-2">{s.rssi !== null ? `${s.rssi} dBm` : 'Start'}</span>
                      </button>
                    ))}
                  </div>
                  {!all && found.length > shown.length && (
                    <button type="button" onClick={() => setAll(true)} className="text-left text-sm font-medium text-ink underline underline-offset-2">
                      Show {found.length - shown.length} other nearby {found.length - shown.length === 1 ? 'device' : 'devices'}
                    </button>
                  )}
                  <Small>Galaxy Fit3: first start a workout on the band, or turn on continuous heart rate, since it only shares its heart rate then. Nothing showing? Close Galaxy Wearable and Samsung Health, move the band closer and look again.</Small>
                  <HButton tone="soft" onClick={() => void search()}>Look again</HButton>
                </>
              )}
            </>
          )}

          {phase === 'connecting' && <p className="py-10 text-center text-ink-2" aria-live="polite">Connecting and waiting for your heart rate…</p>}

          {phase === 'live' && (
            <>
              <div className="relative mx-auto my-4 grid size-56 place-items-center" role="img" aria-label={`${bpm ?? 0} beats a minute`}>
                {[0, 1].map((i) => (
                  <motion.span
                    key={i}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full"
                    style={{ boxShadow: 'inset 0 0 0 1.5px var(--h-heart)', background: 'color-mix(in srgb, var(--h-heart) 8%, transparent)' }}
                    animate={{ scale: [1 - i * 0.12, 1.08 - i * 0.12, 1 - i * 0.12], opacity: [0.55 - i * 0.2, 0.9 - i * 0.3, 0.55 - i * 0.2] }}
                    transition={{ duration: beat, repeat: Infinity, ease: 'easeInOut', delay: i * 0.12 }}
                  />
                ))}
                <span className="relative text-center">
                  <b className="num block text-[3.75rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-heart)]">{bpm ?? '–'}</b>
                  <span className="mt-1 block text-[0.9375rem] text-ink-2">beats a minute</span>
                </span>
              </div>
              <p className="text-center text-lg tabular-nums text-ink" aria-label="Time so far">{clock(elapsed)}</p>
              <div className="flex gap-2">
                <Figure value={vars.breaths !== null ? String(Math.round(vars.breaths)) : '–'} unit="/min" label="Breathing" />
                <Figure value={vars.hrv !== null ? String(vars.hrv) : '–'} unit="ms" label="Variability" />
              </div>
              <Small>
                {contact === false
                  ? 'The sensor says it is not touching your skin. Adjust it.'
                  : vars.hrv === null && elapsed < 45
                    ? 'Breathing and variability appear after about 30 seconds of sitting still.'
                    : vars.hrv === null
                      ? 'This sensor sends no beat-to-beat gaps, so only the heart rate can be shown.'
                      : 'Breathing is the rhythm in your heartbeat, worked out over the last minute.'}
              </Small>
              <Switch label="Feel my heartbeat" detail="The phone taps with each beat, in time with your heart rate. Hold it in your hand or rest it on your chest." checked={beatOn} onChange={setHeartbeatHaptics} />
              <HButton onClick={() => void finish()}>End the sitting</HButton>
            </>
          )}

          {phase === 'done' && result && (
            <>
              <p className="text-ink-2">{mins(result.seconds)} sitting</p>
              <Line samples={samples.current} seconds={result.seconds} />
              <Result s={result} before={history[1]} />
              <HButton
                onClick={() => {
                  setResult(null)
                  setPhase('idle')
                }}
              >
                Sit again
              </HButton>
            </>
          )}
        </div>
      </HSheet>
    </HCard>
  )
}
