import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Loader2Icon, Volume2Icon } from 'lucide-react'
import WarpText from '@/components/WarpText'
import { useToday } from '../../../../data/useToday'
import { app } from '../../../core/store'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { DEMO, dayKey, errText } from '../../../core/util'
import { balanced, makeDayLine, plainLine, saveLineAudio, todaysLine, type DayLine as Stored, type LineAudio } from '../../../data/dayLine'
import { chatKey, gatewayKey } from '../../../data/gemini'
import type { AppData } from '../../../data/health'
import { speakLine, speechVoice } from '../../../data/lineAudio'

/** When the AI was last asked for the day's line, by day: a try that failed is made again after a quarter of an hour, a good one never (it is kept). */
const asked = new Map<string, number>()
/** The same for the sound of the line. */
const voiced = new Map<string, number>()
const RETRY_MS = 15 * 60_000

const due = (tries: Map<string, number>, day: string) => {
  const before = tries.get(day)
  return before === undefined || Date.now() - before >= RETRY_MS
}

/**
 * The day's line: the one the AI wrote today if there is one (read from the database, or asked for once on the first look of the day), else
 * a plain one that stays the same all day. `line` is null for the moment it takes to look in the database, so a plain line is not shown
 * and then swapped for the kept one. `audio` is the line read aloud once the speech service has made it (it is kept with the AI's line, and
 * made after the line is shown when there is a Gateway key); `speak` makes it at once (a tap that comes first) and resolves with it.
 */
export function useDayLine(data: AppData | null): { line: string | null; ai: boolean; audio: LineAudio | null; speak: () => Promise<LineAudio> } {
  const day = dayKey(useToday())
  const [stored, setStored] = useState<Stored | null>(null)
  // The sound of a line that has no row of its own (the plain one): kept for this visit only.
  const [loose, setLoose] = useState<{ line: string; audio: LineAudio } | null>(null)
  // The day the database was last looked in: the kept line (or none) is only known for that day.
  const [looked, setLooked] = useState<string | null>(null)
  const have = stored && stored.day === day ? stored : null

  useEffect(() => {
    let live = true
    void todaysLine().then((l) => {
      if (!live) return
      setStored(l)
      setLooked(day)
    })
    return () => {
      live = false
    }
  }, [day])

  useEffect(() => {
    if (!data || have || looked !== day) return
    const key = chatKey()
    if (!key && !DEMO) return
    if (!due(asked, day)) return
    asked.set(day, Date.now())
    makeDayLine(key, app.data ?? data).then(
      (s) => {
        asked.set(day, Infinity)
        setStored(s)
      },
      () => {
        /* the plain line stays, and it is tried again later */
      },
    )
  }, [data, day, have, looked])

  const line = looked !== day ? null : (have?.line ?? plainLine(day))
  // A sound made in another voice than the one chosen now is not used: it is made again.
  const voice = speechVoice()
  const tried = `${day}|${voice}`
  const mine = (a: LineAudio | undefined | null) => (a && a.voice === voice ? a : null)
  const audio = mine(have?.audio) ?? (loose && loose.line === line ? mine(loose.audio) : null)

  /** Makes the sound of the line on show, keeps it (with the AI's line, when that is what it is), and returns it. */
  const speak = useCallback(async () => {
    if (!line) throw new Error('There is no line to read yet.')
    const a = await speakLine(line, voice)
    voiced.set(tried, Infinity)
    if (have && have.line === line) {
      setStored((cur) => (cur && cur.day === day && cur.line === line ? { ...cur, audio: a } : cur))
      void saveLineAudio(day, a).catch(() => {
        /* played this time, made again another day */
      })
    } else setLoose({ line, audio: a })
    return a
  }, [line, day, have, voice, tried])

  // The sound of the AI's line is made once it is on screen, so a tap plays it at once.
  const text = have?.line
  const hasAudio = !!mine(have?.audio)
  const speakRef = useRef(speak)
  speakRef.current = speak
  useEffect(() => {
    if (!text || hasAudio || !gatewayKey.get() || !due(voiced, tried)) return
    voiced.set(tried, Date.now())
    speakRef.current().catch(() => {
      /* no sound for now; tried again later */
    })
  }, [text, hasAudio, tried])

  return { line, ai: !!have, audio, speak }
}

/**
 * The line of the day, drawn large on a canvas that bends under a finger or a pointer (WarpText), in the space under "Today at a glance".
 * Tapping the words reads them aloud (from the sound kept with the line, or made on the spot) and tapping again stops it. Where there is no WebGL
 * (or no observers, as in the tests) the words are plain text, and still tappable.
 */
export function DayLine({ data }: { data: AppData }) {
  const { line, audio, speak } = useDayLine(data)
  const usable = typeof ResizeObserver !== 'undefined' && typeof IntersectionObserver !== 'undefined'
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const player = useRef<{ el: HTMLAudioElement; url: string } | null>(null)

  const stop = useCallback(() => {
    const p = player.current
    if (!p) return
    p.el.pause()
    URL.revokeObjectURL(p.url)
    player.current = null
    setPlaying(false)
  }, [])
  // Leaving the page, or a new line, stops what is playing.
  useEffect(() => stop, [stop, line])

  if (line === null) return null

  const play = (a: LineAudio) => {
    stop()
    const url = URL.createObjectURL(new Blob([a.data], { type: a.type }))
    const el = new Audio(url)
    player.current = { el, url }
    el.onended = stop
    el.onerror = stop
    setPlaying(true)
    el.play().catch(() => {
      stop()
      toast('Could not play the sound.')
    })
  }

  const press = async () => {
    if (busy) return
    haptics.tap()
    if (playing) return stop()
    if (audio) return play(audio)
    if (!gatewayKey.get()) {
      toast('Add your AI Gateway key to hear the line read aloud.')
      return
    }
    setBusy(true)
    try {
      play(await speak())
    } catch (e) {
      toast(`Could not read the line aloud. ${errText(e)}`)
    } finally {
      setBusy(false)
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    void press()
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={playing ? 'Stop reading today’s line' : `Read today’s line aloud: ${line}`}
      aria-pressed={playing}
      aria-busy={busy}
      onClick={() => void press()}
      onKeyDown={onKey}
      className="relative h-full cursor-pointer rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      {usable ? (
        <WarpText
          // A new line is a new canvas, so it takes its intro again instead of redrawing in place.
          key={line}
          text={balanced(line)}
          color="currentColor"
          className="text-ink"
          style={{ height: '100%', minHeight: 0 }}
          fontSize={40}
          fontWeight={600}
          fontFamily="inherit"
          letterSpacing="-0.03em"
          lineHeight={1.08}
          warpStrength={0.06}
          refraction={0.012}
          pointerStrength={0.3}
          idleDrift={0.15}
        />
      ) : (
        <p className="flex h-full items-center text-[1.75rem] font-medium leading-tight tracking-tight text-ink">{line}</p>
      )}
      {/* A small sign while it is being made or played, so the tap is seen to have done something. */}
      {(busy || playing) && (
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 flex items-center gap-1.5 text-xs text-ink-2">
          {busy ? <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" /> : <Volume2Icon className="size-4" />}
          {busy ? 'Getting the voice' : 'Tap to stop'}
        </span>
      )}
    </div>
  )
}
