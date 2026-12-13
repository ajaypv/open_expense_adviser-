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

const money = sky('money.sky')
const health = sky('health.sky')
export const setMoneySky = money.set
export const useMoneySky = money.use
export const setHealthSky = health.set
export const useHealthSky = health.use
