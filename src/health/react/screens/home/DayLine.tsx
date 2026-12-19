import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Loader2Icon, Maximize2Icon, Volume2Icon } from 'lucide-react'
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
import { homeDeck } from '../../../data/quotes'
import { useHealthUi } from '../../HealthUi'
import { useSpeaker } from '../../kit/useSpeaker'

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

/** A press that stays this long without moving opens all the quotes; a drag this far sideways is a swipe. */
const HOLD_MS = 520
const SWIPE_PX = 44
const HINT_KEY = 'h2ai.quotes.hint'
const readHinted = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return true
  }
}

/** How a quote is drawn: a short one large in three rows, a long one in more, longer rows (the canvas shrinks it to fit what is left). */
const layoutOf = (text: string) => (text.length <= 45 ? { per: 20, rows: 3, size: 40 } : { per: 24, rows: 5, size: 34 })

/**
 * The line of the day, drawn large on a canvas that bends under a finger or a pointer (WarpText), in the space under "Today at a glance".
 * It is the first of a short stack: swipe it sideways for the next quote from the bundled ones (and back), hold it to open them all on a page of
 * their own, with a voice. Tapping the words reads them aloud (the line of the day from the sound kept with it, a quote from the sound kept for
 * it or made on the spot) and tapping again stops it. Where there is no WebGL (or no observers, as in the tests) the words are plain text, and
 * still tappable and swipeable.
 */
export function DayLine({ data }: { data: AppData }) {
  const { line, audio, speak } = useDayLine(data)
  const day = dayKey(useToday())
  const { openSheet } = useHealthUi()
  const usable = typeof ResizeObserver !== 'undefined' && typeof IntersectionObserver !== 'undefined'
  const speaker = useSpeaker()
  const [making, setMaking] = useState(false)
  const [hinted, setHinted] = useState(readHinted)
  const [at, setAt] = useState({ day, n: 0 })

  // The stack: the line of the day, then today's short quotes (not the one that is already the line).
  const deck = useMemo(() => homeDeck(day).filter((q) => q.text !== line), [day, line])
  const total = deck.length + 1
  const n = at.day === day ? at.n % total : 0
  const quote = n > 0 ? deck[n - 1] : null
  const shown = quote ? quote.text : line

  // Another card, another day, or leaving the page stops what is playing.
  useEffect(() => {
    speaker.stop()
  }, [n, line, speaker.stop])

  const seen = () => {
    if (hinted) return
    setHinted(true)
    try {
      localStorage.setItem(HINT_KEY, '1')
    } catch { /* blocked */ }
  }
  const go = (step: number) => {
    seen()
    haptics.select()
    setAt({ day, n: (n + step + total) % total })
  }
  const open = () => {
    seen()
    haptics.medium()
    openSheet('quotes', { line: line ?? undefined, id: quote?.id ?? 'day' })
  }

  const gesture = useRef<{ x: number; y: number; timer: number } | null>(null)
  // The click that follows a swipe or a hold is not a tap.
  const swallow = useRef(false)
  const clear = () => {
    if (gesture.current) window.clearTimeout(gesture.current.timer)
    gesture.current = null
  }
  useEffect(() => clear, [])

  if (line === null || shown === null) return null

  const press = async () => {
    if (making) return
    haptics.tap()
    if (speaker.playing || speaker.busy) return speaker.stop()
    if (quote) return speaker.say(quote.id, quote.text)
    if (audio) return speaker.play(audio)
    if (!gatewayKey.get()) {
      toast('Add your AI Gateway key to hear the line read aloud.')
      return
    }
    setMaking(true)
    try {
      speaker.play(await speak())
    } catch (e) {
      toast(`Could not read the line aloud. ${errText(e)}`)
    } finally {
      setMaking(false)
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      go(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go(-1)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      void press()
    }
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    clear()
    swallow.current = false
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      timer: window.setTimeout(() => {
        gesture.current = null
        swallow.current = true
        open()
      }, HOLD_MS),
    }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g) return
    // Moving more than a few pixels is no longer a hold.
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) window.clearTimeout(g.timer)
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    clear()
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swallow.current = true
      go(dx < 0 ? 1 : -1)
    }
  }

  const { per, rows, size } = layoutOf(shown)
  const busy = making || speaker.busy
  const playing = speaker.playing

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={playing ? 'Stop reading' : `Read aloud: ${shown}. Swipe sideways for another quote, hold to open them all.`}
      aria-pressed={playing}
      aria-busy={busy}
      onClick={() => {
        if (swallow.current) {
          swallow.current = false
          return
        }
        void press()
      }}
      onKeyDown={onKey}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={clear}
      onContextMenu={(e) => e.preventDefault()}
      // Sideways is the swipe; up and down stay the page's own scrolling.
      className="relative h-full cursor-pointer touch-pan-y select-none rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      {usable ? (
        <WarpText
          // A new line is a new canvas, so it takes its intro again instead of redrawing in place.
          key={shown}
          text={balanced(shown, per, rows)}
          color="currentColor"
          className="text-ink"
          style={{ height: '100%', minHeight: 0 }}
          fontSize={size}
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
        <p className="flex h-full items-center text-[1.75rem] font-medium leading-tight tracking-tight text-ink">{shown}</p>
      )}
      {/* A small sign while it is being made or played, so the tap is seen to have done something; else a hint, until it has been used once. */}
      {(busy || playing) && (
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 flex items-center gap-1.5 text-xs text-ink-2">
          {busy ? <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" /> : <Volume2Icon className="size-4" />}
          {busy ? 'Getting the voice' : 'Tap to stop'}
        </span>
      )}
      {!busy && !playing && !hinted && (
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 text-xs text-ink-2">
          Swipe for more · hold to open
        </span>
      )}
      <button
        type="button"
        aria-label="Open all quotes"
        onClick={(e) => {
          e.stopPropagation()
          open()
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-0 right-0 grid size-9 place-items-center rounded-full text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <Maximize2Icon aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}
