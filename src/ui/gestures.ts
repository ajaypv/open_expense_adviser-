import { useEffect, useRef, useSyncExternalStore } from 'react'
import { haptics } from '../health/core/haptics'
import { useAppMode } from './appMode'

/**
 * Moving the phone to go between Money and Health. The person chooses which movements count (any number of them, in Settings in Money and on
 * More in Health), and each is read from the phone's motion sensors through the browser's own `devicemotion` and `deviceorientation` events,
 * which Android's web view gives without asking:
 *  - shake: three quick jolts within a second;
 *  - twist: the phone rolled one way about its long side and straight back, like turning a key;
 *  - tilt: the phone tipped onto its side and held for a moment;
 *  - flip: the phone laid screen-down for a moment, then picked up;
 *  - knock: two taps on the back.
 * A gesture is never acted on while the person is typing, while the app is out of sight or locked, or in the two seconds after a switch.
 */
export type GestureId = 'shake' | 'twist' | 'tilt' | 'flip' | 'knock'
export type Strength = 'gentle' | 'normal' | 'firm'

export interface GesturePrefs {
  /** The movements that switch, none to leave it off. */
  gestures: GestureId[]
  /** How firm a shake, a twist or a knock must be. */
  strength: Strength
  /** A short buzz when it switches, if haptics are on. */
  buzz: boolean
}

export const GESTURES: { id: GestureId; label: string; detail: string; /** Whether the strength choice applies. */ scaled: boolean }[] = [
  { id: 'shake', label: 'Shake', detail: 'Shake the phone a few times', scaled: true },
  { id: 'twist', label: 'Wrist twist', detail: 'Roll the phone sideways and back, like turning a key', scaled: true },
  { id: 'tilt', label: 'Tilt', detail: 'Tip the phone onto its side and hold it a moment', scaled: false },
  { id: 'flip', label: 'Flip face-down', detail: 'Lay the phone screen-down, then pick it up', scaled: false },
  { id: 'knock', label: 'Knock', detail: 'Tap twice on the back of the phone', scaled: true },
]

/** What each strength asks for: a jolt (m/s² of change between two readings, over three axes), a roll speed (degrees a second) and a knock (m/s²). */
export const STRENGTHS: { id: Strength; label: string; detail: string; jolt: number; roll: number; knock: number }[] = [
  { id: 'gentle', label: 'Gentle', detail: 'A light movement is enough. May switch by accident when you walk quickly or ride a bus.', jolt: 14, roll: 170, knock: 9 },
  { id: 'normal', label: 'Normal', detail: 'A clear movement. Walking does not set it off.', jolt: 22, roll: 250, knock: 13 },
  { id: 'firm', label: 'Firm', detail: 'A hard movement only. The safest against switching by accident.', jolt: 34, roll: 380, knock: 19 },
]

const KEY = 'app.shake'
const DEFAULTS: GesturePrefs = { gestures: ['shake'], strength: 'normal', buzz: true }
const isGesture = (g: unknown): g is GestureId => GESTURES.some((x) => x.id === g)

function read(): GesturePrefs {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<GesturePrefs> & { on?: boolean }) | null
    if (!o) return DEFAULTS
    // An earlier version had only a switch for shaking.
    const gestures = Array.isArray(o.gestures) ? o.gestures.filter(isGesture).filter((g, i, a) => a.indexOf(g) === i) : o.on === false ? [] : DEFAULTS.gestures
    return {
      gestures,
      strength: STRENGTHS.some((s) => s.id === o.strength) ? (o.strength as Strength) : DEFAULTS.strength,
      buzz: typeof o.buzz === 'boolean' ? o.buzz : DEFAULTS.buzz,
    }
  } catch {
    return DEFAULTS
  }
}

let prefs = read()
const listeners = new Set<() => void>()

export function setGestures(next: Partial<GesturePrefs>) {
  prefs = { ...prefs, ...next }
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* storage blocked: the choice lasts until the app is closed */
  }
  listeners.forEach((l) => l())
}

export function toggleGesture(id: GestureId, on: boolean) {
  const rest = prefs.gestures.filter((g) => g !== id)
  setGestures({ gestures: on ? GESTURES.map((g) => g.id).filter((g) => g === id || rest.includes(g)) : rest })
}

export const useGesturePrefs = (): GesturePrefs =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
    () => prefs,
    () => DEFAULTS,
  )

const JOLTS = 3
const WINDOW_MS = 1000
const APART_MS = 90
const COOLDOWN_MS = 1500
const TWIST_BACK_MS = 800
const KNOCK_MIN_MS = 120
const KNOCK_MAX_MS = 600
const TILT_FROM = 55
const TILT_HOLD_MS = 600
const TILT_RESET = 25
const FLIP_Z = -7.5
const FLIP_HOLD_MS = 800
const FLIP_LONGEST_MS = 20000

