/**
 * Sleep performance, recovery and strain, worked out on the phone in the way WHOOP describes its own: against the person's own baseline, not a
 * fixed table. These are estimates from what Health Connect returns, not WHOOP's numbers and not medical measures.
 *
 * - Sleep performance (0 to 100): how much of tonight's need was slept (sufficiency), how regular the nights are (consistency) and how much of
 *   the time in bed was asleep (efficiency). The need is a personal baseline, plus a little for yesterday's strain, plus a share of the recent debt.
 * - Recovery (1 to 100): last night's heart-rate variability (in logs, RMSSD) and resting heart rate against the person's last 30 days (a usual
 *   day scores 74), with sleep performance and breathing rate, weighted 40 / 25 / 25 / 10 and re-shared when one is missing. Two safety limits
 *   multiply on top, so good sleep cannot hide a body out of range on its vitals, nor calm vitals a very short night. Green 67 and up,
 *   yellow 34 to 66, red 33 and under.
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

/** Minutes of the day (0 to 1440) a night covers, as 1440 flags: 1 where asleep. A night that runs past midnight wraps. */
function maskOf(n: NightLike): Uint8Array {
  const m = new Uint8Array(1440);
  for (const [a, b] of spans(n)) m.fill(1, a, Math.min(1440, b));
  return m;
}

