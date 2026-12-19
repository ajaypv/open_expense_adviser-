import { useEffect, useId, useRef, type ReactNode } from 'react'
import { interestOf, photoOf, type Person } from './data'
import { KIND_ICON } from './activityIcons'

/** Icons used by the Places Map's controls and card (Remix Icon, Apache 2.0). 24 by 24, drawn in the current colour. */
const Icon = ({ d, className }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d={d} />
  </svg>
)
export const ExpandIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M21 3H13.5L16.5429 6.04289L13.2929 9.29289L14.7071 10.7071L17.9571 7.45711L21 10.5V3ZM3 21H10.5L7.45711 17.9571L10.7071 14.7071L9.29289 13.2929L6.04289 16.5429L3 13.5V21Z" />
)
export const CollapseIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M20.5 11.0001H13V3.50008L16.0429 6.54297L19.2929 3.29297L20.7071 4.70718L17.4571 7.95718L20.5 11.0001ZM3.50008 13H11.0001V20.5L7.95718 17.4571L4.70718 20.7071L3.29297 19.2929L6.54297 16.0429L3.50008 13Z" />
)
export const PlusIcon = ({ className }: { className?: string }) => <Icon className={className} d="M11 11V5H13V11H19V13H13V19H11V13H5V11H11Z" />
export const MinusIcon = ({ className }: { className?: string }) => <Icon className={className} d="M5 11V13H19V11H5Z" />
export const InfoIcon = ({ className }: { className?: string }) => (
  <Icon className={className} d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM11 7H13V9H11V7ZM11 11H13V17H11V11Z" />
)
/** The map's glass: a pale (or dark) frosted pill that the map shows through. */
export const glass = (dark: boolean) =>
  dark ? 'bg-[#171717]/60 text-neutral-50 backdrop-blur-md shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]' : 'bg-white/60 text-neutral-950 backdrop-blur-md shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.9),0_1px_6px_rgba(0,0,0,0.08)]'

/** A round glass button for the corner of the map. */
export function MapButton({ label, onClick, dark, children, disabled, className = '' }: { label: string; onClick: () => void; dark: boolean; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      className={`flex size-9 cursor-pointer items-center justify-center rounded-full outline-none transition-opacity duration-150 focus-visible:ring-2 disabled:cursor-default disabled:opacity-40 ${glass(dark)} ${className}`}
    >
      {children}
    </button>
  )
}

/** Zoom in and out in one glass pill with a thin divider, like the reference. */
export function ZoomPill({ dark, onIn, onOut }: { dark: boolean; onIn: () => void; onOut: () => void }) {
  const btn = 'flex w-10 cursor-pointer items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset'
  return (
    <div role="group" aria-label="Zoom" className={`flex h-9 items-stretch overflow-hidden rounded-full ${glass(dark)}`}>
      <button type="button" aria-label="Zoom in" onClick={onIn} onPointerDown={(e) => e.stopPropagation()} className={`${btn} rounded-s-full ps-0.5`}>
        <PlusIcon className="size-5" />
      </button>
      <span aria-hidden="true" className={`w-px shrink-0 ${dark ? 'bg-neutral-50/15' : 'bg-neutral-950/15'}`} />
      <button type="button" aria-label="Zoom out" onClick={onOut} onPointerDown={(e) => e.stopPropagation()} className={`${btn} rounded-e-full pe-0.5`}>
        <MinusIcon className="size-5" />
      </button>
    </div>
  )
}

