import { DEMO, EMPTY } from '../core/util';
import type { MealChange } from '../../native/breakReminders';

/** The food log: meals added in this app, kept on the phone. */
export interface FoodEntry {
  id: string;
  at: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Optional amounts and classification: absent means not recorded, not zero. */
  fiber?: number;
  addedSugar?: number;
  ultraProcessed?: boolean;
  source: 'photo' | 'search' | 'chat' | 'manual';
  confidence?: string;
  /** The id of the meal's photo (see foodPhotos.ts), when it has one. */
  photo?: string;
}

const KEY = 'h2ai.food.v1';
export const FOOD_CHANGED = 'health-food-changed';
function foodChanged(change: MealChange) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<MealChange>(FOOD_CHANGED, { detail: change }));
}
let entries: FoodEntry[] = [];
let persist = true;
let ready = false;

/**
 * The log is read the first time anything asks for it (the old app did this once at start-up, in `initFood`). With `?demo` it is
 * the demo meals and nothing is written to disk; with `?demo&empty` it starts empty and nothing is written.
 */
function ensure() {
  if (ready) return;
  ready = true;
  if (DEMO && !EMPTY) seedDemoFood();
  else if (DEMO) skipPersist();
  else loadFood();
}

export function loadFood() {
  ready = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) entries = JSON.parse(raw);
  } catch { entries = []; }
}
function saveFood() {
  if (!persist) return;
  try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch { /* storage full or blocked */ }
}

export const foodEntries = () => { ensure(); return entries; };

export function addFood(e: Omit<FoodEntry, 'id'>): string {
  ensure();
  const id = `${e.at}-${Math.random().toString(36).slice(2, 7)}`;
  entries.push({ ...e, id });
  entries.sort((a, b) => a.at - b.at);
  saveFood();
  foodChanged({ action: 'added', id, at: e.at });
  return id;
}

/** The ids of the photos that meals point at. */
export const photoIds = () => new Set(foodEntries().flatMap((e) => (e.photo ? [e.photo] : [])));

export function removeFood(id: string) {
  ensure();
  const removed = entries.find((e) => e.id === id);
  entries = entries.filter((e) => e.id !== id);
  saveFood();
  if (removed) foodChanged({ action: 'removed', id, at: removed.at });
}

/** Change a meal that was already logged (its name, numbers or time). The id stays the same. */
export function updateFood(id: string, patch: Partial<Omit<FoodEntry, 'id'>>) {
  ensure();
  entries = entries.map((e) => (e.id === id ? { ...e, ...patch } : e));
  entries.sort((a, b) => a.at - b.at);
  saveFood();
  const updated = entries.find((e) => e.id === id);
  if (updated) foodChanged({ action: 'updated', id, at: updated.at });
}

export const inRange = (from: number, to = Date.now()) => foodEntries().filter((e) => e.at >= from && e.at <= to);

const sum = (list: FoodEntry[], k: 'kcal' | 'protein' | 'carbs' | 'fat') => list.reduce((a, e) => a + e[k], 0);
export const totalsOf = (list: FoodEntry[]) => ({ kcal: sum(list, 'kcal'), protein: sum(list, 'protein'), carbs: sum(list, 'carbs'), fat: sum(list, 'fat') });

/** Demo mode keeps nothing on disk. */
export function skipPersist() { persist = false; ready = true; }