/** The nights woke on consecutive calendar days, so comparing their clock times is comparing day to day (whatever time each one ended at). */
const nextDay = (newer: NightLike, older: NightLike) => {
  const midnight = (iso: string) => { const d = new Date(iso); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  return Math.round((midnight(newer.end) - midnight(older.end)) / DAY) === 1;
};

export interface Regularity {
  /** The Sleep Regularity Index: -100 (opposite every day) through 0 (no pattern) to 100 (the same minute every day). Adults typically score about 81. */
  index: number;
  /** How many day-to-day comparisons it rests on. */
  pairs: number;
}

/** The typical adult's index (UK Biobank median), for the person to compare against. */
export const TYPICAL_REGULARITY = 81;

/**
 * The Sleep Regularity Index (Phillips et al., 2017): for each pair of consecutive days, the share of the clock where the person was in the same
 * state (asleep or awake) 24 hours apart, averaged over the last week and mapped to -100..100. Unlike a bedtime spread it counts naps and a late
 * waking, and a night missing from the record is skipped, not counted as awake. It predicts health at least as well as how long you sleep.
 * `nights` newest first; needs three nights in a row to say anything.
 */
export function regularityOf(nights: NightLike[]): Regularity | null {
  const week = nights.slice(0, 7);
  const masks = week.map(maskOf);
  let agree = 0;
  let pairs = 0;
  for (let i = 0; i + 1 < week.length; i++) {
    if (!nextDay(week[i], week[i + 1])) continue;
    let same = 0;
    for (let k = 0; k < 1440; k++) if (masks[i][k] === masks[i + 1][k]) same++;
    agree += same / 1440;
    pairs++;
  }
  if (pairs < 2) return null;
  return { index: Math.round(-100 + 200 * (agree / pairs)), pairs };
}

/** How like the earlier nights this one is, 0 to 100: the Sleep Regularity Index of the last week, with anything below 0 counted as 0. */
export function consistencyOf(last: NightLike, before: NightLike[]): number | null {
  const r = regularityOf([last, ...before]);
  return r ? clamp(r.index, 0, 100) : null;
}

export interface SleepPerformance {
  score: number;
  need: SleepNeedParts;
  /** How regular the last week of sleep was (the Sleep Regularity Index), when there are three nights in a row to say. */
  regularity: Regularity | null;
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
  const regularity = regularityOf(nights);
  const consistency = regularity ? clamp(regularity.index, 0, 100) : null;
  const pillars = [
    { name: 'Sufficiency', text: `${hm(last.asleepMinutes)} of the ${hm(need.total)} you needed`, value: sufficiency, w: 50 },
    ...(consistency === null ? [] : [{ name: 'Consistency', text: `regularity ${regularity!.index} (adults typically ${TYPICAL_REGULARITY})`, value: consistency, w: 25 }]),
    ...(efficiency === null ? [] : [{ name: 'Efficiency', text: `${Math.round(efficiency)}% of your time in bed was asleep`, value: efficiency, w: 25 }]),
  ];
  const total = pillars.reduce((a, p) => a + p.w, 0);
  const score = Math.round(pillars.reduce((a, p) => a + (p.value * p.w) / total, 0));
  return { score, need, regularity, parts: pillars.map((p) => ({ name: p.name, text: p.text, points: (p.value / 100) * p.w, of: p.w })) };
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
  /** Minutes actually asleep last night, when known: a very short night caps the score however good the rest looks. */
  sleepMinutes?: number | null;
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

/** Why the score was held below what the weighted average gave: a safety limit that a good sleep cannot buy back. */
export interface RecoveryCap {
  kind: 'vitals' | 'sleep';
  /** What the score was multiplied by, 0 to 1. */
  factor: number;
  /** In plain words, for the person. */
  reason: string;
}

/** The last seven nights of heart-rate variability against the person's usual band (in ms): a trend, so one noisy night is not the story. */
export interface HrvTrend {
  average: number;
  usual: number;
  low: number;
  high: number;
  position: 'below' | 'within' | 'above';
}

export interface RecoveryResult {
  score: number;
  zone: RecoveryZone;
  contributors: Contributor[];
  /** Readings of the longest baseline behind it, and whether it is still short of a full one. */
  baselineDays: number;
  calibrating: boolean;
  /** Set when a safety limit held the score down. */
  capped: RecoveryCap | null;
  hrvTrend: HrvTrend | null;
}

/** The weights, before any signal that is missing is left out and the rest share its weight. */
const W = { hrv: 0.4, resting: 0.25, sleep: 0.25, breathing: 0.1 } as const;
/** Under this share of the weights present (the watch was not worn), no score is made rather than a made-up one. */
const MIN_WEIGHT = 0.5;

/** Readings beyond this many spreads from the rest are a bad night's sensor, not the person: they are pulled in before the baseline is worked out. */
const WINSOR = 3;

function winsorized(vals: number[]): number[] {
  const m = mean(vals);
  const s = sd(vals);
  if (s === 0) return vals;
  return vals.map((v) => clamp(v, m - WINSOR * s, m + WINSOR * s));
}

/**
 * A reading against the ones before it: how many usual spreads away, with a floor so a very steady person is not scored on noise. The earlier
 * readings are pulled in at three spreads first. `log` works in logs (heart-rate variability is lopsided: a few high nights drag a plain mean up).
 */
function zOf(series: (number | null)[], floorShare: number, log = false): { z: number; value: number; usual: number; n: number; earlier: number[] } | null {
  const raw = series.filter(isNum).filter((v) => !log || v > 0);
  if (raw.length < BASELINE_MIN + 1) return null;
  // The newest reading must be from the last two days, or "latest night" is a stale number.
  const tail = series.slice(-2).filter(isNum).filter((v) => !log || v > 0);
  if (!tail.length) return null;
  const value = tail[tail.length - 1];
  const earlierRaw = raw.slice(0, -1).slice(-30);
  const earlier = winsorized(log ? earlierRaw.map(Math.log) : earlierRaw);
  const x = log ? Math.log(value) : value;
  const usual = mean(earlier);
  const spread = Math.max(sd(earlier), Math.abs(usual) * (log ? floorShare / 4 : floorShare));
  return { z: (x - usual) / spread, value, usual: log ? Math.exp(usual) : usual, n: earlier.length, earlier };
}

/**
 * A signed score, 0 to 1, from how far a reading is from usual (positive is better). The curve is shifted so a perfectly usual day lands at 74
 * ("good"), not 50: an ordinary morning should not read as a warning. A day 1.5 spreads better is 93; 1.5 worse is 39.
 */
export const shiftedLogistic = (z: number) => 1 / (1 + Math.exp(-(z + 1.05)));

/** Breathing costs nothing up to half a breath above usual, then falls off smoothly; only a rise is a problem. */
const breathingScore = (diff: number) => Math.exp(-(((Math.max(0, diff - 0.5)) / 1.6) ** 2));

export function recoveryOf(input: RecoveryInput): RecoveryResult | null {
  const hrv = zOf(input.hrv, 0.08, true);
  const rhr = zOf(input.resting, 0.03);
  const breath = zOf(input.breathing, 0.04);
  if (!hrv && !rhr) return null;

  const sub: { id: keyof typeof W; s: number }[] = [
    ...(hrv ? [{ id: 'hrv' as const, s: shiftedLogistic(clamp(hrv.z, -3, 3)) }] : []),
    ...(rhr ? [{ id: 'resting' as const, s: shiftedLogistic(clamp(-rhr.z, -3, 3)) }] : []),
    ...(input.sleepPerformance === null ? [] : [{ id: 'sleep' as const, s: clamp(input.sleepPerformance / 100, 0, 1) }]),
    ...(breath ? [{ id: 'breathing' as const, s: breathingScore(breath.value - breath.usual) }] : []),
  ];
  // A signal that is missing does not count against the person: the rest share its weight. Too little left and there is no score at all.
  const present = sub.reduce((a, p) => a + W[p.id], 0);
  if (present < MIN_WEIGHT) return null;
  const linear = (100 * sub.reduce((a, p) => a + W[p.id] * p.s, 0)) / present;

  // Safety limits that multiply, not average: a good night's sleep must not hide a body that is out of range on its vital signs, nor the
  // other way round. A plain weighted average scored the start of a fever as "moderate".
  const outliers = [hrv && hrv.z < -2, rhr && rhr.z > 2, breath && breath.z > 2].filter(Boolean).length;
  const gVitals = outliers >= 3 ? 0.6 : 1;
  const hours = input.sleepMinutes == null ? null : input.sleepMinutes / 60;
  const gSleep = hours !== null && hours < 5.5 ? clamp(0.35 + 0.65 * (hours / 5.5) ** 2, 0.25, 1) : 1;
  const factor = Math.min(gVitals, gSleep);
  const score = Math.round(clamp(linear * factor, 1, 99));
  const capped: RecoveryCap | null =
    factor >= 1
      ? null
      : gVitals <= gSleep
        ? { kind: 'vitals', factor, reason: 'Your heart rate variability, resting heart rate and breathing are all off from your usual at once. That can be the start of an illness or heavy strain, so the score is held down. Rest, and watch how you feel.' }
        : { kind: 'sleep', factor, reason: `You slept under 5½ hours, which holds recovery down however steady the rest looks. One short night is not made up in a single night.` };

  const lean = (z: number) => Math.round(clamp(z / 2, -1, 1) * 100) / 100;
  const sleepLean = input.sleepPerformance === null ? 0 : lean((input.sleepPerformance - 80) / 15);
  const contributors: Contributor[] = [
    ...(hrv ? [{ id: 'hrv' as const, name: 'Heart rate variability', value: hrv.value, usual: hrv.usual, unit: 'ms', lean: lean(hrv.z), text: `${Math.round(hrv.value)} ms, usual ${Math.round(hrv.usual)}` }] : []),
    ...(rhr ? [{ id: 'resting' as const, name: 'Resting heart rate', value: rhr.value, usual: rhr.usual, unit: 'bpm', lean: lean(-rhr.z), text: `${Math.round(rhr.value)} bpm, usual ${Math.round(rhr.usual)}` }] : []),
    ...(input.sleepPerformance === null ? [] : [{ id: 'sleep' as const, name: 'Sleep performance', value: input.sleepPerformance, usual: null, unit: '%', lean: sleepLean, text: `${input.sleepPerformance}%` }]),
    ...(breath ? [{ id: 'breathing' as const, name: 'Breathing rate', value: breath.value, usual: breath.usual, unit: 'per min', lean: Math.round((breathingScore(breath.value - breath.usual) - 1) * 100) / 100, text: `${breath.value.toFixed(1)} per min, usual ${breath.usual.toFixed(1)}` }] : []),
  ];

  // Seven nights of variability against the usual band (usual plus or minus half a spread, in logs): a trend, so one night is not the story.
  let hrvTrend: HrvTrend | null = null;
  const recentHrv = input.hrv.filter(isNum).filter((v) => v > 0).slice(-7);
  if (hrv && recentHrv.length >= 3) {
    const logs = hrv.earlier;
    const mu = mean(logs);
    const s = sd(logs);
    const average = Math.exp(mean(recentHrv.map(Math.log)));
    const low = Math.exp(mu - 0.5 * s);
    const high = Math.exp(mu + 0.5 * s);
    hrvTrend = { average, usual: Math.exp(mu), low, high, position: average < low ? 'below' : average > high ? 'above' : 'within' };
  }
  const baselineDays = Math.max(hrv?.n ?? 0, rhr?.n ?? 0);
  return { score, zone: recoveryZone(score), contributors, baselineDays, calibrating: baselineDays < BASELINE_FULL, capped, hrvTrend };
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
