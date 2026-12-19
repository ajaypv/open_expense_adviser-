import { useSyncExternalStore } from 'react'
import { heartSensorAvailable, listenToSensor, readyForSensor, type SensorLink } from '../../native/heartSensor'
import { parseHeartPacket } from '../data/liveHeart'
import { haptics } from './haptics'

/**
 * The one live link to a Bluetooth heart rate sensor, shared by the Meditation sitting and the heart page, so they never fight over the
 * sensor. Holds the newest reading and the beat gaps, and can tap the phone with each heartbeat. Everything stays on the phone.
 */

export interface LiveState {
  status: 'off' | 'connecting' | 'live' | 'lost'
  id: string | null
  name: string | null
  bpm: number | null
  /** When the newest reading came, in milliseconds. */
  at: number
  contact: boolean | null
  /** Counts up with every real packet, so a screen can react to each one. */
  packets: number
}

const IDLE: LiveState = { status: 'off', id: null, name: null, bpm: null, at: 0, contact: null, packets: 0 }
let state: LiveState = IDLE
const subs = new Set<() => void>()
const set = (patch: Partial<LiveState>) => {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}

/** Every beat gap received since the link began (time is when it arrived, in ms since epoch), newest last. */
let gaps: { t: number; ms: number }[] = []
let link: SensorLink | null = null
let opening = false

const KEY_ID = 'h2ai.meditation.sensor'
const KEY_NAME = 'h2ai.meditation.sensor.name'
const KEY_BEAT = 'h2ai.heartbeat.haptics'
const store = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const save = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* not remembered */ } }

export const liveGaps = () => gaps
export const lastSensor = () => { const id = store(KEY_ID); return id ? { id, name: store(KEY_NAME) ?? 'Heart rate sensor' } : null }
export const liveAvailable = heartSensorAvailable

/** A reading older than this is no longer "now". */
export const LIVE_STALE_MS = 6000

// --- The heartbeat in the hand ---------------------------------------------------------------
let beatOn = store(KEY_BEAT) === '1'
let beatTimer = 0
export const heartbeatHaptics = () => beatOn
export function setHeartbeatHaptics(v: boolean) {
  beatOn = v
  save(KEY_BEAT, v ? '1' : '0')
  if (v) pulse()
  else window.clearTimeout(beatTimer)
  subs.forEach((f) => f())
}

/** One lub-dub: a firm tap and, a moment later, a lighter one. */
const thump = () => {
  haptics.medium()
  window.setTimeout(() => haptics.tap(), 130)
}

/** Taps once per heartbeat at the rate the sensor reports now, keeping time with it (the next beat is placed from the newest reading, not from a clock that drifts). */
function pulse() {
  window.clearTimeout(beatTimer)
  if (!beatOn || state.status !== 'live' || !state.bpm) return
  if (Date.now() - state.at > LIVE_STALE_MS) return
  if (typeof document !== 'undefined' && document.hidden) return
  const every = 60000 / state.bpm
  thump()
  beatTimer = window.setTimeout(pulse, every)
}

// --- The link -----------------------------------------------------------------------------------
export async function connectSensor(id: string, name: string): Promise<void> {
  if (opening) return
  opening = true
  try {
    await disconnectSensor(false)
    gaps = []
    set({ ...IDLE, status: 'connecting', id, name })
    await readyForSensor()
    link = await listenToSensor(
      id,
      (bytes) => {
        const p = parseHeartPacket(bytes)
        if (!p || p.bpm <= 0) return
        const now = Date.now()
        const first = state.status !== 'live'
        for (const ms of p.rr) gaps.push({ t: now, ms })
        if (gaps.length > 6000) gaps = gaps.slice(-4000)
        set({ status: 'live', bpm: p.bpm, at: now, contact: p.contact, packets: state.packets + 1 })
        if (first) pulse()
      },
      () => {
        if (state.status === 'live' || state.status === 'connecting') set({ status: 'lost' })
        window.clearTimeout(beatTimer)
      },
    )
    save(KEY_ID, id)
    save(KEY_NAME, name)
  } catch (e) {
    await disconnectSensor()
    throw e
  } finally {
    opening = false
  }
}

export async function disconnectSensor(reset = true): Promise<void> {
  window.clearTimeout(beatTimer)
  const l = link
  link = null
  await l?.stop().catch(() => undefined)
  if (reset) set({ ...IDLE, packets: state.packets })
}

export function useLiveSensor(): LiveState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
    () => IDLE,
  )
}

/** Whether the heartbeat taps are on (re-renders when switched). */
export function useHeartbeatHaptics(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => beatOn,
    () => false,
  )
}

// Keep time again when the app comes back in front (timers pause in the background).
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) pulse() })
