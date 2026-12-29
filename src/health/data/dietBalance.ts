import { startOfDay } from '../core/util';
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
  parts: DietBalancePart[];
}

/**
 * A finished day is scored by itself once two or more meals are in it: nobody has to mark a day complete. Two logged eating occasions is the measure of a day's
 * food that was "kept track of" which went with weight loss in app-based studies, and it does not ask for every bite. A day with fewer is left unscored, never scored low.
 */
export const MIN_MEALS = 2;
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

function entriesOn(day: Date) {
  const from = startOfDay(day);
  const until = new Date(from);
  until.setDate(until.getDate() + 1);
  return inRange(from.getTime(), until.getTime() - 1);
}

export function yesterdayFoodDay(now = new Date()) {
  const day = startOfDay(now);
  day.setDate(day.getDate() - 1);
  return day;
}

function assessDay(day: Date): DietBalance {
  const entries = entriesOn(day);
  const validAmounts = entries.every(validEntry);
  const totals = validAmounts ? totalsOf(entries) : null;
  const result: DietBalance = {
    day: startOfDay(day), entries, totals, score: null, status: 'Limited data', parts: [],
    reason: 'Log at least two meals for a day to see a balance estimate.',
  };
  if (startOfDay(day).getTime() >= startOfDay(new Date()).getTime()) {
    result.reason = 'Diet balance is available for finished days, not a day still in progress.';
  } else if (!entries.length) {
    result.reason = 'No meals were logged for this day. Missing logs are not a poor diet score.';
  } else if (entries.length < MIN_MEALS) {
    result.reason = 'Only one meal was logged for this day. A balance needs at least two, so a day that was not logged is never read as a poor diet.';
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
    } else {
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
  return assessDay(day);
}

export function dietBalanceTrend(day: Date) {
  const scores: number[] = [];
  for (let offset = 1; offset <= 7; offset++) {
    const previous = startOfDay(day);
    previous.setDate(previous.getDate() - offset);
    const result = assessDay(previous);
    if (result.score !== null) scores.push(result.score);
  }
  const average = scores.length >= 3 ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
  return { days: scores.length, average };
}
