/**
 * Sleep performance, recovery and strain, worked out on the phone in the way WHOOP describes its own: against the person's own baseline, not a
 * fixed table. These are estimates from what Health Connect returns, not WHOOP's numbers and not medical measures.
 *
 * - Sleep performance (0 to 100): how much of tonight's need was slept (sufficiency), how regular the nights are (consistency) and how much of
 *   the time in bed was asleep (efficiency). The need is a personal baseline, plus a little for yesterday's strain, plus a share of the recent debt.
 * - Recovery (1 to 100): last night's heart-rate variability (RMSSD) and resting heart rate against the person's last 30 days, with sleep
 *   performance as context and breathing rate as a guard that only matters when it jumps. Green 67 and up, yellow 34 to 66, red 33 and under.
 * - Strain (0 to 21): the day's heart-rate load, measured against the person's heart-rate reserve and squeezed onto a scale that gets harder to climb.
 *   Without heart rate, steps and active calories stand in.
 */
import { DAY } from '../core/util';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
const isNum = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** Baselines need this many earlier readings before they mean anything. */
export const BASELINE_MIN = 7;
/** Readings that make a full baseline. */
export const BASELINE_FULL = 21;

// ---------- sleep ----------
export interface NightLike { start: string; end: string; totalMinutes: number; asleepMinutes: number }

export interface SleepNeedParts {
  baseline: number;
  strainAdd: number;
  debt: number;
  total: number;
}

/** Tonight's need in minutes: the person's usual, plus up to 45 min for a hard day, plus a quarter of the last week's shortfall (at most an hour). */
export function sleepNeedOf(nights: NightLike[], yesterdayStrain: number | null, fallback = 450): SleepNeedParts {
  const asleep = nights.slice(0, 28).map((n) => n.asleepMinutes).filter((m) => m >= 300);
  const baseline = asleep.length >= 10 ? Math.round(clamp(0.5 * mean(asleep) + 0.5 * fallback, 420, 510) / 5) * 5 : fallback;
  const strainAdd = yesterdayStrain === null ? 0 : Math.round((clamp(yesterdayStrain, 0, 21) / 21) * 45 / 5) * 5;
  const short = nights.slice(1, 8).reduce((a, n) => a + Math.max(0, baseline - n.asleepMinutes), 0);
  const debt = Math.round(Math.min(60, short * 0.25) / 5) * 5;
  return { baseline, strainAdd, debt, total: baseline + strainAdd + debt };
}

/** The night as minutes after midnight [from, to), wrapping past 24:00 as two pieces. */
function spans(n: NightLike): [number, number][] {
  const s = new Date(n.start);
  const from = s.getHours() * 60 + s.getMinutes();
  const len = Math.min(1440, Math.round((new Date(n.end).getTime() - s.getTime()) / 60_000));
  return from + len <= 1440 ? [[from, from + len]] : [[from, 1440], [0, from + len - 1440]];
}
const overlap = (a: [number, number][], b: [number, number][]) => a.reduce((t, [x0, x1]) => t + b.reduce((u, [y0, y1]) => u + Math.max(0, Math.min(x1, y1) - Math.max(x0, y0)), 0), 0);

/** How like the earlier nights this one is, 0 to 100: the share of the clock where this night and each of the four before it agree on asleep. */
export function consistencyOf(last: NightLike, before: NightLike[]): number | null {
  const prev = before.slice(0, 4);
  if (prev.length < 2) return null;
  const a = spans(last);
  const sizeA = a.reduce((t, [x, y]) => t + y - x, 0);
  const each = prev.map((p) => {
    const b = spans(p);
    const sizeB = b.reduce((t, [x, y]) => t + y - x, 0);
    const both = overlap(a, b);
    return both / Math.max(1, sizeA + sizeB - both);
  });
  return Math.round(mean(each) * 100);
}

export interface SleepPerformance {
  score: number;
  need: SleepNeedParts;
  parts: { name: string; text: string; points: number; of: number }[];
}

const hm = (m: number) => `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`;

/** `nights` newest first, the first being the one to score. */
export function sleepPerformance(nights: NightLike[], yesterdayStrain: number | null): SleepPerformance | null {
  const last = nights[0];
  if (!last) return null;
  const need = sleepNeedOf(nights, yesterdayStrain);
  const sufficiency = clamp(last.asleepMinutes / need.total, 0, 1) * 100;
  const efficiency = last.totalMinutes > 0 ? clamp(last.asleepMinutes / last.totalMinutes, 0, 1) * 100 : null;
  const consistency = consistencyOf(last, nights.slice(1));
  const pillars = [
    { name: 'Sufficiency', text: `${hm(last.asleepMinutes)} of the ${hm(need.total)} you needed`, value: sufficiency, w: 50 },
    ...(consistency === null ? [] : [{ name: 'Consistency', text: `${consistency}% like the nights before`, value: consistency, w: 25 }]),
    ...(efficiency === null ? [] : [{ name: 'Efficiency', text: `${Math.round(efficiency)}% of your time in bed was asleep`, value: efficiency, w: 25 }]),
  ];
  const total = pillars.reduce((a, p) => a + p.w, 0);
  const score = Math.round(pillars.reduce((a, p) => a + (p.value * p.w) / total, 0));
  return { score, need, parts: pillars.map((p) => ({ name: p.name, text: p.text, points: (p.value / 100) * p.w, of: p.w })) };
}

