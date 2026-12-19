import { DEMO, dayKey, startOfDay } from '../core/util';
import { inRange, totalsOf } from './food';
import type { FoodEntry } from './food';
import { matchFoods } from './foodDb';
import { NUTRIENTS } from './nutrients';

export type DietBalanceStatus = 'Balanced' | 'Needs balance' | 'Limited data';

export interface DietBalancePart {
  name: string;
  points: number;
  detail: string;
}

export interface DietBalance {
  day: Date;
  entries: FoodEntry[];
  totals: ReturnType<typeof totalsOf> | null;
  score: number | null;
  status: DietBalanceStatus;
  reason: string;
  reviewed: boolean;
  parts: DietBalancePart[];
}

const KEY = 'h2ai.diet.complete.v1';
let demoReviews: Record<string, string> | undefined;
const FRUIT = new Set(['Banana', 'Apple', 'Orange', 'Mango', 'Papaya', 'Watermelon', 'Grapes', 'Berries', 'Mixed fruit', 'Dates']);
const VEGETABLES = new Set([
  'Avocado', 'Tomato', 'Carrot', 'Broccoli', 'Cauliflower or cabbage', 'Leafy greens', 'Salad vegetables',
  'Mixed vegetables', 'Green peas', 'Sprouts', 'Potato', 'Sweet potato', 'Sambar',
]);
const PROTEIN_DV = NUTRIENTS.find((nutrient) => nutrient.id === 'protein')!.target;
const FIBRE_DV = NUTRIENTS.find((nutrient) => nutrient.id === 'fibre')!.target;
const pointsOf = (fraction: number) => Math.round(Math.min(1, Math.max(0, fraction)) * 25);
const validEntry = (entry: FoodEntry) =>
  typeof entry.id === 'string' && !!entry.id && typeof entry.name === 'string' && !!entry.name.trim() &&
  Number.isFinite(entry.at) && [entry.kcal, entry.protein, entry.carbs, entry.fat].every((amount) => Number.isFinite(amount) && amount >= 0);

function readReviews(): { values: Record<string, string>; error: string | null } {
  if (DEMO) {
    if (!demoReviews) {
      const day = yesterdayFoodDay();
      const entries = entriesOn(day);
      demoReviews = entries.length ? { [dayKey(day)]: signatureOf(entries) } : {};
    }
    return { values: demoReviews, error: null };
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { values: {}, error: null };
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid diet review');
    const values: Record<string, string> = {};
    for (const [key, signature] of Object.entries(value)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || typeof signature !== 'string') throw new Error('Invalid diet review');
      values[key] = signature;
    }
    return { values, error: null };
  } catch {
    return { values: {}, error: 'Your saved diet review could not be read. Device storage may be unavailable or the review may be damaged.' };
  }
}

function entriesOn(day: Date) {
  const from = startOfDay(day);
  const until = new Date(from);
  until.setDate(until.getDate() + 1);
  return inRange(from.getTime(), until.getTime() - 1);
}

const signatureOf = (entries: FoodEntry[]) => JSON.stringify(
  [...entries].sort((a, b) => a.id.localeCompare(b.id)).map((entry) =>
    [entry.id, entry.at, entry.name, entry.kcal, entry.protein, entry.carbs, entry.fat]),
);

export function yesterdayFoodDay(now = new Date()) {
  const day = startOfDay(now);
  day.setDate(day.getDate() - 1);
  return day;
}

