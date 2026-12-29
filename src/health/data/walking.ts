/** Daily walking: steps per day for 30 days and per hour today, read once per refresh, plus the step goal. */
import type { HealthDataType } from '@capgo/capacitor-health';
import { DAY, dayKey, num, startOfDay } from '../core/util';
import { Health } from './health';
import type { AppData } from './health';

export interface Walking {
  /** 30 days, oldest first. steps is null when the watch gave no reading that day; meters is the distance Health Connect measured, when it did. */
  days: { date: Date; steps: number | null; meters?: number | null }[];
  /** Steps in each hour of today (index = hour), null for hours that have not started. */
  hourly: (number | null)[];
  loadedAt: number;
  /** Where today's steps and distance came from, when one app's own total was higher than the total Health Connect works out (see `bestSource`). */
  sources?: { steps: Chosen | null; meters: Chosen | null };
}

/** A total taken from one app's own records instead of Health Connect's combined total, with the total Health Connect gave for comparison. */
export interface Chosen { source: string; value: number; combined: number }

/** The name of the app behind a Health Connect package name, as a person knows it. */
export function appName(pkg: string): string {
  const known: Record<string, string> = {
    'com.sec.android.app.shealth': 'Samsung Health',
    'com.samsung.android.wear.shealth': 'Samsung Health',
    'com.google.android.apps.fitness': 'Google Fit',
    'com.fitbit.FitbitMobile': 'Fitbit',
    'com.garmin.android.apps.connectmobile': 'Garmin Connect',
    'com.google.android.apps.healthdata': 'Health Connect',
  };
  if (known[pkg]) return known[pkg];
  const last = pkg.split('.').pop() ?? pkg;
  return last ? last[0].toUpperCase() + last.slice(1) : 'Unknown';
}

/**
 * Health Connect's combined total for a day takes each stretch of the day from the one app that ranks highest in its settings, so a phone in a
 * pocket can outrank a watch that counted more, and the total comes out low. This sums the records of each app on its own and takes the app with
 * the most, when that is more than the combined total: a total is never lowered, and never made by adding two apps together (that would count a
 * walk twice). Null when no single app beat the combined total.
 */
export function bestSource(records: { sourceName?: string; sourceId?: string; value: number }[], combined: number): Chosen | null {
  const by = new Map<string, number>();
  for (const r of records) {
    if (!num(r.value) || r.value <= 0) continue;
    const key = r.sourceName || r.sourceId || 'unknown';
    by.set(key, (by.get(key) ?? 0) + r.value);
  }
  let best: Chosen | null = null;
  for (const [source, value] of by) if (value > combined && (!best || value > best.value)) best = { source: appName(source), value: Math.round(value), combined: Math.round(combined) };
  return best;
}

let walking: Walking | null = null;
export const currentWalking = () => walking;

/** Recorded daily steps, including the live total today. Missing days stay null, not an implicit zero. */
export function stepsOn(d: AppData, day: Date, today = new Date(), source = currentWalking()): number | null {
  const key = dayKey(day);
  const metric = d.byId.get('steps');
  const recorded = source?.days.find((x) => dayKey(x.date) === key)?.steps
    ?? metric?.daily?.find((x) => x.date === key)?.value ?? null;
  if (key === dayKey(today) && metric?.today !== undefined && (metric.today > 0 || recorded !== null)) {
    return Math.max(metric.today, recorded ?? 0);
  }
  return recorded;
}

const GOAL_KEY = 'h2ai.stepgoal';
export const DEFAULT_GOAL = 8000;
export const stepGoal = () => {
  try { const v = Number(localStorage.getItem(GOAL_KEY)); if (v >= 1000 && v <= 50_000) return v; } catch { /* blocked */ }
  return DEFAULT_GOAL;
};
export const setStepGoal = (v: number) => { try { localStorage.setItem(GOAL_KEY, String(Math.round(v))); } catch { /* blocked */ } };

