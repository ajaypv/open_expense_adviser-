import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bike, Check, ChevronRight, Dumbbell, Eye, Flame, Footprints, Ghost, Globe, Heart, Moon, Sparkles, Waves } from 'lucide-react'
import type { Person } from './data'
import { PIP_ASSETS } from './pipAssets'
import pantherUrl from './panther-mascot.png'
import { MASCOTS, useCutoutSrc, type MascotEntry } from './MascotCarousel'

interface SquadBearStageProps {
  friends: Person[]
  onOpenPerson: (id: string) => void
}

type VisibilityMode = 'friends' | 'nearby' | 'ghost'
type LiveState = 'live' | 'invite' | 'earlier'

interface ActivityMeta {
  state: LiveState
  label: string
  detail: string
  streak: number
  Icon: typeof Dumbbell
}

const AUTO_STATES: ActivityMeta[] = [
  { state: 'live', label: 'Run', detail: 'Run · 5.2 km', streak: 9, Icon: Flame },
  { state: 'live', label: 'Walk', detail: 'Walk · 22m', streak: 5, Icon: Footprints },
  { state: 'earlier', label: 'Sleep', detail: 'Sleep · 7h 15m', streak: 11, Icon: Moon },
  { state: 'invite', label: 'Cycle', detail: '5:30 PM · Join', streak: 4, Icon: Bike },
  { state: 'earlier', label: 'Yoga', detail: 'Yoga · 30m', streak: 7, Icon: Sparkles },
  { state: 'earlier', label: 'Swim', detail: '6.4k steps', streak: 8, Icon: Waves },
  { state: 'live', label: 'Gym', detail: 'Gym · 42m', streak: 14, Icon: Dumbbell },
  { state: 'earlier', label: 'Cardio', detail: '9.4k steps', streak: 3, Icon: Heart },
]

/** Organic character size hierarchy so the squad feels like a lively group lineup instead of identical tiles */
function mascotSizeClass(name: string, index: number): string {
  const n = name.toLowerCase()
  if (n.includes('bear') || n.includes('gorilla') || n.includes('elephant') || n.includes('giraffe') || n.includes('moose') || n.includes('hippo') || n.includes('lion')) {
    return 'h-[140px] w-[132px]'
  }
  if (n.includes('duck') || n.includes('frog') || n.includes('hamster') || n.includes('bee') || n.includes('ladybug') || n.includes('hedgehog') || n.includes('bat') || n.includes('squirrel')) {
    return 'h-[98px] w-[96px]'
  }
  if (n.includes('koala') || n.includes('owl') || n.includes('penguin') || n.includes('axolotl') || n.includes('seal') || n.includes('turtle') || n.includes('corgi') || n.includes('gecko')) {
    return 'h-[112px] w-[108px]'
  }
  return index % 3 === 0 ? 'h-[130px] w-[122px]' : index % 3 === 1 ? 'h-[118px] w-[112px]' : 'h-[106px] w-[102px]'
}

const SQUAD_NAMES = [
  'Kabir', 'Tara', 'Sana', 'Vihaan', 'Ananya', 'Reyansh', 'Ishita', 'Aarav',
  'Riya', 'Karan', 'Neha', 'Arjun', 'Diya', 'Siddharth', 'Meera', 'Rohan',
  'Kavya', 'Dev', 'Zara', 'Noah', 'Maya', 'Priya', 'Mina', 'Sam',
  'Vikram', 'Nisha', 'Aditya', 'Pooja', 'Harsh', 'Simran',
]

const MY_MASCOT_KEY = 'connect.myMascot'
const VISIBILITY_KEY = 'connect.visibility'

