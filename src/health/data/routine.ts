/**
 * The person's usual day, learned from what they have logged: when they usually have breakfast, lunch and dinner, and when they usually go for
 * a walk. Where there is not enough history to learn from (fewer than three days), a sensible time stands in, and says it is a guess.
 *
 * It is what the Next page lays the day out by, and what the timed reminders are set to, so the two always agree.
 */
import { DAY, startOfDay } from '../core/util';
import * as Food from './food';

export type MealId = 'breakfast' | 'lunch' | 'dinner';

/** When each meal can be, in minutes after midnight, and the time used when there is nothing to learn from. */
export const MEALS: Record<MealId, { label: string; from: number; to: number; fallback: number }> = {
  breakfast: { label: 'Breakfast', from: 4 * 60, to: 11 * 60, fallback: 8 * 60 + 30 },
  lunch: { label: 'Lunch', from: 11 * 60, to: 16 * 60, fallback: 13 * 60 },
  dinner: { label: 'Dinner', from: 16 * 60 + 30, to: 24 * 60 - 1, fallback: 20 * 60 },
};
export const MEAL_IDS: MealId[] = ['breakfast', 'lunch', 'dinner'];

/** Water through the day: three glasses, so the day's goal is a third, two thirds and all of it by these times. */
export const WATER_TIMES = [10 * 60 + 30, 15 * 60, 18 * 60 + 30];
const WALK_FALLBACK = 17 * 60 + 30;
/** The days looked back over, and the fewest days with a pattern before it is taken as one. */
const LOOKBACK_DAYS = 30;
const MIN_DAYS = 3;

export interface Usual {
  /** Minutes after midnight. */
  at: number;
  /** Learned from the person's own days, rather than a stand-in. */
  learned: boolean;
}

export interface Routine {
  meals: Record<MealId, Usual>;
  walk: Usual;
}

export const minutesOf = (ms: number) => {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
};
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** Which meal a time of day belongs to, or null in the small hours. */
export function mealAt(ms: number): MealId | null {
  const m = minutesOf(ms);
  return MEAL_IDS.find((id) => m >= MEALS[id].from && m < MEALS[id].to) ?? (m >= MEALS.dinner.from ? 'dinner' : null);
}

/**
 * The usual day. `workouts` are the workouts read from Health Connect (only their start times are used): the usual walk is the time of day
 * the person most often starts one between 11 in the morning and 8 at night.
 */
export function routine(workouts: { startDate: string }[] = [], now = Date.now()): Routine {
  const since = startOfDay(new Date(now - LOOKBACK_DAYS * DAY)).getTime();
  const meals = Object.fromEntries(
    MEAL_IDS.map((id) => {
      // The first thing logged in the meal's window on each day is when that meal was had.
      const firstByDay = new Map<number, number>();
      for (const e of Food.inRange(since, now)) {
        const m = minutesOf(e.at);
        if (m < MEALS[id].from || m >= MEALS[id].to) continue;
        const day = startOfDay(new Date(e.at)).getTime();
        if (!firstByDay.has(day) || m < firstByDay.get(day)!) firstByDay.set(day, m);
      }
      const times = [...firstByDay.values()];
      return [id, times.length >= MIN_DAYS ? { at: median(times), learned: true } : { at: MEALS[id].fallback, learned: false }];
    }),
  ) as Record<MealId, Usual>;

  const walks = workouts
    .map((w) => minutesOf(new Date(w.startDate).getTime()))
    .filter((m) => m >= 11 * 60 && m < 20 * 60);
  const walk: Usual = walks.length >= MIN_DAYS ? { at: median(walks), learned: true } : { at: WALK_FALLBACK, learned: false };
  return { meals, walk };
}
