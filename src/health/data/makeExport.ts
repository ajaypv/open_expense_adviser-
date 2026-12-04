/**
 * What "Copy for AI" and the AI summary are built from: everything the app read, plus the meals, places, stress and blood oxygen it
 * worked out, in one `ExportData`. (In the old app this lived in the copy sheet and in the food screen.)
 */
import { rangeFrom } from '../core/store';
import { dayKey } from '../core/util';
import * as Food from './food';
import type { AppData } from './health';
import { insightsExport } from './insights';
import { placesExport } from './places';
import type { ExportData, FoodExport } from './types';

/** The meals logged in the range being shown, by day and one by one. Undefined when there are none. */
export function foodExport(): FoodExport | undefined {
  const nowMs = Date.now();
  const list = Food.inRange(rangeFrom(nowMs), nowMs);
  if (!list.length) return undefined;
  const byDay = new Map<string, Food.FoodEntry[]>();
  for (const e of list) {
    const k = dayKey(new Date(e.at));
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  return {
    note: 'Calories and macros are AI estimates from photos or web search, so treat them as approximate.',
    byDay: [...byDay].map(([date, es]) => ({ date, ...Food.totalsOf(es) })),
    meals: list.map((e) => ({ at: new Date(e.at).toISOString(), name: e.name, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, source: e.source })),
  };
}

export function makeExport(d: AppData): ExportData {
  const s = d.stress;
  const today = dayKey(d.now);
  const stress = s && {
    note: 'Estimated by the app from heart rate compared with resting heart rate, in hours when awake and still. Not a device stress score and not a medical measure.',
    baselineBpm: s.baseline,
    levels: '0-29 relaxed, 30-54 normal, 55-74 raised, 75-100 high',
    now: s.now ?? undefined,
    todayAverage: s.today ?? undefined,
    byDay: s.days.map((x) => ({ date: x.date, score: x.score })),
    byHourToday: s.hours.filter((h) => h.score !== null && dayKey(h.start) === today).map((h) => ({ hour: new Date(h.start).getHours(), score: h.score as number })),
  };
  const o = d.spo2;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const spo2 = o && {
    latest: { percent: o.latest.value, at: o.latest.at },
    average: r1(o.avg),
    lowest: { percent: o.lowest.value, at: o.lowest.at },
    asleep: o.sleep ? { from: o.sleep.start, to: o.sleep.end, lowest: o.sleep.min.value, average: r1(o.sleep.avg), readings: o.sleep.readings } : undefined,
    byDay: o.days.map((x) => ({ date: x.date, lowest: x.min, average: r1(x.avg) })),
    byHourToday: o.hours.flatMap((v, hour) => (v === null ? [] : [{ hour, lowest: v }])),
  };
  return { source: 'Android Health Connect', generatedAt: d.now.toISOString(), rangeDays: d.days, metrics: d.results, sleep: d.sleep, workouts: d.workouts, places: placesExport(), food: foodExport(), stress: stress ?? undefined, spo2: spo2 ?? undefined, insights: d.insights ? insightsExport(d.insights, d.workouts) : undefined };
}