export async function loadWalking(allowed: Set<HealthDataType>): Promise<void> {
  const now = new Date();
  const today = startOfDay(now);
  const from = new Date(today.getTime() - 29 * DAY);
  const days = Array.from({ length: 30 }, (_, i) => ({ date: new Date(from.getTime() + i * DAY), steps: null as number | null, meters: null as number | null }));
  const hourly: (number | null)[] = Array.from({ length: 24 }, (_, h) => (h <= now.getHours() ? 0 : null));
  if (allowed.has('steps')) {
    try {
      const res = await Health.queryAggregated({ dataType: 'steps', startDate: from.toISOString(), endDate: now.toISOString(), bucket: 'day', aggregation: 'sum' });
      const index = new Map(days.map((d, i) => [dayKey(d.date), i]));
      for (const s of res.samples) {
        const i = index.get(dayKey(s.startDate));
        if (i !== undefined && num(s.value) && s.value > 0) days[i].steps = Math.round(s.value);
      }
    } catch { /* no steps */ }
    try {
      const res = await Health.queryAggregated({ dataType: 'steps', startDate: today.toISOString(), endDate: now.toISOString(), bucket: 'hour', aggregation: 'sum' });
      for (const s of res.samples) if (num(s.value)) hourly[new Date(s.startDate).getHours()] = Math.round(s.value);
    } catch { /* no hourly steps */ }
  }
  // The distance Health Connect measured (a watch or the phone), for each day; days without it are worked out from steps where it is shown.
  if (allowed.has('distance')) {
    try {
      const res = await Health.queryAggregated({ dataType: 'distance', startDate: from.toISOString(), endDate: now.toISOString(), bucket: 'day', aggregation: 'sum' });
      const index = new Map(days.map((d, i) => [dayKey(d.date), i]));
      for (const s of res.samples) {
        const i = index.get(dayKey(s.startDate));
        if (i !== undefined && num(s.value) && s.value > 0) days[i].meters = Math.round(s.value);
      }
    } catch { /* no distance */ }
  }
  // Today's steps and distance again, app by app, in case Health Connect's combined total is lower than what one app counted.
  const sources: NonNullable<Walking['sources']> = { steps: null, meters: null };
  const last = days[days.length - 1];
  if (allowed.has('steps')) {
    try {
      const { samples } = await Health.readSamples({ dataType: 'steps', startDate: today.toISOString(), endDate: now.toISOString(), limit: 0 });
      sources.steps = bestSource(samples, last.steps ?? 0);
      if (sources.steps) last.steps = sources.steps.value;
    } catch { /* the combined total stays */ }
  }
  if (allowed.has('distance')) {
    try {
      const { samples } = await Health.readSamples({ dataType: 'distance', startDate: today.toISOString(), endDate: now.toISOString(), limit: 0 });
      sources.meters = bestSource(samples, last.meters ?? 0);
      if (sources.meters) last.meters = sources.meters.value;
    } catch { /* the combined total stays */ }
  }
  walking = { days, hourly, loadedAt: Date.now(), sources };
}

export interface WalkStats {
  avg: number;
  best: { date: Date; steps: number } | null;
  onGoal: number;
  counted: number;
  /** Days in a row, ending today or yesterday, on or above the goal. */
  streak: number;
}

export function statsFor(days: Walking['days'], goal: number): WalkStats {
  const have = days.filter((d): d is { date: Date; steps: number } => d.steps !== null);
  const avg = have.length ? have.reduce((a, d) => a + d.steps, 0) / have.length : 0;
  const best = have.reduce<{ date: Date; steps: number } | null>((b, d) => (!b || d.steps > b.steps ? d : b), null);
  let streak = 0;
  // Today may still be in progress, so a streak may end yesterday.
  let i = days.length - 1;
  if ((days[i]?.steps ?? 0) < goal) i--;
  for (; i >= 0 && (days[i].steps ?? 0) >= goal; i--) streak++;
  return { avg, best, onGoal: have.filter((d) => d.steps >= goal).length, counted: have.length, streak };
}

/**
 * Puts today's steps and distance, as `loadWalking` settled them, into the data the other screens read (the rings on Home, the score, the plan),
 * so every screen shows the same number. A figure is only ever raised.
 */
export function applyTodayWalking(d: AppData, w: Walking | null = walking) {
  const last = w?.days[w.days.length - 1];
  if (!last) return;
  const raise = (id: 'steps' | 'distance', value: number | null | undefined) => {
    const r = d.byId.get(id);
    if (!r || !value || value <= (r.today ?? 0)) return;
    r.today = value;
    const tail = r.daily?.[r.daily.length - 1];
    if (tail && tail.date === dayKey(d.now)) tail.value = value;
  };
  raise('steps', last.steps);
  raise('distance', last.meters);
}