export const sleepZone = (score: number): 'good' | 'fair' | 'poor' => (score >= 85 ? 'good' : score >= 70 ? 'fair' : 'poor');

// ---------- recovery ----------
export type RecoveryZone = 'green' | 'yellow' | 'red';
export const recoveryZone = (score: number): RecoveryZone => (score >= 67 ? 'green' : score >= 34 ? 'yellow' : 'red');

export interface RecoveryInput {
  /** Daily means, oldest first, null where there was no reading. The last one is the latest night. */
  hrv: (number | null)[];
  resting: (number | null)[];
  breathing: (number | null)[];
  /** Sleep performance of the latest night, when known. */
  sleepPerformance: number | null;
}

export interface Contributor {
  id: 'hrv' | 'resting' | 'sleep' | 'breathing';
  name: string;
  /** What it was, what is usual, in the figure's own unit. */
  value: number | null;
  usual: number | null;
  unit: string;
  /** -1 to 1: how far it helps (above 0) or hurts (below 0) recovery. */
  lean: number;
  text: string;
}

export interface RecoveryResult {
  score: number;
  zone: RecoveryZone;
  contributors: Contributor[];
  /** Readings of the longest baseline behind it, and whether it is still short of a full one. */
  baselineDays: number;
  calibrating: boolean;
}

/** A reading against the ones before it: how many usual spreads away, with a floor so a very steady person is not scored on noise. */
function zOf(series: (number | null)[], floorShare: number): { z: number; value: number; usual: number; n: number } | null {
  const vals = series.filter(isNum);
  if (vals.length < BASELINE_MIN + 1) return null;
  // The newest reading must be from the last two days, or "latest night" is a stale number.
  const tail = series.slice(-2).filter(isNum);
  if (!tail.length) return null;
  const value = tail[tail.length - 1];
  const earlier = vals.slice(0, -1).slice(-30);
  const usual = mean(earlier);
  const spread = Math.max(sd(earlier), usual * floorShare);
  return { z: (value - usual) / spread, value, usual, n: earlier.length };
}

const squash = (x: number) => 1 / (1 + Math.exp(-x));

export function recoveryOf(input: RecoveryInput): RecoveryResult | null {
  const hrv = zOf(input.hrv, 0.08);
  const rhr = zOf(input.resting, 0.03);
  const breath = zOf(input.breathing, 0.04);
  if (!hrv && !rhr) return null;
  const sleepZ = input.sleepPerformance === null ? null : (input.sleepPerformance - 80) / 15;
  const parts = [
    ...(hrv ? [{ z: clamp(hrv.z, -3, 3), w: 0.55 }] : []),
    ...(rhr ? [{ z: clamp(-rhr.z, -3, 3), w: 0.2 }] : []),
    ...(sleepZ === null ? [] : [{ z: clamp(sleepZ, -3, 3), w: 0.25 }]),
  ];
  const w = parts.reduce((a, p) => a + p.w, 0);
  const raw = parts.reduce((a, p) => a + p.z * (p.w / w), 0);
  // Breathing hardly moves from day to day, so it counts only as a guard: a big jump pulls recovery down.
  const guard = breath && Math.abs(breath.z) > 2 ? Math.min(15, (Math.abs(breath.z) - 2) * 7.5) : 0;
  const score = Math.round(clamp(squash(raw * 0.9 + 0.35) * 100 - guard, 1, 99));
  const lean = (z: number) => Math.round(clamp(z / 2, -1, 1) * 100) / 100;
  const contributors: Contributor[] = [
    ...(hrv ? [{ id: 'hrv' as const, name: 'Heart rate variability', value: hrv.value, usual: hrv.usual, unit: 'ms', lean: lean(hrv.z), text: `${Math.round(hrv.value)} ms, usual ${Math.round(hrv.usual)}` }] : []),
    ...(rhr ? [{ id: 'resting' as const, name: 'Resting heart rate', value: rhr.value, usual: rhr.usual, unit: 'bpm', lean: lean(-rhr.z), text: `${Math.round(rhr.value)} bpm, usual ${Math.round(rhr.usual)}` }] : []),
    ...(sleepZ === null ? [] : [{ id: 'sleep' as const, name: 'Sleep performance', value: input.sleepPerformance, usual: null, unit: '%', lean: lean(sleepZ), text: `${input.sleepPerformance}%` }]),
    ...(breath ? [{ id: 'breathing' as const, name: 'Breathing rate', value: breath.value, usual: breath.usual, unit: 'per min', lean: guard ? -lean(Math.abs(breath.z) - 1) : 0, text: `${breath.value.toFixed(1)} per min, usual ${breath.usual.toFixed(1)}` }] : []),
  ];
  const baselineDays = Math.max(hrv?.n ?? 0, rhr?.n ?? 0);
  return { score, zone: recoveryZone(score), contributors, baselineDays, calibrating: baselineDays < BASELINE_FULL };
}

