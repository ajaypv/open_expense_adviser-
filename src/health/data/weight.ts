import { DAY, DEMO, EMPTY, dayKey } from '../core/util';

/**
 * The person's own weight log: one reading a day (a new one for the same day replaces it), and an optional goal. Kept on this phone, like
 * the food log. Readings from Health Connect (the last 30 days) are mixed in for the chart; a reading logged here wins for its day.
 */
export interface WeightEntry {
  /** "YYYY-MM-DD". */
  day: string;
  kg: number;
  /** When it was logged, in ms. */
  at: number;
}

const KEY = 'h2ai.weight.v1';
const GOAL = 'h2ai.weightgoal.v1';
let entries: WeightEntry[] = [];
let goal: number | null = null;
let persist = true;
let ready = false;

const r1 = (n: number) => Math.round(n * 10) / 10;

function ensure() {
  if (ready) return;
  ready = true;
  if (DEMO) {
    // The demo keeps nothing on disk. With data, it is a slow, uneven loss over the last six weeks.
    persist = false;
    if (!EMPTY) {
      const wobble = [0.3, -0.2, 0.1, 0.4, -0.3, 0, 0.2, -0.4, 0.1];
      entries = Array.from({ length: 14 }, (_, k) => {
        const back = 42 - k * 3;
        const d = new Date(Date.now() - back * DAY);
        return { day: dayKey(d), kg: r1(75.6 - k * 0.32 + wobble[k % wobble.length]), at: d.getTime() };
      });
      goal = 70;
    }
    return;
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) entries = (JSON.parse(raw) as WeightEntry[]).filter((e) => e && typeof e.kg === 'number' && typeof e.day === 'string');
    const g = Number(localStorage.getItem(GOAL));
    goal = Number.isFinite(g) && g > 0 ? g : null;
  } catch {
    entries = [];
  }
}
function save() {
  if (!persist) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
    if (goal === null) localStorage.removeItem(GOAL);
    else localStorage.setItem(GOAL, String(goal));
  } catch {
    /* storage full or blocked */
  }
}

/** The readings logged here, oldest first. */
export const weightEntries = (): WeightEntry[] => {
  ensure();
  return entries;
};

/** A sensible reading: between 20 and 400 kg. Anything else is not stored. */
export const validKg = (kg: number) => Number.isFinite(kg) && kg >= 20 && kg <= 400;

export function logWeight(day: string, kg: number): boolean {
  ensure();
  if (!validKg(kg)) return false;
  entries = [...entries.filter((e) => e.day !== day), { day, kg: r1(kg), at: Date.now() }].sort((a, b) => (a.day < b.day ? -1 : 1));
  save();
  return true;
}

export function removeWeight(day: string) {
  ensure();
  entries = entries.filter((e) => e.day !== day);
  save();
}

export const weightGoal = (): number | null => {
  ensure();
  return goal;
};

export function setWeightGoal(kg: number | null) {
  ensure();
  goal = kg !== null && validKg(kg) ? r1(kg) : null;
  save();
}

export interface WeightPoint {
  day: string;
  kg: number;
}

/**
 * Every reading there is, oldest first: what Health Connect has for the days it covers (`hc`, one value a day ending today, gaps null),
 * with the readings logged here put over them.
 */
export function weightPoints(hc: (number | null)[] = []): WeightPoint[] {
  ensure();
  const byDay = new Map<string, number>();
  hc.forEach((v, i) => {
    if (typeof v === 'number' && Number.isFinite(v)) byDay.set(dayKey(new Date(Date.now() - (hc.length - 1 - i) * DAY)), v);
  });
  for (const e of entries) byDay.set(e.day, e.kg);
  return [...byDay].map(([day, kg]) => ({ day, kg })).sort((a, b) => (a.day < b.day ? -1 : 1));
}
