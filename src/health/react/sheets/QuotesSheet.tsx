import { useEffect, useMemo, useRef, useState } from 'react'
import { Volume2Icon, VolumeXIcon } from 'lucide-react'
import WarpText from '@/components/WarpText'
import { haptics } from '../../core/haptics'
import { dayKey } from '../../core/util'
import { balanced } from '../../data/dayLine'
import { gatewayKey } from '../../data/gemini'
import { todaysDeck } from '../../data/quotes'
import { HButton, HSheet } from '../ui'
import { useSpeaker } from '../kit/useSpeaker'
import type { SheetViewProps } from './index'

interface Slide { id: string; text: string; author?: string; pack?: string }

const VOICE_KEY = 'h2ai.quotes.voice'
const readVoice = () => {
  try {
    return localStorage.getItem(VOICE_KEY) !== '0'
  } catch {
    return true
  }
}

/** How long a slide has to stay in front before it is read to you, so a quick scroll past does not make a voice for each one. */
export const DWELL_MS = 700

/** The quote drawn large: a short one in few rows, a long one in more. */
const layoutOf = (text: string) => (text.length <= 60 ? { per: 18, rows: 4, size: 46 } : text.length <= 120 ? { per: 22, rows: 6, size: 40 } : { per: 26, rows: 8, size: 36 })

/**
 * All the quotes, one to a screen, on a page of their own: scroll down for the next. The one in front is drawn on the bending canvas (WarpText,
 * the others are plain words until their turn, so only one canvas runs) over a slowly drifting glow, and is read aloud in the voice chosen under
 * More once it has been in front for a moment. The speaker button in the header turns the voice on and off (it is remembered); the Listen button
 * reads the quote again. Opened from the line on Home it starts at that line or quote: the day's line first (when there is one), then today's
 * quotes in their order for the day.
 */
export default function QuotesSheet({ onClose, props }: SheetViewProps) {
  const day = dayKey(new Date())
  const line = typeof props.line === 'string' ? props.line : ''
  const slides = useMemo<Slide[]>(() => {
    const out: Slide[] = line ? [{ id: 'day', text: line, pack: 'Today' }] : []
    for (const q of todaysDeck(day)) if (q.text !== line) out.push({ id: q.id, text: q.text, author: q.author, pack: q.pack })
    return out
  }, [day, line])
  const first = Math.max(0, slides.findIndex((s) => s.id === props.id))
  const [active, setActive] = useState(first)
  const [voiceOn, setVoiceOn] = useState(readVoice)
  const [scrolled, setScrolled] = useState(false)
  const speaker = useSpeaker()
  const scroller = useRef<HTMLDivElement>(null)
  const usable = typeof IntersectionObserver !== 'undefined' && typeof ResizeObserver !== 'undefined'
  const soundId = (s: Slide) => (s.id === 'day' ? `day-${day}` : s.id)

  // Open on the slide that was asked for.
  useEffect(() => {
    const el = scroller.current?.children[first] as HTMLElement | undefined
    const id = requestAnimationFrame(() => el?.scrollIntoView?.({ block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [first])

  // Which slide is in front: the one that is at least 60% in view.
  useEffect(() => {
    const root = scroller.current
    if (!root || !usable) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const i = Number((e.target as HTMLElement).dataset.index)
          if (Number.isFinite(i)) setActive(i)
        }
      },
      { root, threshold: 0.6 },
    )
    Array.from(root.children).forEach((c) => io.observe(c))
    return () => io.disconnect()
  }, [slides.length, usable])

  // Read the quote in front once it has stayed there a moment, and stop when it is scrolled away.
  const { say, stop } = speaker
  useEffect(() => {
    const s = slides[active]
    if (!voiceOn || !s) {
      stop()
      return
    }
    const id = window.setTimeout(() => void say(soundId(s), s.text, true), DWELL_MS)
    return () => {
      window.clearTimeout(id)
      stop()
    }
    // soundId only depends on the day, which the slides already do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, voiceOn, slides, say, stop])

  const toggleVoice = () => {
    haptics.select()
    const next = !voiceOn
    setVoiceOn(next)
    try {
      localStorage.setItem(VOICE_KEY, next ? '1' : '0')
    } catch { /* blocked */ }
  }
  const noKey = voiceOn && !gatewayKey.get()
  const current = slides[active]

  return (
    <HSheet
      open
      onClose={onClose}
      title="Motivation"
      variant="page"
      fill
      actions={
        <button
          type="button"
          onClick={toggleVoice}
          aria-pressed={voiceOn}
          aria-label={voiceOn ? 'Turn the voice off' : 'Turn the voice on'}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 [@media(hover:hover)]:hover:bg-surface-2"
        >
          {voiceOn ? <Volume2Icon aria-hidden="true" className="size-5" /> : <VolumeXIcon aria-hidden="true" className="size-5" />}
        </button>
      }
    >
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl">
        {/* A slow glow that drifts behind the words (transform only, off for reduced motion). */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="quote-glow absolute -inset-1/4 bg-[radial-gradient(circle_at_30%_25%,color-mix(in_srgb,var(--h-heart)_28%,transparent),transparent_55%),radial-gradient(circle_at_75%_80%,color-mix(in_srgb,var(--ring)_60%,transparent),transparent_55%)]" />
        </div>
        <div
          ref={scroller}
          tabIndex={0}
          aria-label="Quotes. Scroll down for the next one."
          onScroll={() => setScrolled(true)}
          className="relative min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain [container-type:size] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((s, i) => {
            const { per, rows, size } = layoutOf(s.text)
            const on = i === active && usable
            return (
              <section key={s.id} data-index={i} aria-label={`Quote ${i + 1} of ${slides.length}`} className="flex h-[100cqh] min-h-[60dvh] snap-start snap-always flex-col justify-center px-6">
                <div className="h-[44cqh] min-h-40">
                  {on ? (
                    <WarpText
                      key={s.id}
                      text={balanced(s.text, per, rows)}
                      color="currentColor"
                      className="text-ink"
                      style={{ height: '100%', minHeight: 0 }}
                      fontSize={size}
                      fontWeight={600}
                      fontFamily="inherit"
                      letterSpacing="-0.03em"
                      lineHeight={1.1}
                      warpStrength={0.07}
                      refraction={0.012}
                      pointerStrength={0.3}
                      idleDrift={0.2}
                    />
                  ) : (
                    <p className="flex h-full items-center text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">{s.text}</p>
                  )}
                </div>
                <p className="mt-3 min-h-6 text-[0.9375rem] text-ink-2">{s.author ? `— ${s.author}` : s.pack}</p>
              </section>
            )
          })}
        </div>
        <div className="relative flex flex-col items-center gap-2 px-6 pb-3 pt-2 text-center">
          {noKey && <p className="text-xs text-ink-2">Add your AI Gateway key under More to hear the quotes read to you.</p>}
          {!scrolled && slides.length > 1 && <p aria-hidden="true" className="text-xs text-ink-2">Scroll down for the next quote</p>}
          <HButton
            tone="soft"
            className="min-w-40"
            onClick={() => {
              if (speaker.playing || speaker.busy) speaker.stop()
              else if (current) void speaker.say(soundId(current), current.text)
            }}
          >
            {speaker.busy ? 'Getting the voice' : speaker.playing ? 'Stop' : 'Listen'}
          </HButton>
        </div>
      </div>
    </HSheet>
  )
}