function EyelidOverlay({ left, top, width, height, delay }: { left: string; top: string; width: string; height: string; delay: string }) {
  return (
    <div style={{ left, top, width, height }} className="absolute rounded-full overflow-hidden pointer-events-none z-20">
      <div
        style={{
          transformOrigin: 'top center',
          animation: 'pip-blink-top 3.6s ease-in-out infinite',
          animationDelay: delay,
          background: 'linear-gradient(180deg, #3D73DA 0%, #2B5EC4 72%, #1D459B 100%)',
        }}
        className="w-full h-[64%] rounded-b-[45%] shadow-[0_2px_4px_rgba(12,30,78,0.35)]"
      />
      <div
        style={{
          transformOrigin: 'bottom center',
          animation: 'pip-blink-bot 3.6s ease-in-out infinite',
          animationDelay: delay,
          background: 'linear-gradient(0deg, #3B70D6 0%, #2758BD 78%, #1C4397 100%)',
        }}
        className="absolute bottom-0 inset-x-0 h-[44%] rounded-t-[45%]"
      />
    </div>
  )
}

function OnboardingHeroBear({ label, widthClass, hopCount }: { label: string; widthClass: string; hopCount: number }) {
  return (
    <div className={hopCount > 0 ? 'pip-hop' : undefined} key={hopCount} style={{ transformOrigin: 'center bottom' }}>
      <div
        style={{
          aspectRatio: '680 / 614',
          animation: 'pip-sway-center 2.9s ease-in-out infinite',
          transformOrigin: '50% 85%',
          WebkitMaskImage: 'linear-gradient(180deg, #000 0%, #000 76%, transparent 100%)',
          maskImage: 'linear-gradient(180deg, #000 0%, #000 76%, transparent 100%)',
        }}
        className={`relative shrink-0 ${widthClass} select-none pointer-events-none drop-shadow-[0_12px_20px_rgba(0,0,0,0.28)]`}
      >
        <img src={PIP_ASSETS['pip-hero']} alt={label} draggable={false} className="w-full h-full object-contain select-none" />
        <EyelidOverlay left="33.0%" top="23.8%" width="13.2%" height="13.2%" delay="0s" />
        <EyelidOverlay left="59.0%" top="23.8%" width="16.2%" height="15.0%" delay="0s" />
      </div>
    </div>
  )
}

function FiercePanther({ label, strikeCount }: { label: string; strikeCount: number }) {
  return (
    <div key={strikeCount} className={strikeCount > 0 ? 'panther-strike' : undefined} style={{ transformOrigin: 'center bottom' }}>
      <div style={{ animation: 'panther-prowl 2.6s ease-in-out infinite', transformOrigin: '50% 92%' }} className="relative w-[132px] sm:w-[144px] select-none pointer-events-none">
        <img src={pantherUrl} alt={label} draggable={false} className="w-full h-auto object-contain select-none drop-shadow-[0_10px_22px_rgba(245,158,11,0.3)]" />
        <div style={{ left: '34.4%', top: '20.2%', width: '10.4%', height: '6.8%', transform: 'rotate(11deg)' }} className="absolute rounded-[40%] overflow-hidden pointer-events-none z-20">
          <div style={{ transformOrigin: 'top center', animation: 'panther-blink 3.2s ease-in-out infinite', animationDelay: '0.6s', background: 'linear-gradient(180deg, #16161C 0%, #262630 75%, #0F0F14 100%)' }} className="w-full h-full rounded-b-[40%]" />
        </div>
        <div style={{ left: '48.2%', top: '20.9%', width: '10.2%', height: '6.6%', transform: 'rotate(-9deg)' }} className="absolute rounded-[40%] overflow-hidden pointer-events-none z-20">
          <div style={{ transformOrigin: 'top center', animation: 'panther-blink 3.2s ease-in-out infinite', animationDelay: '0.6s', background: 'linear-gradient(180deg, #16161C 0%, #262630 75%, #0F0F14 100%)' }} className="w-full h-full rounded-b-[40%]" />
        </div>
      </div>
    </div>
  )
}

