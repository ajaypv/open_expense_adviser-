/**
 * How long a weight goal takes, by the usual rule of thumb: 1 kg of fat is about 7,700 kcal, the calories that keep a weight steady are about
 * 30 times the body weight in kg, and 10,000 steps burn about 500 kcal. From these there are three ways to reach a goal: walk, eat less, or
 * both. For 90 kg to 80 kg: 77,000 kcal, maintenance 2,700, so 500 kcal less is 2,200 a day, and 500 kcal of walking on top makes a
 * 1,000 kcal gap a day, which is 77 days, about 2.5 months.
 *
 * These are rough estimates, not a promise (age, sex and how active the person already is are not known), so the plan is kept gentle: the
 * gap is never more than 1% of the body weight a week, and the amount to eat is never under 1,200 kcal. Worked out here in code so that the
 * coach quotes the numbers and does not make up its own.
 */
import { MIN_SUGGESTED_KCAL } from './coachSafety';

export const KCAL_PER_KG = 7700;
export const MAINTENANCE_PER_KG = 30;
export const KCAL_PER_10K_STEPS = 500;
export const WALK_STEPS = 10_000;

export interface Way {
  id: 'walk' | 'diet' | 'both';
  /** kcal a day under what keeps the weight steady. */
  deficit: number;
  /** What to eat a day for this way; null when the way is only walking. */
  intake: number | null;
  /** Steps a day this way counts on; null when the way is only eating less. */
  steps: number | null;
  days: number;
  kgPerWeek: number;
}

export interface WeightPlan {
  kg: number;
  goal: number;
  toLose: number;
  totalKcal: number;
  maintenance: number;
  /** The most it should be under maintenance a day: 1% of the body weight a week. */
  cap: number;
  ways: Way[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The three ways to lose weight from `kg` to `goal`, or null when the goal is not below the weight. */
export function weightPlan(kg: number, goal: number): WeightPlan | null {
  if (!(kg > goal) || !(goal > 0)) return null;
  const toLose = r1(kg - goal);
  const totalKcal = Math.round(toLose * KCAL_PER_KG);
  const maintenance = Math.round(kg * MAINTENANCE_PER_KG);
  const cap = Math.round((kg * 0.01 * KCAL_PER_KG) / 7 / 50) * 50; // to the nearest 50 kcal, so 90 kg gives 1,000
  const room = Math.max(0, maintenance - MIN_SUGGESTED_KCAL); // the most eating can take off before the floor

  const make = (id: Way['id'], walk: number, diet: number): Way => {
    const eat = Math.min(diet, room);
    const deficit = Math.max(1, Math.min(walk + eat, cap));
    const dietPart = Math.max(0, deficit - walk);
    return {
      id,
      deficit,
      intake: diet > 0 ? maintenance - dietPart : null,
      steps: walk > 0 ? Math.round((Math.min(walk, deficit) / KCAL_PER_10K_STEPS) * WALK_STEPS) : null,
      days: Math.ceil(totalKcal / deficit),
      kgPerWeek: r1((deficit * 7) / KCAL_PER_KG),
    };
  };
  return { kg, goal, toLose, totalKcal, maintenance, cap, ways: [make('walk', KCAL_PER_10K_STEPS, 0), make('diet', 0, 500), make('both', KCAL_PER_10K_STEPS, 500)] };
}

/** A length of time in the words a person uses: days, weeks or months. */
export function spanOf(days: number): string {
  if (days < 14) return `${days} days`;
  if (days < 70) return `${Math.round(days / 7)} weeks`;
  const months = Math.round((days / 30.4) * 2) / 2;
  return `${months} ${months === 1 ? 'month' : 'months'}`;
}

/** A way, in words, for the screen and the coach. */
export function wayText(w: Way): string {
  const walk = w.steps !== null ? `walk about ${w.steps.toLocaleString('en-US')} steps a day` : '';
  const eat = w.intake !== null ? `eat about ${w.intake.toLocaleString('en-US')} kcal a day` : '';
  const text = [eat, walk].filter(Boolean).join(' and ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