export const recoveryWords = (zone: RecoveryZone) => (zone === 'green' ? 'Well recovered' : zone === 'yellow' ? 'Holding steady' : 'Run down');

export const recoveryHint = (zone: RecoveryZone) =>
  zone === 'green' ? 'Your body is ready for a hard day if you want one.' : zone === 'yellow' ? 'A steady day suits you: moderate effort is fine.' : 'Go easy today. Rest, water and an early night help it come back.';

// ---------- strain ----------
export type StrainZone = 'light' | 'moderate' | 'high' | 'all-out';
export const strainZone = (s: number): StrainZone => (s >= 18 ? 'all-out' : s >= 14 ? 'high' : s >= 10 ? 'moderate' : 'light');
export const STRAIN_WORDS: Record<StrainZone, string> = { light: 'Light', moderate: 'Moderate', high: 'High', 'all-out': 'All out' };

/** How much heart-rate reserve a minute at `hr` is worth: Banister's weighting, which rises steeply as the heart works harder. */
export const trimpPerMinute = (hr: number, rest: number, max: number) => {
  const x = clamp((hr - rest) / Math.max(20, max - rest), 0, 1);
  return x * 0.64 * Math.exp(1.92 * x);
};

/** 0 to 21 from a day's load. The curve flattens, so each point asks for more than the last and 21 is never quite reached. */
export const strainFromLoad = (load: number) => Math.round(21 * (1 - Math.exp(-Math.max(0, load) / 240)) * 10) / 10;

export interface StrainInput {
  /** One entry per hour of the day so far: the start time and the average heart rate (null when there was none). */
  hours: { start: string; hr: number | null }[];
  /** Workouts of the day with the minutes spent in each of five zones (as a share of the highest heart rate seen), when known. */
  workouts: { start: string; end: string; zoneMinutes: number[] | null; minutes: number }[];
  rest: number;
  max: number;
  steps: number | null;
  activeKcal: number | null;
}

export interface StrainResult {
  strain: number;
  zone: StrainZone;
  /** Where the number came from. */
  source: 'heart' | 'estimate';
  load: number;
  /** Share of the load that came from workouts, 0 to 1. */
  fromWorkouts: number;
  /** The heart rate the effort was measured against. */
  rest: number;
  max: number;
}

/** The mid-point of each zone, as a share of the highest heart rate (the zones are those of the workout cards). */
const ZONE_MID = [0.55, 0.65, 0.75, 0.85, 0.95];

export function strainOf(input: StrainInput): StrainResult | null {
  const { hours, workouts, rest, max } = input;
  const measured = hours.filter((h) => isNum(h.hr));
  const inWorkout = (iso: string) => { const t = new Date(iso).getTime(); return workouts.some((w) => t >= new Date(w.start).getTime() - 3_600_000 + 1 && t < new Date(w.end).getTime()); };
  let hourly = 0;
  for (const h of measured) if (!inWorkout(h.start)) hourly += trimpPerMinute(h.hr as number, rest, max) * 60;
  let fromWorkouts = 0;
  for (const w of workouts) {
    if (w.zoneMinutes) fromWorkouts += w.zoneMinutes.reduce((a, m, k) => a + m * trimpPerMinute(ZONE_MID[k] * max, rest, max), 0);
  }
  if (measured.length >= 4) {
    // Hours not measured sit at the resting rate, so a day that is not over is not punished for hours still to come.
    const load = hourly + fromWorkouts;
    return { strain: strainFromLoad(load), zone: strainZone(strainFromLoad(load)), source: 'heart', load, fromWorkouts: load > 0 ? fromWorkouts / load : 0, rest, max };
  }
  if (input.steps === null && input.activeKcal === null) return null;
  // No heart rate: a plain walk adds about as much as its steps and calories suggest, on top of the quiet of the day.
  const load = 56 + (input.steps ?? 0) * 0.008 + (input.activeKcal ?? 0) * 0.15;
  return { strain: strainFromLoad(load), zone: strainZone(strainFromLoad(load)), source: 'estimate', load, fromWorkouts: 0, rest, max };
}

/** The strain worth aiming for today, from how recovered the person is. */
export function strainTarget(zone: RecoveryZone): [number, number] {
  return zone === 'green' ? [14, 18] : zone === 'yellow' ? [10, 14] : [4, 10];
}

export const DAY_MS = DAY;