function emotionAnim(emotion: string): { idle: string; dur: string; tap: string } {
  const e = emotion.toLowerCase()
  if (e.includes('angry') || e.includes('fired') || e.includes('bold') || e.includes('driven') || e.includes('determined') || e.includes('strong') || e.includes('focused') || e.includes('hardworking')) {
    return { idle: 'anim-fierce', dur: '1.9s', tap: 'panther-strike' }
  }
  if (e.includes('excited') || e.includes('joyful') || e.includes('hyper') || e.includes('cheerful') || e.includes('playful') || e.includes('fabulous') || e.includes('happy') || e.includes('energetic') || e.includes('eager') || e.includes('delighted') || e.includes('festive') || e.includes('optimistic')) {
    return { idle: 'anim-bounce', dur: '1.65s', tap: 'tap-spin-hop' }
  }
  if (e.includes('sleepy') || e.includes('tired') || e.includes('chill') || e.includes('cozy') || e.includes('relaxed')) {
    return { idle: 'anim-sleepy', dur: '4.4s', tap: 'tap-gentle-pulse' }
  }
  if (e.includes('zen') || e.includes('calm') || e.includes('unbothered') || e.includes('gentle') || e.includes('steady') || e.includes('reassuring') || e.includes('kind') || e.includes('dreamy') || e.includes('magical')) {
    return { idle: 'anim-zen', dur: '4.0s', tap: 'tap-gentle-pulse' }
  }
  if (e.includes('shy') || e.includes('thoughtful') || e.includes('wise') || e.includes('loyal') || e.includes('curious') || e.includes('alert') || e.includes('clever') || e.includes('creative')) {
    return { idle: 'anim-tilt', dur: '3.3s', tap: 'pip-hop' }
  }
  if (e.includes('surprised') || e.includes('chatty')) {
    return { idle: 'anim-pop', dur: '2.2s', tap: 'tap-spin-hop' }
  }
  return { idle: 'anim-wiggle', dur: '2.4s', tap: 'pip-hop' }
}

/** High-contrast unified dark charcoal Top Pill: Rank + Name + Streak (selected gets crisp gold/cyan ring) */
function TopRankPill({
  rank,
  name,
  streak,
  selected = false,
  isYou = false,
}: {
  rank: number
  name: string
  streak?: number
  selected?: boolean
  isYou?: boolean
}) {
  return (
    <span
      className={`mb-2 inline-flex items-center gap-1 rounded-full bg-[#18181B]/85 px-2.5 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-md whitespace-nowrap transition-all ${
        selected
          ? 'ring-1 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
          : isYou
            ? 'ring-1 ring-cyan-400/70'
            : 'ring-1 ring-white/15'
      }`}
    >
      <span className="text-[9.5px] font-bold tabular-nums text-white/65">
        {isYou ? `${name} · #${rank}` : `#${rank} ${name}`}
      </span>
      {!isYou && typeof streak === 'number' && (
        <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold tabular-nums text-amber-300">
          🔥{streak}d
        </span>
      )}
    </span>
  )
}

/** Unified Bottom Activity Pill: Live Now / Open to Join / Idle or Your own step progress */
function BottomStatusPill({
  state,
  label,
  Icon,
  dashed = false,
}: {
  state: LiveState
  label: string
  Icon?: typeof Dumbbell
  dashed?: boolean
}) {
  if (state === 'live') {
    return (
      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[9.5px] font-semibold tabular-nums text-emerald-300 backdrop-blur-md ring-1 ring-emerald-400/50 whitespace-nowrap">
        <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
        {Icon && <Icon className="size-2.5" aria-hidden="true" />}
        {label}
      </span>
    )
  }
  if (state === 'invite') {
    return (
      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[9.5px] font-semibold tabular-nums text-cyan-200 backdrop-blur-md ring-1 ring-cyan-400/45 whitespace-nowrap">
        {Icon && <Icon className="size-2.5" aria-hidden="true" />}
        {label}
      </span>
    )
  }
  return (
    <span
      className={`mt-1 inline-flex items-center gap-1 rounded-full bg-[#18181B]/75 px-2.5 py-0.5 text-[9.5px] font-medium tabular-nums text-white/75 backdrop-blur-md whitespace-nowrap ${
        dashed ? 'border border-dashed border-white/25' : 'ring-1 ring-white/12'
      }`}
    >
      {Icon ? <Icon className="size-2.5 text-white/60" aria-hidden="true" /> : <Check className="size-2.5 text-white/50" aria-hidden="true" />}
      {label}
    </span>
  )
}

