import { useSyncExternalStore } from 'react'

/** Whether the top of a half of the app shows the moving weather sky (the same one as in Connect). On by default; kept on this phone. */
function sky(key: string) {
  let on = read()
  const listeners = new Set<() => void>()
  function read(): boolean {
    try {
      return localStorage.getItem(key) !== 'off'
    } catch {
      return true
    }
  }
  return {
    set(next: boolean) {
      on = next
      try {
        localStorage.setItem(key, next ? 'on' : 'off')
      } catch {
        /* storage blocked: the choice lasts until the app is closed */
      }
      listeners.forEach((l) => l())
    },
    use: () =>
      useSyncExternalStore(
        (cb) => {
          listeners.add(cb)
          return () => listeners.delete(cb)
        },
        () => on,
        () => on,
      ),
  }
}

/** How long the weather sky stays up before it fades away, in seconds (the same for Money and Health). Set in Settings. */
export const SKY_SECONDS = [5, 10, 30, 60] as const
export type SkySeconds = (typeof SKY_SECONDS)[number]
const SECONDS_KEY = 'sky.seconds'
let seconds: SkySeconds = readSeconds()
const secondsListeners = new Set<() => void>()
function readSeconds(): SkySeconds {
  try {
    const v = Number(localStorage.getItem(SECONDS_KEY))
    return (SKY_SECONDS as readonly number[]).includes(v) ? (v as SkySeconds) : 10
  } catch {
    return 10
  }
}
export function setSkySeconds(next: SkySeconds) {
  seconds = next
  try {
    localStorage.setItem(SECONDS_KEY, String(next))
  } catch {
    /* storage blocked: the choice lasts until the app is closed */
  }
  secondsListeners.forEach((l) => l())
}
export function useSkySeconds(): SkySeconds {
  return useSyncExternalStore(
    (cb) => {
      secondsListeners.add(cb)
      return () => secondsListeners.delete(cb)
    },
    () => seconds,
    () => seconds,
  )
}

const money = sky('money.sky')
const health = sky('health.sky')
export const setMoneySky = money.set
export const useMoneySky = money.use
export const setHealthSky = health.set
export const useHealthSky = health.use