/** The map's pin: a glass speech bubble with a small tail, a soft shadow and a light edge, holding the match. */
export function PinShape({ dark, onPress, label, children, width = 43 }: { dark: boolean; onPress: () => void; label: string; children: ReactNode; width?: number }) {
  const uid = useId().replace(/:/g, '')
  const a = width - 15
  const l = width / 2
  const d = `M${a} 0C${a + 8.2843} 0 ${width} 6.71573 ${width} 15C${width} 23.2843 ${a + 8.2843} 30 ${a} 30H${l + 5.4697}L${l + 0.1572} 35.3135L${l - 5.1562} 30H15C6.71573 30 0 23.2843 0 15C0 6.71573 6.71573 0 15 0H${a}Z`
  const edge = dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.6)'
  return (
    <button
      type="button"
      onClick={onPress}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={label}
      className="group relative block cursor-pointer rounded-full outline-none transition-[scale] duration-200 ease-out hover:scale-110 focus-visible:scale-110 focus-visible:ring-2"
      style={{ width, height: 35.3135, transformOrigin: `${width / 2 + 0.1572}px 35.3135px` }}
    >
      <svg width={width + 32} height={67.3135} viewBox={`-16 -12 ${width + 32} 67.3135`} className="pointer-events-none absolute -left-4 -top-3 overflow-visible" aria-hidden="true">
        <defs>
          <filter id={`s${uid}`} x="-16" y="-12" width={width + 32} height="67.3135" filterUnits="userSpaceOnUse">
            <feGaussianBlur in="SourceAlpha" stdDeviation="1" result="b1" />
            <feOffset in="b1" dy="1" result="o1" />
            <feFlood floodOpacity="0.08" result="c1" />
            <feComposite in="c1" in2="o1" operator="in" result="s1" />
            <feGaussianBlur in="SourceAlpha" stdDeviation="8" result="b2" />
            <feOffset in="b2" dy="4" result="o2" />
            <feFlood floodOpacity="0.09" result="c2" />
            <feComposite in="c2" in2="o2" operator="in" result="s2" />
            <feMerge result="m"><feMergeNode in="s2" /><feMergeNode in="s1" /></feMerge>
            <feComposite in="m" in2="SourceAlpha" operator="out" />
          </filter>
        </defs>
        <path d={d} filter={`url(#s${uid})`} />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 backdrop-blur-[6px]"
        style={{ clipPath: `path("${d}")`, background: dark ? 'rgba(23,23,23,0.6)' : 'rgba(219,234,254,0.42)' }}
      />
      <svg width={width} height={35.3135} viewBox={`0 0 ${width} 35.3135`} className="pointer-events-none absolute inset-0" aria-hidden="true">
        <defs>
          <linearGradient id={`e${uid}`} x1="0" y1="0" x2={(width / 43) * 49.27} y2="20.79" gradientUnits="userSpaceOnUse">
            <stop stopColor={edge} />
            <stop offset="0.4393" stopColor="white" stopOpacity="0" />
            <stop offset="1" stopColor={edge} />
          </linearGradient>
          <clipPath id={`c${uid}`}><path d={d} /></clipPath>
        </defs>
        <path d={d} fill="none" stroke={`url(#e${uid})`} strokeWidth="2" clipPath={`url(#c${uid})`} />
      </svg>
      {children}
    </button>
  )
}

/** The pin for one person: their activity's icon, in that activity's colour. */
export function PlacePin({ person: p, dark, onPress, width = 43 }: { person: Person; dark: boolean; onPress: () => void; width?: number }) {
  const Icon = KIND_ICON[p.interests[0]]
  return (
    <PinShape dark={dark} onPress={onPress} width={width} label={`${p.name}, ${interestOf(p.interests[0]).label}, ${p.km} km away`}>
      <span className="absolute inset-x-0 top-[5px] flex justify-center" style={{ color: dark ? '#fff' : `color-mix(in oklab, ${interestOf(p.interests[0]).color} 85%, #000)` }}>
        <Icon size={20} strokeWidth={2.3} aria-hidden="true" />
      </span>
    </PinShape>
  )
}

/** Several pins that would sit on top of each other, as one bubble with how many it holds. Tap it to zoom in and tell them apart. */
export function ClusterPin({ count, dark, onPress }: { count: number; dark: boolean; onPress: () => void }) {
  return (
    <PinShape dark={dark} onPress={onPress} width={47} label={`${count} people close together. Tap to zoom in`}>
      <span className={`absolute inset-x-0 top-[5px] text-center text-[0.9375rem] font-bold tabular-nums ${dark ? 'text-white' : 'text-neutral-900'}`}>{count}</span>
    </PinShape>
  )
}

