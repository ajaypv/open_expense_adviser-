import type { BeforeSleepNight } from '../../native/screenTime'

const WEEK = 7 * 24 * 60 * 60_000
type AppTotal = { label: string; durationMs: number }

function totals(nights: BeforeSleepNight[]) {
  const apps = new Map<string, AppTotal>()
  for (const night of nights) {
    for (const app of night.apps) {
      const current = apps.get(app.packageName)
      if (current) current.durationMs += app.durationMs
      else apps.set(app.packageName, { label: app.label, durationMs: app.durationMs })
    }
  }
  return [...apps.entries()].sort((a, b) => b[1].durationMs - a[1].durationMs || a[0].localeCompare(b[0]))
}

/** Recalculates a previous-week baseline and current progress without retaining usage. */
export function bedtimeScreenGoal(nights: BeforeSleepNight[], now: number) {
  const usable = nights.filter((night) => night.screenOnMs !== null && night.appHistoryAvailable)
  const current = usable.filter((night) => night.sleepStart > now - WEEK && night.sleepStart <= now)
  const previous = usable.filter((night) => night.sleepStart > now - 2 * WEEK && night.sleepStart <= now - WEEK)
  const currentApps = totals(current)
  const previousApps = totals(previous)
  const worst = previousApps[0]
  if (!worst) return { current, previous, currentApps, goal: null }
  const baseline = worst[1].durationMs / previous.length
  const currentUsage = current.length ? (currentApps.find(([id]) => id === worst[0])?.[1].durationMs ?? 0) / current.length : null
  return {
    current,
    previous,
    currentApps,
    goal: { label: worst[1].label, baseline, target: baseline / 2, currentUsage },
  }
}
