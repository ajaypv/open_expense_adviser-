import { dayKey, num } from '../core/util';
import type { AppData } from './health';
import { stepGoal } from './walking';
import { myHeight } from './profile';
import { FITNESS_TESTS, type FitnessEntry } from './fitnessTests';

/**
 * Two figures for the ball on Home, both worked out on the phone from what Health Connect returns. Neither is a device score or a medical
 * result: the first is a blend of today's sleep, recovery and activity; the second is a rough "body age" that moves your real age up or
 * down a few years by how your resting heart, fitness, daily steps, sleep and weight compare with what is usual for that age.
 */
export interface Vitality {
  /** 0 to 100, or null when there is nothing to blend yet. */
  score: number | null;
  /** The parts that made it, with how each did (0 to 100). */
  parts: { name: string; score: number; text: string }[];
  word: string;
}

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Waist and height must use the same units. This is a measurement, not a diagnosis. */
export function waistHeightRatio(waist: number | null, height: number | null): number | null {
  if (waist === null || height === null || !Number.isFinite(waist) || !Number.isFinite(height) || waist <= 0 || height <= 0) return null;
  return waist / height;
}

export const scoreWord = (s: number) => (s >= 85 ? 'Excellent' : s >= 70 ? 'Strong' : s >= 55 ? 'Steady' : s >= 40 ? 'Easy day' : 'Low');

/** Latest self-recorded results are shown beside body age, not turned into unsupported years. */
export function fitnessObservations(entries: FitnessEntry[]) {
  return (Object.keys(FITNESS_TESTS) as (keyof typeof FITNESS_TESTS)[]).flatMap((kind) => {
    const results = entries.filter((entry) => entry.kind === kind && Number.isFinite(entry.at) && entry.at <= Date.now()).sort((a, b) => b.at - a.at);
    const latest = results[0];
    if (!latest) return [];
    const previous = results.find((entry) => entry.at < latest.at);
    return [{
      kind, label: FITNESS_TESTS[kind].label, value: latest.value, unit: FITNESS_TESTS[kind].unit, at: latest.at,
      previous: previous ? { value: previous.value, at: previous.at, change: latest.value - previous.value } : null,
    }];
  });
}

export function vitality(d: AppData): Vitality {
  const parts: Vitality['parts'] = [];
  const sleep = d.insights?.sleep?.score;
  if (sleep !== undefined) parts.push({ name: 'Sleep', score: sleep, text: `${sleep} / 100` });
  const rec = d.insights?.recovery?.score;
  if (rec !== undefined) parts.push({ name: 'Recovery', score: rec, text: `${rec} / 100` });
  const steps = d.byId.get('steps')?.today;
  if (typeof steps === 'number') {
    const goal = stepGoal();
    const worked = d.workouts.some((w) => dayKey(new Date(w.startDate)) === dayKey(d.now));
    const score = Math.round(clamp((steps / goal) * 90 + (worked ? 10 : 0)));
    parts.push({ name: 'Activity', score, text: `${Math.round(steps).toLocaleString()} steps${worked ? ', a workout' : ''}` });
  }
  if (!parts.length) return { score: null, parts, word: 'Nothing to read yet' };
  const score = Math.round(parts.reduce((a, p) => a + p.score, 0) / parts.length);
  return { score, parts, word: scoreWord(score) };
}

export interface BodyAge {
  /** The estimate, in whole years. */
  years: number;
  /** Real age minus the estimate: positive means younger than you are. */
  younger: number;
  /** What moved it, each in years (negative is younger). */
  factors: { name: string; years: number; text: string }[];
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/**
 * Starts from the real age and adds up to a handful of nudges, each kept small, so the answer stays within 12 years either way. It needs at
 * least two of the readings, otherwise it says nothing rather than guess.
 */
export function bodyAge(d: AppData, age: number): BodyAge | null {
  const factors: BodyAge['factors'] = [];
  const add = (name: string, years: number, text: string) => factors.push({ name, years: Math.round(years * 10) / 10, text });

  const resting = d.insights?.trends.restingLatest ?? d.byId.get('restingHeartRate')?.avg ?? null;
  if (typeof resting === 'number') {
    // 62 bpm is a good, usual resting rate for an adult; each 3 bpm either side is about a year.
    add('Resting heart rate', clamp((resting - 62) / 3, -4, 5), `${Math.round(resting)} bpm`);
  }

  const vo2 = d.byId.get('vo2Max')?.latest?.value;
  if (typeof vo2 === 'number') {
    // A usual VO2 max falls from about 46 at 25 by roughly 0.4 a year; each ml/kg/min above that is worth about two years younger.
    const usual = 46 - 0.4 * (age - 25);
    add('Fitness (VO2 max)', clamp(-(vo2 - usual) / 0.5, -6, 6), `${vo2.toFixed(1)} ml/kg/min, usual ${usual.toFixed(0)}`);
  }

  const days = (d.byId.get('steps')?.daily ?? []).slice(-8, -1).map((x) => x.value).filter((v) => v > 0);
  if (days.length >= 3) {
    const avg = mean(days);
    add('Daily steps', avg >= 10000 ? -2 : avg >= 7500 ? -1 : avg >= 5000 ? 0 : avg >= 3000 ? 1 : 2, `${Math.round(avg).toLocaleString()} a day`);
  }

  const nights = d.sleep.slice(0, 7).map((s) => s.asleepMinutes).filter((m) => m > 0);
  if (nights.length >= 3) {
    const avg = mean(nights) / 60;
    add('Sleep', avg >= 7 && avg <= 9 ? -1 : avg >= 6 ? 0.5 : 2, `${avg.toFixed(1)} h a night`);
  }

  const kg = d.byId.get('weight')?.latest?.value;
  const h = myHeight() ?? d.byId.get('height')?.latest?.value;
  if (typeof kg === 'number' && typeof h === 'number' && h > 0) {
    const m = h > 3 ? h / 100 : h;
    const bmi = kg / (m * m);
    if (num(bmi)) add('Weight for height', bmi < 18.5 ? 1 : bmi < 25 ? -1 : bmi < 30 ? 0.5 : 2, `BMI ${bmi.toFixed(1)}`);
  }

  if (factors.length < 2) return null;
  const shift = clamp(factors.reduce((a, f) => a + f.years, 0), -12, 12);
  const years = Math.round(age + shift);
  return { years, younger: age - years, factors };
}
