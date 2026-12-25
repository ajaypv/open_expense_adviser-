/**
 * The page each half of the app was on, kept on this phone so a refresh or a fresh start opens the same page again. Only the names listed as
 * allowed are read back, so an old or unknown value falls back to the home page.
 */
export const MONEY_TABS = ['home', 'activity', 'insights', 'map', 'settings'] as const
export const HEALTH_TABS = ['today', 'heart', 'sleep', 'activity', 'journal', 'ai', 'more', 'profile'] as const

export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage blocked: the page lasts until the app is closed */
  }
}

export function recall<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return allowed.includes(v as T) ? (v as T) : fallback
  } catch {
    return fallback
  }
}