export function seedDemoFood() {
  persist = false;
  ready = true;
  const H = 3_600_000;
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const t = (d: number, h: number) => day.getTime() - d * 24 * H + h * H;
  const meals: [number, number, string, number, number, number, number, 'photo' | 'search'][] = [
    [0, 8.5, 'Oats with banana', 340, 11, 62, 6, 'photo'],
    [0, 13, 'Chicken biryani', 640, 37, 75, 21, 'photo'],
    [1, 8.2, 'Two dosa with sambar', 410, 10, 72, 9, 'search'],
    [1, 13.1, 'Paneer wrap', 520, 22, 52, 24, 'photo'],
    [1, 20, 'Dal rice', 560, 20, 90, 12, 'photo'],
    [2, 9, 'Idli (3) with chutney', 290, 9, 55, 4, 'search'],
    [2, 19.5, 'Veg pizza (2 slices)', 560, 22, 66, 22, 'photo'],
  ];
  entries = meals
    .map(([d, h, name, kcal, protein, carbs, fat, source], i) => ({ id: `demo${i}`, at: t(d, h), name, kcal, protein, carbs, fat, source, confidence: 'medium' }))
    .filter((e) => e.at <= Date.now());
}

// ---------- quick re-logging and consistency ----------

/** The part of the day a time falls in, for the meal it most likely was. Late night counts as a snack. */
export function mealOf(at: number): 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner' {
  const h = new Date(at).getHours() + new Date(at).getMinutes() / 60;
  return h >= 5 && h < 11 ? 'Breakfast' : h >= 11 && h < 15.5 ? 'Lunch' : h >= 18.5 && h < 22.5 ? 'Dinner' : 'Snack';
}

const nameKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const clockHours = (at: number) => new Date(at).getHours() + new Date(at).getMinutes() / 60;
/** The hours between two times of day, going the short way round midnight. */
const clockGap = (a: number, b: number) => { const d = Math.abs(clockHours(a) - clockHours(b)); return Math.min(d, 24 - d); };

export interface Frequent {
  /** The latest entry of this meal, so its numbers are the ones last used. */
  entry: FoodEntry;
  times: number;
}

/**
 * The meals worth offering again right now: what has been eaten most, lately, and around this time of day. Each name once, with its latest numbers.
 * A meal eaten once is offered too (re-logging yesterday's lunch is the point), but the ones eaten again and again, near this hour, come first.
 */
export function frequentMeals(list: FoodEntry[], now: number, limit = 6): Frequent[] {
  const groups = new Map<string, { entry: FoodEntry; times: number; score: number }>();
  for (const e of list) {
    if (!e.name.trim() || e.kcal <= 0) continue;
    const key = nameKey(e.name);
    const ageDays = Math.max(0, (now - e.at) / 86_400_000);
    const near = clockGap(e.at, now);
    // Each time it was eaten counts for more the more recent it was, and for far more near this time of day: a breakfast is not offered at lunch.
    const worth = (1 + (ageDays <= 14 ? 0.6 : ageDays <= 45 ? 0.3 : 0)) * (near <= 2 ? 2 : near <= 4 ? 1.2 : 0.5);
    const g = groups.get(key);
    if (!g) groups.set(key, { entry: e, times: 1, score: worth });
    else {
      g.times += 1;
      g.score += worth;
      if (e.at > g.entry.at) g.entry = e;
    }
  }
  return [...groups.values()].sort((a, b) => b.score - a.score || b.entry.at - a.entry.at).slice(0, limit).map(({ entry, times }) => ({ entry, times }));
}

export interface LoggedDay {
  /** The day, at midnight. */
  day: number;
  logs: number;
  /** Two or more things logged: enough to say the day was kept track of. */
  kept: boolean;
}

/**
 * The last `days` days (today last): how many logs each has. A day counts as kept when at least two meals are in it, which is the measure of
 * "kept track of the day" that went with weight loss in app-based studies, rather than needing every bite.
 */
export function loggedDays(list: FoodEntry[], now: number, days = 7): LoggedDay[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, i) => {
    const from = new Date(start.getFullYear(), start.getMonth(), start.getDate() - (days - 1 - i)).getTime();
    const to = new Date(start.getFullYear(), start.getMonth(), start.getDate() - (days - 1 - i) + 1).getTime();
    const logs = list.filter((e) => e.at >= from && e.at < to).length;
    return { day: from, logs, kept: logs >= 2 };
  });
}
