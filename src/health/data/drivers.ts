/**
 * What is affecting the body, in the person's own numbers: sleep, walking, workouts, food, resting heart rate, stress, blood oxygen and
 * water. Each has a value (what was measured), a verdict (going well, or worth a look) and the one part of the body it points at. Only what
 * there is data for is here, and no two drivers point at the same part. The body shows the most telling few as pointers; its list shows all.
 *
 * These are plain reads of the person's own figures against the usual references (7h 30m of sleep, the step goal, 2 L of water). They say
 * how a part is being supported, not that anything is wrong.
 */
import { DAY, startOfDay } from '../core/util';
import type { IconName } from '../ui/icons';
import type { AppData } from './health';
import { topSources } from './coverage';
import { SLEEP_TARGET } from './insights';
import type { Scores } from './layers';
import { NUTRIENTS } from './nutrients';
import type { RegionId } from './nutrients';
import { LEVELS, levelOf } from './stress';
import { currentWalking, stepGoal } from './walking';
import { WATER_GOAL, waterOn } from './water';

export type DriverId = 'sleep' | 'walking' | 'activity' | 'food' | 'heart' | 'stress' | 'oxygen' | 'water';

export interface Driver {
  id: DriverId;
  title: string;
  icon: IconName;
  region: RegionId;
  tone: 'watch' | 'good';
  /** What was measured, short: "6h 44m", "7.2k a day". */
  value: string;
  /** The verdict in a few words: "short on rest", "well worked". */
  note: string;
  /** How far from fine, 0 to 1: how much it deserves a pointer. 0 when it is going well. */
  severity: number;
  /** For food that is short of something: a few everyday foods that are good sources of it, as a sentence ("Try salmon, walnuts or chia"). */
  tip?: string;
}