/** Watches the motion sensors for the chosen movements and calls `onGesture` for each one made. Returns the way to stop. */
export function watchGestures(chosen: GestureId[], strength: Strength, onGesture: (id: GestureId) => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function' || !chosen.length) return () => {}
  const want = new Set(chosen)
  const level = STRENGTHS.find((s) => s.id === strength) ?? STRENGTHS[1]

  let lx = NaN
  let ly = NaN
  let lz = NaN
  let lastJolt = 0
  let lastShake = 0
  let jolts: number[] = []
  let outSign = 0
  let outAt = 0
  let lastKnock = 0
  let faceDownAt = 0

  const onMotion = (e: DeviceMotionEvent) => {
    const now = Date.now()
    const a = e.accelerationIncludingGravity
    if (a && a.x != null && a.y != null && a.z != null) {
      const dx = Number.isNaN(lx) ? 0 : Math.abs(a.x - lx)
      const dy = Number.isNaN(lx) ? 0 : Math.abs(a.y - ly)
      const dz = Number.isNaN(lx) ? 0 : Math.abs(a.z - lz)
      lx = a.x
      ly = a.y
      lz = a.z

      if (want.has('shake')) {
        const moved = dx + dy + dz
        if (moved >= level.jolt && now - lastJolt >= APART_MS) {
          lastJolt = now
          jolts = jolts.filter((t) => now - t < WINDOW_MS)
          jolts.push(now)
          if (jolts.length >= JOLTS && now - lastShake > COOLDOWN_MS) {
            lastShake = now
            jolts = []
            onGesture('shake')
          }
        }
      }

      if (want.has('knock') && dz >= level.knock && dz > 1.5 * (dx + dy)) {
        const gap = now - lastKnock
        if (lastKnock && gap >= KNOCK_MIN_MS && gap <= KNOCK_MAX_MS) {
          lastKnock = 0
          onGesture('knock')
        } else if (!lastKnock || gap > KNOCK_MAX_MS) {
          lastKnock = now // the first tap; a second too soon after it is the same tap still ringing
        }
      }

      if (want.has('flip')) {
        if (a.z <= FLIP_Z) {
          if (!faceDownAt) faceDownAt = now
        } else if (faceDownAt) {
          const held = now - faceDownAt
          faceDownAt = 0
          if (a.z > 3 && held >= FLIP_HOLD_MS && held <= FLIP_LONGEST_MS) onGesture('flip')
        }
      }
    }

    const roll = e.rotationRate?.gamma
    if (want.has('twist') && roll != null && Math.abs(roll) >= level.roll) {
      const sign = Math.sign(roll)
      if (outSign && sign !== outSign && now - outAt <= TWIST_BACK_MS) {
        outSign = 0
        onGesture('twist')
      } else if (!outSign || sign === outSign || now - outAt > TWIST_BACK_MS) {
        if (!outSign || now - outAt > TWIST_BACK_MS) outAt = now
        outSign = sign
      }
    }
  }

  let tiltSince = 0
  let tiltArmed = true
  const onOrientation = (e: DeviceOrientationEvent) => {
    const g = e.gamma
    if (g == null) return
    const now = Date.now()
    if (Math.abs(g) < TILT_RESET) {
      tiltArmed = true
      tiltSince = 0
    } else if (tiltArmed && Math.abs(g) >= TILT_FROM) {
      if (!tiltSince) tiltSince = now
      else if (now - tiltSince >= TILT_HOLD_MS) {
        tiltArmed = false
        tiltSince = 0
        onGesture('tilt')
      }
    } else {
      tiltSince = 0
    }
  }

  const needMotion = ['shake', 'twist', 'flip', 'knock'].some((g) => want.has(g as GestureId))
  if (needMotion) window.addEventListener('devicemotion', onMotion)
  if (want.has('tilt')) window.addEventListener('deviceorientation', onOrientation)
  return () => {
    window.removeEventListener('devicemotion', onMotion)
    window.removeEventListener('deviceorientation', onOrientation)
  }
}

/** Not while the person is typing, and not when the app is out of sight. */
const typing = () => {
  const el = document.activeElement as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

const SETTLE_MS = 2000
let switchedAt = 0

/** Put once, high in the app: a chosen movement switches between Money and Health. */
export function useGestureToSwitch(enabled = true) {
  const { toggle } = useAppMode()
  const { gestures, strength, buzz } = useGesturePrefs()
  // The listener is not rebuilt each time the mode changes, so the movement that switched it cannot also switch it back.
  const go = useRef(toggle)
  go.current = toggle
  const key = gestures.join(',')
  useEffect(() => {
    if (!enabled || !key) return undefined
    return watchGestures(key.split(',') as GestureId[], strength, () => {
      if (document.hidden || typing() || Date.now() - switchedAt < SETTLE_MS) return
      switchedAt = Date.now()
      if (buzz) haptics.medium()
      go.current()
    })
  }, [key, enabled, strength, buzz])
}