function SpotlightDisc({ active, color = 'rgba(251,191,36,0.5)' }: { active: boolean; color?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none -mt-2 h-2.5 w-16 rounded-full blur-[3px] transition-opacity duration-200 ${active ? 'opacity-100' : 'opacity-25'}`}
      style={{ background: `radial-gradient(ellipse, ${color}, transparent 72%)` }}
    />
  )
}

function stateAnim(label: string, fallbackEmotion: string): { idle: string; dur: string; tap: string } {
  const l = label.toLowerCase()
  if (l.includes('sleep')) return { idle: 'anim-sleepy', dur: '4.4s', tap: 'tap-gentle-pulse' }
  if (l.includes('yoga')) return { idle: 'anim-zen', dur: '4.0s', tap: 'tap-gentle-pulse' }
  if (l.includes('gym') || l.includes('cardio')) return { idle: 'anim-fierce', dur: '2.0s', tap: 'panther-strike' }
  if (l.includes('run') || l.includes('cycle')) return { idle: 'anim-bounce', dur: '1.65s', tap: 'tap-spin-hop' }
  if (l.includes('walk')) return { idle: 'anim-tilt', dur: '3.1s', tap: 'pip-hop' }
  return emotionAnim(fallbackEmotion)
}

function InlineMascotSlot({
  mascot,
  index,
  rank,
  friendName,
  meta,
  selected,
  dimmed,
  hopCount,
  onSelect,
}: {
  mascot: MascotEntry
  index: number
  rank: number
  friendName: string
  meta: ActivityMeta
  selected: boolean
  dimmed: boolean
  hopCount: number
  onSelect: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(index < 5)
  const imgSrc = useCutoutSrc(mascot.src, mascot.id)
  const anim = stateAnim(meta.label, mascot.emotion)
  const sizeClass = mascotSizeClass(mascot.name, index)

  // Only animate & smoothly transition characters currently visible in the viewport
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setVisible(entry.isIntersecting)
      },
      { rootMargin: '0px 80px 0px 80px', threshold: 0.01 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      aria-label={`${friendName}: ${meta.detail}`}
      aria-pressed={selected}
      className={`group relative flex shrink-0 snap-center flex-col items-center focus:outline-none transition-all duration-300 px-1.5 ${
        selected ? 'scale-[1.08] z-20 opacity-100' : dimmed ? 'opacity-75 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <TopRankPill rank={rank} name={friendName} streak={meta.streak} selected={selected} />

      <div key={hopCount} className={hopCount > 0 ? anim.tap : undefined} style={{ transformOrigin: 'center bottom' }}>
        <div
          style={{
            animation: visible ? `${anim.idle} ${anim.dur} ease-in-out infinite` : 'none',
            animationDelay: `${(index % 7) * 0.28}s`,
            transformOrigin: '50% 88%',
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={`flex ${sizeClass} items-end justify-center drop-shadow-[0_10px_18px_rgba(0,0,0,0.32)]`}
        >
          <img src={imgSrc} alt={friendName} loading="lazy" draggable={false} className="h-full w-full object-contain select-none" />
        </div>
      </div>

      <SpotlightDisc active={selected} color={meta.state === 'live' ? 'rgba(16,185,129,0.65)' : 'rgba(251,191,36,0.5)'} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${meta.state}-${meta.detail}`}
          initial={visible ? { opacity: 0, y: 5, scale: 0.94 } : false}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={visible ? { opacity: 0, y: -5, scale: 0.94 } : undefined}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <BottomStatusPill state={meta.state} label={meta.detail} Icon={meta.Icon} />
        </motion.div>
      </AnimatePresence>
    </button>
  )
}

/**
 * Single transparent, box-free horizontal scrollable squad stage at the top of Connect.
 * - Unified high-contrast dark charcoal Top Pills (#rank Name · 🔥streak)
 * - Consistent Bottom Pills (🟢 Icon Activity · Metric | ✓ Steps/Time | 👟 Your steps even in Ghost mode)
 * - Selection spotlight (1.08× scale, bright ground ring, unselected dimmed to 75%)
 * - Contextual Floating Action Dock (▲ caret, active -> Hype/Match, idle -> Nudge/Challenge)
 * - 32px right-edge scroll fade & clear Ghost ON toggle state
 */
export function SquadBearStage({ friends, onOpenPerson }: SquadBearStageProps) {
  const [hops, setHops] = useState<Record<string, number>>({})
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(MY_MASCOT_KEY)
    } catch {
      return null
    }
  })
  const [visibility, setVisibility] = useState<VisibilityMode>(() => {
    try {
      const v = localStorage.getItem(VISIBILITY_KEY)
      return v === 'nearby' || v === 'ghost' ? v : 'friends'
    } catch {
      return 'friends'
    }
  })
  const [activeSlot, setActiveSlot] = useState<{
    key: string
    name: string
    personId: string | null
    isLive: boolean
  } | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  // Auto-cycle multi-activity states (sleep, walk, run, gym, yoga) smoothly every 4.5s
  const [cycleTick, setCycleTick] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setCycleTick((t) => t + 1), 4500)
    return () => window.clearInterval(id)
  }, [])

  const rightFriend = friends[1] ?? null

  const triggerHop = (key: string) => setHops((h) => ({ ...h, [key]: (h[key] ?? 0) + 1 }))

  const cycleVisibility = () => {
    const order: VisibilityMode[] = ['friends', 'nearby', 'ghost']
    const next = order[(order.indexOf(visibility) + 1) % order.length]
    setVisibility(next)
    try {
      localStorage.setItem(VISIBILITY_KEY, next)
    } catch {
      /* ignore */
    }
  }

  const sendReaction = (emoji: string, label: string) => {
    if (!activeSlot) return
    setToastMsg(`${emoji} ${label} sent to ${activeSlot.name}!`)
    setActiveSlot(null)
    window.setTimeout(() => setToastMsg(null), 2200)
  }

  // Distinct default mascot for "You" so you never clone Kabir (#1 bear)
  const selectedMascot = selectedId ? MASCOTS.find((m) => m.id === selectedId) ?? null : null
  const customCenterSrc = useCutoutSrc(selectedMascot?.src ?? '', selectedMascot?.id ?? 'default')

  const handleSelectMascot = (m: MascotEntry, friendName: string, personId: string | null, isLive: boolean) => {
    setHops((h) => ({ ...h, [m.id]: (h[m.id] ?? 0) + 1 }))
    setActiveSlot({ key: m.id, name: friendName, personId, isLive })
    setSelectedId(m.id)
    try {
      localStorage.setItem(MY_MASCOT_KEY, m.id)
    } catch {
      /* ignore */
    }
  }

  const hasSelection = Boolean(activeSlot)
  const isGhost = visibility === 'ghost'
  const VisIcon = isGhost ? Ghost : visibility === 'nearby' ? Globe : Eye
  const visLabel = isGhost ? 'Ghost · On' : visibility === 'nearby' ? 'Nearby' : 'Friends'

  return (
    <section aria-label="Your nearby squad" className="relative -mx-5 -my-2 overflow-visible bg-transparent">
      <style>{`
        @keyframes pip-sway-center {
          0%, 100% { transform: translateY(0px) rotate(-3deg) scaleY(1) scaleX(1); }
          50% { transform: translateY(-9px) rotate(1.5deg) scaleY(1.032) scaleX(0.982); }
        }
        @keyframes pip-hop-anim {
          0% { transform: translateY(0) rotate(0deg) scaleY(1); }
          30% { transform: translateY(-22px) rotate(-6deg) scaleY(1.06); }
          55% { transform: translateY(0) rotate(5deg) scaleY(0.94); }
          78% { transform: translateY(-8px) rotate(-2deg) scaleY(1.02); }
          100% { transform: translateY(0) rotate(0deg) scaleY(1); }
        }
        @keyframes panther-prowl {
          0%, 100% { transform: translateY(0px) rotate(1deg) scaleY(1) scaleX(1); }
          45% { transform: translateY(-5px) rotate(-2.5deg) scaleY(1.04) scaleX(0.975); }
          65% { transform: translateY(-2px) rotate(0.5deg) scaleY(0.97) scaleX(1.03); }
        }
        @keyframes panther-strike-anim {
          0% { transform: translateX(0) translateY(0) rotate(0deg) scale(1); }
          22% { transform: translateX(-14px) translateY(-12px) rotate(-7deg) scale(1.08); }
          48% { transform: translateX(4px) translateY(2px) rotate(4deg) scale(0.96); }
          72% { transform: translateX(-4px) translateY(-4px) rotate(-2deg) scale(1.02); }
          100% { transform: translateX(0) translateY(0) rotate(0deg) scale(1); }
        }
        @keyframes anim-bounce {
          0%, 100% { transform: translateY(0) scaleX(1.04) scaleY(0.96); }
          30% { transform: translateY(-13px) scaleX(0.96) scaleY(1.06) rotate(-2deg); }
          55% { transform: translateY(0) scaleX(1.05) scaleY(0.94); }
          78% { transform: translateY(-6px) scaleX(0.98) scaleY(1.03) rotate(2deg); }
        }
        @keyframes anim-fierce {
          0%, 100% { transform: translateX(0) translateY(0) rotate(0deg) scale(1); }
          20% { transform: translateX(-3px) translateY(-4px) rotate(-4deg) scale(1.04); }
          38% { transform: translateX(3px) translateY(-2px) rotate(3deg) scale(1.02); }
          55% { transform: translateX(-2px) translateY(0) rotate(-2deg) scale(0.98); }
          75% { transform: translateX(2px) translateY(-5px) rotate(2deg) scale(1.05); }
        }
        @keyframes anim-zen {
          0%, 100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-10px) scale(1.03); }
        }
        @keyframes anim-sleepy {
          0%, 100% { transform: translateY(0) rotate(-4deg) scaleY(0.98); }
          45% { transform: translateY(2px) rotate(4deg) scaleY(0.95); }
          70% { transform: translateY(-3px) rotate(0deg) scaleY(1.01); }
        }
        @keyframes anim-tilt {
          0%, 100% { transform: rotate(-6deg) translateX(-2px); }
          50% { transform: rotate(6deg) translateX(2px) translateY(-4px); }
        }
        @keyframes anim-pop {
          0%, 72%, 100% { transform: scale(1) translateY(0); }
          80% { transform: scale(1.1) translateY(-10px); }
          90% { transform: scale(0.95) translateY(0); }
        }
        @keyframes anim-wiggle {
          0%, 100% { transform: rotate(0deg) translateY(0); }
          20% { transform: rotate(-7deg) translateY(-3px); }
          40% { transform: rotate(7deg) translateY(-5px); }
          60% { transform: rotate(-4deg) translateY(-2px); }
          80% { transform: rotate(4deg) translateY(0); }
        }
        @keyframes tap-spin-hop-anim {
          0% { transform: translateY(0) rotate(0deg) scale(1); }
          35% { transform: translateY(-24px) rotate(10deg) scale(1.1); }
          65% { transform: translateY(0) rotate(-6deg) scale(0.94); }
          100% { transform: translateY(0) rotate(0deg) scale(1); }
        }
        @keyframes tap-gentle-pulse-anim {
          0% { transform: scale(1); }
          45% { transform: scale(1.08) translateY(-8px); }
          100% { transform: scale(1); }
        }
        .pip-hop { animation: pip-hop-anim 0.56s cubic-bezier(0.22, 1, 0.36, 1) 1; }
        .panther-strike { animation: panther-strike-anim 0.58s cubic-bezier(0.22, 1, 0.36, 1) 1; }
        .tap-spin-hop { animation: tap-spin-hop-anim 0.54s cubic-bezier(0.22, 1, 0.36, 1) 1; }
        .tap-gentle-pulse { animation: tap-gentle-pulse-anim 0.6s ease-in-out 1; }
        @keyframes pip-blink-top {
          0%, 44%, 52%, 100% { transform: scaleY(0); }
          47%, 49% { transform: scaleY(1.08); }
        }
        @keyframes pip-blink-bot {
          0%, 44%, 52%, 100% { transform: scaleY(0); }
          47%, 49% { transform: scaleY(1.08); }
        }
        @keyframes panther-blink {
          0%, 42%, 50%, 82%, 90%, 100% { transform: scaleY(0); }
          45%, 47% { transform: scaleY(1.15); }
          85%, 87% { transform: scaleY(1.15); }
        }
      `}</style>

      {/* Top privacy bar with distinct active Ghost ON state */}
      <div className="flex items-center justify-between px-5 pb-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-2">
          <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
          3 out right now
        </span>
        <button
          type="button"
          onClick={cycleVisibility}
          aria-pressed={isGhost}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md active:scale-95 transition-all ${
            isGhost
              ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/60'
              : visibility === 'nearby'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                : 'bg-[#18181B]/80 text-white ring-1 ring-white/15'
          }`}
          aria-label="Toggle visibility privacy mode"
        >
          <VisIcon className="size-3" aria-hidden="true" />
          <span>{visLabel}</span>
        </button>
      </div>

      {/* Horizontal row wrapper with 32px right-edge scroll fade */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-30 w-8"
          style={{ background: 'linear-gradient(to left, var(--bg), transparent)' }}
        />

        <div className="relative z-20 flex snap-x snap-mandatory items-end gap-2 overflow-x-auto px-4 pt-3 pb-2 pr-10 min-h-[196px] [scrollbar-width:none]">
          {/* You slot (anchored first, always shows your real steps even in Ghost mode) */}
          <button
            type="button"
            onClick={() => {
              triggerHop('center')
              cycleVisibility()
            }}
            className={`group relative flex shrink-0 snap-center flex-col items-center focus:outline-none transition-all duration-200 px-1 ${
              hasSelection ? 'opacity-80 hover:opacity-100' : 'opacity-100'
            }`}
            style={{ zIndex: 15 }}
            aria-label="You (tap to cycle visibility)"
          >
            <TopRankPill rank={5} name="You" isYou />
            <div className={isGhost ? 'opacity-75' : 'opacity-100'}>
              {selectedMascot ? (
                <div key={hops.center ?? 0} className={(hops.center ?? 0) > 0 ? 'pip-hop' : undefined} style={{ transformOrigin: 'center bottom' }}>
                  <img
                    src={customCenterSrc}
                    alt={selectedMascot.name}
                    draggable={false}
                    style={{ animation: 'pip-sway-center 2.9s ease-in-out infinite', transformOrigin: '50% 88%' }}
                    className="h-[132px] w-[124px] object-contain select-none drop-shadow-[0_12px_20px_rgba(34,211,238,0.28)]"
                  />
                </div>
              ) : (
                <OnboardingHeroBear label="You" widthClass="w-[132px] sm:w-[144px]" hopCount={hops.center ?? 0} />
              )}
            </div>
            <SpotlightDisc active={!hasSelection} color="rgba(34,211,238,0.55)" />
            <BottomStatusPill state="earlier" label="3.0k steps" Icon={Footprints} dashed={isGhost} />
          </button>

          {/* #1 Rohan (Fierce Panther — LIVE NOW #1) */}
          <button
            type="button"
            onClick={() => {
              triggerHop('right')
              setActiveSlot({ key: 'rohan', name: rightFriend?.name?.split(' ')[0] ?? 'Rohan', personId: rightFriend?.id ?? null, isLive: true })
            }}
            className={`group relative flex shrink-0 snap-center flex-col items-center focus:outline-none transition-all duration-200 px-1 ${
              activeSlot?.key === 'rohan' ? 'scale-[1.08] z-20 opacity-100' : hasSelection ? 'opacity-75 hover:opacity-100' : 'opacity-100'
            }`}
            aria-label="Interact with Rohan"
          >
            <TopRankPill rank={1} name={rightFriend?.name?.split(' ')[0] ?? 'Rohan'} streak={18} selected={activeSlot?.key === 'rohan'} />
            <FiercePanther label={rightFriend?.name ?? 'Rohan'} strikeCount={hops.right ?? 0} />
            <SpotlightDisc active={activeSlot?.key === 'rohan'} color="rgba(251,191,36,0.75)" />
            <BottomStatusPill state="live" label="Gym · 54m" Icon={Dumbbell} />
          </button>

          {/* All 60 full-body mascots with varied sizes & auto-cycling activity states */}
          {MASCOTS.map((m, i) => {
            const fname = friends[i + 2]?.name?.split(' ')[0] ?? SQUAD_NAMES[i % SQUAD_NAMES.length]
            const baseIdx = (i + cycleTick) % AUTO_STATES.length
            const meta = AUTO_STATES[baseIdx]
            // Keep strictly 3 live dots total across the row (Rohan + index 0 + index 1)
            const effectiveMeta: ActivityMeta =
              i === 0
                ? { ...AUTO_STATES[cycleTick % 2 === 0 ? 0 : 6], state: 'live' }
                : i === 1
                  ? { ...AUTO_STATES[cycleTick % 2 === 0 ? 1 : 0], state: 'live' }
                  : meta.state === 'live'
                    ? { ...meta, state: 'earlier', detail: cycleTick % 2 === 0 ? 'Sleep · 7h 15m' : '6.4k steps', Icon: cycleTick % 2 === 0 ? Moon : Footprints }
                    : meta
            const isSel = activeSlot?.key === m.id
            return (
              <InlineMascotSlot
                key={m.id}
                mascot={m}
                index={i}
                rank={i + 2}
                friendName={fname}
                meta={effectiveMeta}
                selected={isSel}
                dimmed={hasSelection && !isSel}
                hopCount={hops[m.id] ?? 0}
                onSelect={() => handleSelectMascot(m, fname, friends[i + 2]?.id ?? null, effectiveMeta.state === 'live')}
              />
            )
          })}
        </div>
      </div>

      {/* Contextual Floating Action Dock with upward caret ▲ */}
      {(activeSlot || toastMsg) && (
        <div className="mt-2 flex flex-col items-center px-5">
          {toastMsg ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/45 backdrop-blur-md">
              {toastMsg}
            </span>
          ) : activeSlot ? (
            <div className="relative inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-[#18181B]/90 px-3 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-1 ring-white/15 backdrop-blur-md">
              <span
                aria-hidden="true"
                className="absolute -top-1.5 left-1/2 -translate-x-1/2 size-2.5 rotate-45 bg-[#18181B] border-l border-t border-white/15"
              />
              <span className="px-1.5 text-xs font-semibold text-white">{activeSlot.name}</span>
              {activeSlot.isLive ? (
                <>
                  <button type="button" onClick={() => sendReaction('🔥', 'Hype')} className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 active:scale-95">
                    🔥 Hype
                  </button>
                  <button type="button" onClick={() => sendReaction('💪', 'Match workout')} className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 active:scale-95">
                    💪 Match
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => sendReaction('⚡', 'Nudge')} className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 active:scale-95">
                    ⚡ Nudge
                  </button>
                  <button type="button" onClick={() => sendReaction('👋', 'Challenge')} className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 active:scale-95">
                    👋 Challenge
                  </button>
                </>
              )}
              {activeSlot.personId && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPerson(activeSlot.personId!)
                    setActiveSlot(null)
                  }}
                  className="inline-flex items-center gap-0.5 rounded-full bg-[var(--c-accent)] px-2.5 py-1 text-xs font-semibold text-[var(--c-accent-ink)] active:scale-95"
                >
                  Profile
                  <ChevronRight className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}