/** Where the drivers sit in lists and, among those going well, which come first when there is room for only a few pointers. */
export const DRIVER_ORDER: DriverId[] = ['sleep', 'walking', 'activity', 'food', 'heart', 'stress', 'oxygen', 'water'];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const hm = (min: number) => `${Math.floor(min / 60)}h ${Math.round(min % 60)}m`;
const kilo = (n: number) => `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;

/** A driver measured as a share of a reference: under `low` is worth a look. */
function byShare(id: DriverId, title: string, icon: IconName, region: RegionId, share: number, low: number, value: string, notes: [string, string]): Driver {
  const watch = share < low;
  return { id, title, icon, region, tone: watch ? 'watch' : 'good', value, note: watch ? notes[0] : notes[1], severity: watch ? clamp01(1 - share / low) : 0 };
}

export function drivers(d: AppData | null, scores: Scores): Driver[] {
  const out: Driver[] = [];
  const used = new Set<RegionId>();
  const add = (x: Driver | null) => {
    if (!x || used.has(x.region)) return;
    used.add(x.region);
    out.push(x);
  };
  const now = Date.now();

  // Sleep: last night against 7h 30m. Points at the brain.
  const sleep = d?.insights?.sleep;
  if (sleep) add(byShare('sleep', 'Sleep', 'moon', 'brain', sleep.asleep / SLEEP_TARGET, 0.85, hm(sleep.asleep), ['short on rest', 'well rested']));

  // Heart: resting rate against the person's own usual. Higher than usual by 3 or more is worth a look.
  const trends = d?.insights?.trends;
  if (trends && trends.restingLatest !== null) {
    const latest = Math.round(trends.restingLatest);
    const up = trends.restingBaseline === null ? 0 : trends.restingLatest - trends.restingBaseline;
    const watch = up >= 3;
    add({
      id: 'heart', title: 'Heart', icon: 'heart', region: 'heart', tone: watch ? 'watch' : 'good', value: `${latest} bpm`,
      note: watch ? `resting up ${Math.round(up)}` : trends.restingBaseline === null ? 'resting rate' : 'steady', severity: watch ? clamp01(up / 10) : 0,
    });
  }

  // Stress: today's estimate. Raised or high is worth a look. Points at the nerves.
  if (d?.stress?.today != null) {
    const score = d.stress.today;
    const level = levelOf(score);
    add({ id: 'stress', title: 'Stress', icon: 'zap', region: 'nerves', tone: level >= 2 ? 'watch' : 'good', value: LEVELS[level].toLowerCase(), note: level >= 2 ? 'wound up' : 'calm', severity: level >= 2 ? clamp01(score / 100) : 0 });
  }

  // Blood oxygen: the average. Under 95% is worth a look. Points at the lungs.
  if (d?.spo2) {
    const avg = d.spo2.avg;
    add({ id: 'oxygen', title: 'Oxygen', icon: 'wind', region: 'lungs', tone: avg < 95 ? 'watch' : 'good', value: `${Math.round(avg)}%`, note: avg < 95 ? 'a little low' : 'steady', severity: avg < 95 ? clamp01((95 - avg) / 8) : 0 });
  }

  // Water: the average of the last three whole days with any logged. Points at the kidneys.
  const water = [1, 2, 3].map((n) => waterOn(new Date(now - n * DAY))).filter((ml) => ml > 0);
  if (water.length) {
    const ml = mean(water);
    add(byShare('water', 'Water', 'droplet', 'kidneys', ml / WATER_GOAL, 0.6, `${(ml / 1000).toFixed(1)} L a day`, ['low on water', 'well hydrated']));
  }

  // Walking: the last week's steps a day against the step goal. Points at the muscles.
  const walking = currentWalking();
  if (walking) {
    const today = startOfDay(new Date(now)).getTime();
    const week = walking.days.filter((x) => x.steps !== null && x.date.getTime() < today).slice(-7).map((x) => x.steps as number);
    if (week.length >= 3) {
      const avg = mean(week);
      add(byShare('walking', 'Walking', 'steps', 'muscles', avg / stepGoal(), 0.6, `${kilo(avg)} a day`, ['not much walking', 'well walked']));
    }
  }

  // Activity: how much of the body this week's steps and workouts have used. Points at the part used least (or best, when all is well).
  const activity = scores.by.activity;
  const workouts = d?.workouts.filter((w) => now - new Date(w.startDate).getTime() < 7 * DAY).length ?? 0;
  const parts = (['heart', 'lungs', 'bones', 'muscles'] as RegionId[]).filter((r) => activity[r] !== undefined && !used.has(r));
  if (parts.length) {
    const low = parts.reduce((a, b) => (activity[b]! < activity[a]! ? b : a));
    const region = activity[low]! < 0.6 ? low : parts.reduce((a, b) => (activity[b]! > activity[a]! ? b : a));
    add(byShare('activity', 'Activity', 'dumbbell', region, activity[region]!, 0.6, workouts ? `${workouts} workout${workouts > 1 ? 's' : ''} this week` : 'no workouts', ['little use', 'well worked']));
  }

  // Food: the part food supports least this week (or best, when all is well), and the nutrient behind it. Takes a part nothing else has.
  const nut = Object.keys(scores.by.nutrition).filter((r) => !used.has(r as RegionId)) as RegionId[];
  if (nut.length) {
    const table = scores.by.nutrition;
    const low = nut.reduce((a, b) => (table[b]! < table[a]! ? b : a));
    const region = table[low]! < 0.6 ? low : nut.reduce((a, b) => (table[b]! > table[a]! ? b : a));
    const worst = [...scores.nutrition.regions[region].nutrients].sort((a, b) => a.share - b.share)[0];
    const nutrient = NUTRIENTS.find((n) => n.id === worst?.id)?.label.toLowerCase();
    const watch = table[region]! < 0.6;
    const sources = watch && worst ? topSources(worst.id, 3).map((f) => f.label.toLowerCase()) : [];
    const tip = sources.length ? `Try ${sources.length > 1 ? `${sources.slice(0, -1).join(', ')} or ${sources[sources.length - 1]}` : sources[0]}` : undefined;
    add({ id: 'food', title: 'Food', icon: 'food', region, tone: watch ? 'watch' : 'good', value: watch && nutrient ? `low ${nutrient}` : 'on track', note: watch ? 'under-fed' : 'well fed', severity: watch ? clamp01(1 - table[region]! / 0.6) : 0, tip });
  }

  return out.sort((a, b) => DRIVER_ORDER.indexOf(a.id) - DRIVER_ORDER.indexOf(b.id));
}

/** The few that get a pointer on the body: what is worth a look first (worst first), then what is going well in the usual order. */
export function pinnedDrivers(list: Driver[], max: number): Driver[] {
  const watch = list.filter((x) => x.tone === 'watch').sort((a, b) => b.severity - a.severity);
  const good = list.filter((x) => x.tone === 'good');
  return [...watch, ...good].slice(0, max).sort((a, b) => DRIVER_ORDER.indexOf(a.id) - DRIVER_ORDER.indexOf(b.id));
}