/** The card a pin turns into when it is picked: a photo, the name, the match with a star, and the distance with a pin. */
export function PlaceCard({ person: p, dark, onPress, selected = true, ring = false, className = 'origin-bottom' }: { person: Person; dark: boolean; onPress: () => void; selected?: boolean; ring?: boolean; className?: string }) {
  const tint = interestOf(p.interests[0]).color
  return (
    <button
      type="button"
      onClick={onPress}
      onPointerDown={(e) => e.stopPropagation()}
      aria-pressed={selected}
      aria-label={`${p.name}, ${p.km} km away, ${p.fit}% match${selected ? '. Tap to close' : ''}`}
      className={`block w-[146px] ${className} ${ring ? 'ring-2 ring-[#3b86e8]' : ''} cursor-pointer overflow-hidden rounded-2xl p-1.5 pb-1.5 text-start outline-none transition-[scale] duration-200 ease-out hover:scale-105 focus-visible:scale-105 focus-visible:ring-2 ${
        dark ? 'bg-[#171717]/80 text-neutral-50 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]' : 'bg-white/80 text-neutral-950 shadow-[inset_0_0_0_0.5px_#fff]'
      } backdrop-blur-[6px]`}
    >
      <span className="relative block size-[134px] overflow-hidden rounded-[10px]" style={{ background: `linear-gradient(135deg, ${tint}, color-mix(in oklab, ${tint} 40%, white))` }}>
        <img src={photoOf(p.id)} alt="" draggable={false} className="size-full object-cover object-center" onError={(e) => (e.currentTarget.style.display = 'none')} />
      </span>
      <span className="mt-2 block truncate px-1 text-[0.8125rem] font-medium leading-[1.125rem]">{p.name}</span>
    </button>
  )
}

/**
 * The first-open reveal: a liquid-glass wave that rolls out from the bottom-left corner across the map, a frosted band that bends what is under it,
 * with a soft rainbow edge and a lavender haze behind it. It is driven by one number from 0 to 1 and plays once.
 */
export function GlassSweep({ dark, duration = 2100, onDone }: { dark: boolean; duration?: number; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const glassEl = useRef<HTMLDivElement>(null)
  const ringEl = useRef<HTMLDivElement>(null)
  const hazeEl = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const w = el.clientWidth
    const h = el.clientHeight
    const ox = -0.05 * w
    const oy = 1.05 * h
    const far = Math.hypot(w * 1.1, h * 1.1) * 1.25
    const smooth = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    const band = (r: number, bw: number) =>
      `radial-gradient(circle at ${ox}px ${oy}px, transparent ${Math.max(0, r - bw)}px, #000 ${Math.max(0, r - bw * 0.45)}px, #000 ${r}px, transparent ${r + bw * 0.25}px)`
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration)
      const p = 1 - Math.pow(1 - t, 2.2)
      const r = p * far
      const bw = 60 + r * 0.16
      const env = smooth(0, 0.16, t) * (1 - smooth(0.7, 1, t))
      const mask = band(r, bw)
      if (glassEl.current) {
        glassEl.current.style.maskImage = mask
        glassEl.current.style.opacity = String(env)
      }
      if (ringEl.current) {
        ringEl.current.style.maskImage = band(r, bw * 0.7)
        ringEl.current.style.opacity = String(env * 0.55)
      }
      if (hazeEl.current) {
        const core = dark ? 'rgba(96,72,176,0.34)' : 'rgba(244,238,255,0.55)'
        const edge = dark ? 'rgba(64,96,184,0.22)' : 'rgba(206,218,255,0.32)'
        hazeEl.current.style.background = `radial-gradient(circle at ${ox}px ${oy}px, transparent 0, ${core} ${r * 0.5}px, ${edge} ${r * 0.86}px, transparent ${r}px)`
        hazeEl.current.style.opacity = String(env)
      }
      if (t < 1) raf = requestAnimationFrame(tick)
      else onDone()
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [dark, duration, onDone])
  const ring = 'conic-gradient(from 45deg at -5% 105%, #70C1FF 0%, #FF9F68 14%, #FFF4E6 26%, #FFFFFF 33%, #BFE6FF 42%, #6FA8FF 52%, #A77BFF 64%, #70FFF5 80%, #70C1FF 100%)'
  return (
    <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3] overflow-hidden">
      <div ref={hazeEl} className="absolute inset-0" style={{ mixBlendMode: dark ? 'screen' : 'normal', opacity: 0 }} />
      <div ref={glassEl} className="absolute inset-0" style={{ backdropFilter: 'blur(2.5px) saturate(1.7) brightness(1.08)', WebkitBackdropFilter: 'blur(2.5px) saturate(1.7) brightness(1.08)', opacity: 0 }} />
      <div ref={ringEl} className="absolute inset-0" style={{ background: ring, filter: 'blur(3px)', mixBlendMode: dark ? 'screen' : 'normal', opacity: 0 }} />
    </div>
  )
}

