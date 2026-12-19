/**
 * How far was walked, in kilometres, for today, the week and the month, from the daily walking record. A day's distance is what Health
 * Connect measured when it has one; otherwise it is worked out from the steps with the person's own stride (the metres per step found on
 * the days that have both), or 0.75 m a step when there is none to learn it from. `estimated` says when none of it was measured.
 */
import type { Walking } from './walking';

export const DEFAULT_STRIDE = 0.75;

type Day = Walking['days'][number];
export type Span = 'today' | 'week' | 'month';
export const SPAN_DAYS: Record<Span, number> = { today: 1, week: 7, month: 30 };

/** Metres a step, from the days that have both a distance and steps; the default when there are none. */
export function strideOf(days: Day[]): number {
  let m = 0;
  let s = 0;
  for (const d of days) {
    if (d.meters && d.steps && d.meters > 0 && d.steps > 0) {
      m += d.meters;
      s += d.steps;
    }
  }
  // A stride outside what a person's can be is a sign of a bad reading (a drive counted as walking): use the default.
  const v = s > 0 ? m / s : DEFAULT_STRIDE;
  return v >= 0.4 && v <= 1.2 ? v : DEFAULT_STRIDE;
}

export interface Distance {
  /** Kilometres in the span. */
  km: number;
  /** Kilometres of each day of the span, oldest first (0 for a day with nothing). */
  perDay: number[];
  /** Kilometres a day, over the days that had any. */
  avg: number;
  /** The days of the span that had any walking. */
  active: number;
  /** None of it was measured: all of it comes from steps. */
  estimated: boolean;
  stride: number;
}

/** The last `count` days of the record (it ends today), as kilometres. */
export function distanceIn(days: Day[], count: number): Distance {
  const stride = strideOf(days);
  const slice = days.slice(-count);
  const perDay = slice.map((d) => {
    const m = d.meters && d.meters > 0 ? d.meters : d.steps && d.steps > 0 ? d.steps * stride : 0;
    return m / 1000;
  });
  const active = perDay.filter((k) => k > 0).length;
  const km = perDay.reduce((a, k) => a + k, 0);
  return { km, perDay, avg: active ? km / active : 0, active, estimated: !days.some((d) => d.meters && d.meters > 0), stride };
}

/** "4.2 km"; one decimal under 100 km, none above. */
export const kmText = (km: number) => `${km >= 100 ? Math.round(km).toLocaleString() : (Math.round(km * 10) / 10).toFixed(1)} km`;