function assessDay(day: Date, reviews: ReturnType<typeof readReviews>): DietBalance {
  const entries = entriesOn(day);
  const validAmounts = entries.every(validEntry);
  const totals = validAmounts ? totalsOf(entries) : null;
  const reviewed = validAmounts && entries.length > 0 && reviews.values[dayKey(day)] === signatureOf(entries);
  const result: DietBalance = {
    day: startOfDay(day), entries, totals, score: null, status: 'Limited data', reviewed, parts: [],
    reason: 'Confirm that this day includes every meal and snack before showing a balance estimate.',
  };
  if (startOfDay(day).getTime() >= startOfDay(new Date()).getTime()) {
    result.reason = 'Diet balance is available for finished days, not a day still in progress.';
  } else if (reviews.error) {
    result.reason = reviews.error;
  } else if (!entries.length) {
    result.reason = 'No meals were logged for this day. Missing logs are not a poor diet score.';
  } else if (!totals || !totals.kcal || entries.some((entry) => {
    const energy = entry.protein * 4 + entry.carbs * 4 + entry.fat * 9;
    if (!entry.kcal) return energy > 0;
    return Math.abs(energy - entry.kcal) > entry.kcal * 0.35;
  })) {
    result.reason = 'Some meal names or nutrition amounts are missing or inconsistent. Review those details before scoring.';
  } else {
    const meals = entries.filter((entry) => entry.kcal > 0).map((entry) => {
      const found = matchFoods(entry.name);
      // Prefer a named dish's table entry over counting its named ingredient twice.
      const foods = found.filter((food) => !found.some((other) =>
        other !== food && other.label.toLowerCase().includes(food.label.toLowerCase())));
      return { entry, foods };
    });
    const unknown = meals.filter((meal) => !meal.foods.length);
    if (unknown.length) {
      result.reason = `More specific food names are needed for: ${unknown.map((meal) => meal.entry.name).join(', ')}. Unknown food is not scored as unhealthy.`;
    } else if (reviewed) {
      const foods = new Set(meals.flatMap((meal) => meal.foods.map((food) => food.label)));
      const fruit = [...foods].some((food) => FRUIT.has(food));
      const vegetables = [...foods].some((food) => VEGETABLES.has(food));
      const fibre = meals.reduce((sum, meal) => {
        const tableCalories = meal.foods.reduce((value, food) => value + food.kcal, 0);
        const tableFibre = meal.foods.reduce((value, food) => value + food.per.fibre, 0);
        return sum + tableFibre * meal.entry.kcal / tableCalories;
      }, 0);
      const proteinTarget = PROTEIN_DV * totals.kcal / 2000;
      const fibreTarget = FIBRE_DV * totals.kcal / 2000;
      result.parts = [
        { name: 'Food variety', points: pointsOf(foods.size / 5), detail: `${foods.size} recognized foods; five fills this part.` },
        { name: 'Fruit and vegetables', points: pointsOf((Number(fruit) + Number(vegetables)) / 2), detail: `${fruit ? 'Fruit identified' : 'No fruit identified'}; ${vegetables ? 'vegetables identified' : 'no vegetables identified'} in the matched foods.` },
        { name: 'Protein density', points: pointsOf(totals.protein / proteinTarget), detail: `${Math.round(totals.protein)} g logged; reference ${PROTEIN_DV} g per 2,000 kcal.` },
        { name: 'Estimated fiber density', points: pointsOf(fibre / fibreTarget), detail: `About ${Math.round(fibre)} g from typical food-table servings; reference ${FIBRE_DV} g per 2,000 kcal.` },
      ];
      result.score = result.parts.reduce((sum, part) => sum + part.points, 0);
      result.status = result.score >= 75 && result.parts.every((part) => part.points >= 13) ? 'Balanced' : 'Needs balance';
      result.reason = 'An estimate of the foods you logged, not a medical assessment or a percentage of healthy food.';
    }
  }
  return result;
}

export function dietBalanceOn(day: Date): DietBalance {
  return assessDay(day, readReviews());
}

export function reviewDietDay(day: Date, complete: boolean) {
  if (startOfDay(day).getTime() >= startOfDay(new Date()).getTime()) {
    throw new Error('Only a finished day can be marked complete.');
  }
  const reviews = readReviews();
  if (reviews.error) throw new Error(reviews.error);
  const entries = entriesOn(day);
  if (complete && !entries.length) throw new Error('Log the meals for this day before marking it complete.');
  if (complete && !entries.every(validEntry)) throw new Error('Review missing meal names or invalid nutrition amounts before marking the log complete.');
  const values = { ...reviews.values };
  if (complete) values[dayKey(day)] = signatureOf(entries);
  else delete values[dayKey(day)];
  if (DEMO) {
    demoReviews = values;
  } else {
    try {
      localStorage.setItem(KEY, JSON.stringify(values));
    } catch {
      throw new Error('Your review could not be saved. Check that device storage is available.');
    }
  }
}

export function dietBalanceTrend(day: Date) {
  const reviews = readReviews();
  const scores: number[] = [];
  for (let offset = 1; offset <= 7; offset++) {
    const previous = startOfDay(day);
    previous.setDate(previous.getDate() - offset);
    const result = assessDay(previous, reviews);
    if (result.score !== null) scores.push(result.score);
  }
  const average = scores.length >= 3 ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
  return { days: scores.length, average };
}
