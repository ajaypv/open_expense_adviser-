import { useEffect, useState } from 'react'
import { removeSolidBackground } from '../dress/imageCutout'

export interface MascotEntry {
  id: string
  num: string
  name: string
  emotion: string
  src: string
}

const RAW_GLOB = import.meta.glob('./mascots/*.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>

const EMOTION_WORDS = new Set([
  'happy', 'excited', 'angry', 'calm', 'shy', 'determined', 'chill', 'playful',
  'wise', 'joyful', 'friendly', 'cool', 'sleepy', 'fired', 'up', 'zen', 'proud',
  'surprised', 'mischievous', 'gentle', 'bold', 'reassuring', 'hyper', 'loyal',
  'thoughtful', 'driven', 'unbothered', 'steady', 'tired', 'cheerful', 'fabulous',
  'confident', 'kind', 'energetic', 'curious', 'cozy', 'eager', 'delighted',
  'hardworking', 'chatty', 'alert', 'strong', 'relaxed', 'optimistic', 'magical',
  'clever', 'focused', 'festive', 'creative', 'dreamy',
])

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const MASCOTS: MascotEntry[] = Object.entries(RAW_GLOB)
  .map(([path, src]) => {
    const file = path.split('/').pop() ?? path
    const base = file.replace(/\.png$/i, '')
    const parts = base.split('_')
    const num = parts[0] ?? '00'
    const rest = parts.slice(1)
    let splitIdx = rest.length - 1
    if (rest.length >= 2 && rest[rest.length - 2] === 'fired' && rest[rest.length - 1] === 'up') {
      splitIdx = rest.length - 2
    } else {
      for (let i = rest.length - 1; i >= 1; i--) {
        if (!EMOTION_WORDS.has(rest[i])) {
          splitIdx = i + 1
          break
        }
      }
    }
    const name = rest.slice(0, splitIdx).map(titleCase).join(' ')
    const emotion = rest.slice(splitIdx).map(titleCase).join(' ')
    return { id: base, num, name, emotion, src }
  })
  .sort((a, b) => a.num.localeCompare(b.num))

const cutoutCache = new Map<string, string>()

export function useCutoutSrc(rawSrc: string, id: string): string {
  const [src, setSrc] = useState<string>(() => cutoutCache.get(id) ?? rawSrc)

  useEffect(() => {
    const cached = cutoutCache.get(id)
    if (cached) {
      setSrc(cached)
      return
    }
    let alive = true
    void removeSolidBackground(rawSrc, 26)
      .then((cut) => {
        cutoutCache.set(id, cut)
        if (alive) setSrc(cut)
      })
      .catch(() => {
        /* keep original if canvas fails */
      })
    return () => {
      alive = false
    }
  }, [rawSrc, id])

  return src
}

function MascotItem({
  mascot,
  index,
  selected,
  onSelect,
}: {
  mascot: MascotEntry
  index: number
  selected: boolean
  onSelect: (m: MascotEntry) => void
}) {
  const [hops, setHops] = useState(0)
  const imgSrc = useCutoutSrc(mascot.src, mascot.id)

  return (
    <button
      type="button"
      onClick={() => {
        setHops((h) => h + 1)
        onSelect(mascot)
      }}
      aria-label={`${mascot.name} (${mascot.emotion})`}
      aria-pressed={selected}
      className="group relative flex w-[108px] shrink-0 snap-center flex-col items-center focus:outline-none active:scale-95 transition-transform"
    >
      <div
        key={hops}
        className={hops > 0 ? 'pip-hop' : undefined}
        style={{ transformOrigin: 'center bottom' }}
      >
        <div
          style={{
            animation: 'mascot-float 3.2s ease-in-out infinite',
            animationDelay: `${(index % 6) * 0.35}s`,
            transformOrigin: '50% 88%',
          }}
          className={`relative flex h-[104px] w-[104px] items-end justify-center ${
            selected ? 'drop-shadow-[0_10px_22px_rgba(34,211,238,0.45)]' : 'drop-shadow-[0_8px_14px_rgba(0,0,0,0.28)]'
          }`}
        >
          <img
            src={imgSrc}
            alt={mascot.name}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-contain select-none"
          />
        </div>
      </div>

      {/* Subtle floating name & emotion pill */}
      <span
        className={`mt-1 inline-flex max-w-full flex-col items-center rounded-full px-2.5 py-0.5 text-center backdrop-blur-md transition-colors ${
          selected
            ? 'bg-cyan-400/25 text-ink shadow-[0_0_0_1px_rgba(34,211,238,0.65)]'
            : 'bg-surface/55 text-ink shadow-[0_0_0_1px_var(--ring)]'
        }`}
      >
        <span className="max-w-[92px] truncate text-[10.5px] font-semibold leading-tight">
          {mascot.emotion}
        </span>
        <span className="max-w-[92px] truncate text-[9px] text-ink-2 leading-tight">
          {mascot.name}
        </span>
      </span>
    </button>
  )
}

interface MascotCarouselProps {
  selectedId: string | null
  onSelect: (mascot: MascotEntry) => void
}

export function MascotCarousel({ selectedId, onSelect }: MascotCarouselProps) {
  if (MASCOTS.length === 0) return null

  return (
    <div className="relative -mx-5 mt-1">
      <style>{`
        @keyframes mascot-float {
          0%, 100% { transform: translateY(0px) rotate(-1.5deg) scaleY(1); }
          50% { transform: translateY(-6px) rotate(1.5deg) scaleY(1.028); }
        }
      `}</style>
      <div className="flex items-center justify-between px-5 pb-1.5">
        <span className="text-[11px] font-semibold tracking-wide text-ink-2 uppercase">
          Mood squad · {MASCOTS.length}
        </span>
        <span className="text-[11px] text-ink-2">Swipe → to pick yours</span>
      </div>
      <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-5 pt-2 pb-3 [scrollbar-width:none]">
        {MASCOTS.map((m, i) => (
          <MascotItem
            key={m.id}
            mascot={m}
            index={i}
            selected={selectedId === m.id}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  )
}
