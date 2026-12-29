/**
 * The daily check-in: three quick yes/no questions about the day, kept on the phone. They are the only things the watch cannot see,
 * and Impacts compares them with the sleep and resting heart rate that follow.
 */
import { DAY, DEMO, dayKey } from '../core/util';

export type AvoidHabit = 'caffeine' | 'alcohol' | 'lateMeal';
export type Habit = AvoidHabit | 'morningLight' | 'screensOff' | 'windDown';

export const HABITS: { key: AvoidHabit; ask: string; label: string }[] = [
  { key: 'caffeine', ask: 'Caffeine after 2 PM?', label: 'Caffeine late in the day' },
  { key: 'alcohol', ask: 'Alcohol today?', label: 'Alcohol' },
  { key: 'lateMeal', ask: 'Ate within 3 hours of bed?', label: 'A late meal' },
];

/** Habits to do rather than avoid, asked on the Sleep page (a yes is the good answer). Kept with the others, so Impacts compares them too. */
export const GOOD_HABITS: { key: Exclude<Habit, AvoidHabit>; ask: string; label: string }[] = [
  { key: 'morningLight', ask: '10 minutes of daylight within an hour of waking?', label: 'Morning light' },
  { key: 'screensOff', ask: 'Screens off an hour before bed?', label: 'Screens off before bed' },
  { key: 'windDown', ask: 'A wind-down (reading, breathing, a walk)?', label: 'A wind-down routine' },
];

/** Whether an answer is the good one: no to the habits to avoid, yes to the habits to do. */
export const isGoodAnswer = (key: Habit, yes: boolean) => (GOOD_HABITS.some((h) => h.key === key) ? yes : !yes);

export interface StarDay { day: string; /** Habits answered with the good answer. */ good: number; asked: number }

/** The last 7 days (oldest first, ending today) with how many of the six habits were answered well, out of those answered. */
export function weekStars(today: Date = new Date()): StarDay[] {
  const log = readLog();
  const all = [...HABITS, ...GOOD_HABITS];
  return Array.from({ length: 7 }, (_, i) => {
    const day = dayKey(new Date(today.getTime() - (6 - i) * DAY));
    const a = log[day] ?? {};
    const answered = all.filter((h) => a[h.key] !== undefined);
    return { day, good: answered.filter((h) => isGoodAnswer(h.key, a[h.key] as boolean)).length, asked: answered.length };
  });
}

type Answers = Partial<Record<Habit, boolean>>;
type Log = Record<string, Answers>;
const KEY = 'h2ai.checkin.v1';

/** Demo mode shows a made-up month of answers so Impacts has something to show. Nothing is saved. */
function demoLog(): Log {
  const out: Log = {};
  const now = new Date();
  for (let i = 1; i <= 29; i++) {
    out[dayKey(new Date(now.getTime() - i * DAY))] = { caffeine: (i * 7) % 5 < 2, alcohol: (i * 5) % 7 < 2, lateMeal: (i * 3) % 4 === 0 };
  }
  return out;
}

function stored(): Log {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Log; } catch { return {}; }
}

export function readLog(): Log {
  return DEMO ? { ...demoLog(), ...stored() } : stored();
}

export const answersOn = (d: Date): Answers => readLog()[dayKey(d)] ?? {};

export function setAnswer(d: Date, habit: Habit, value: boolean) {
  const log = stored();
  const k = dayKey(d);
  log[k] = { ...log[k], [habit]: value };
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
}