/**
 * A liquid-glass rim for a rounded panel: a thin edge that is bright where light would catch it (top left, bottom right) and clear between, an
 * inner glow along the inside of the edge, and a hair of highlight at the top, so the panel reads as a pane of glass lying on the page.
 */
export function GlassRim({ dark, radius = 32 }: { dark: boolean; radius?: number }) {
  const hi = dark ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)'
  const lo = dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)'
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5]" style={{ borderRadius: radius }}>
      {/* The edge: a 1.5px ring painted with a gradient, so it is bright on two opposite corners and faint on the others. */}
      <div
        className="absolute inset-0"
        style={{
          borderRadius: radius,
          padding: 1.5,
          background: `linear-gradient(135deg, ${hi} 0%, ${lo} 28%, ${lo} 62%, ${hi} 100%)`,
          WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
          WebkitMaskComposite: 'xor',
          mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
        }}
      />
      {/* The liquid inside the edge: a soft glow that thickens toward the corners, and a highlight along the top. */}
      <div
        className="absolute inset-0"
        style={{
          borderRadius: radius,
          boxShadow: dark
            ? 'inset 0 0 22px rgba(255,255,255,0.10), inset 0 2px 3px rgba(255,255,255,0.22), inset 0 -3px 8px rgba(255,255,255,0.06)'
            : 'inset 0 0 22px rgba(255,255,255,0.45), inset 0 2px 3px rgba(255,255,255,0.85), inset 0 -3px 8px rgba(255,255,255,0.35)',
        }}
      />
    </div>
  )
}

/** Minutes to walk `km` at an easy 5 km an hour, never less than one. */
export const walkMinutes = (km: number) => Math.max(1, Math.round((km / 5) * 60))

/**
 * What the map says about the person you have picked, in place of a second photo (their face is already in the rail and in the card below):
 * where they are, and how long a walk it is to them, in a small glass callout over their pin. Tap it to put it away.
 */
export function PinCallout({ person: p, dark, onPress }: { person: Person; dark: boolean; onPress: () => void }) {
  const tint = interestOf(p.interests[0]).color
  const where = p.status.includes(' · ') ? p.status.split(' · ')[1] : p.status
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onPress}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={`${p.name} is ${where}, ${walkMinutes(p.km)} minutes on foot. Tap to close`}
        className={`mb-1.5 block max-w-[11.5rem] cursor-pointer rounded-2xl px-3 py-2 text-start outline-none backdrop-blur-[6px] focus-visible:ring-2 ${
          dark ? 'bg-[#171717]/80 text-neutral-50 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]' : 'bg-white/85 text-neutral-950 shadow-[inset_0_0_0_0.5px_#fff,0_6px_18px_rgba(40,60,120,0.2)]'
        }`}
      >
        <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold leading-tight">
          <span className="size-2 shrink-0 rounded-full" style={{ background: p.out ? '#22c55e' : tint }} aria-hidden="true" />
          <span className="truncate">{where}</span>
        </span>
        <span className={`mt-1 flex items-center gap-1.5 text-xs leading-tight ${dark ? 'text-neutral-300' : 'text-neutral-500'}`}>
          <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="currentColor" aria-hidden="true">
            <path d="M13.5 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3A7.3 7.3 0 0 0 19 15v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7Z" />
          </svg>
          <span className="tabular-nums">{walkMinutes(p.km)} min walk · {p.km} km</span>
        </span>
      </button>
      <div className="scale-110 drop-shadow-[0_4px_8px_rgba(59,134,232,0.45)]">
        <PlacePin person={p} dark={dark} onPress={onPress} />
      </div>
    </div>
  )
}
