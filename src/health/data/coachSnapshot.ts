import { DAY, startOfDay } from '../core/util';
import { change, fmt, latestScan, scanBefore } from './bodyScan';
import type { ScanKey } from './bodyScan';
import * as Food from './food';
import { calorieGoal } from './goals';
import type { AppData } from './health';
import { recoveryLabel } from './insights';
import { fmtMinutes } from './metrics';
import { myAge, myHeight } from './profile';
import { STRAIN_WORDS } from './performance';
import { LEVELS, levelOf } from './stress';
import { stepGoal } from './walking';
import { WATER_GOAL, waterOn } from './water';

/** One figure on the Coach page: what it is, its number, a line under it, how full it is (0 to 1, when that means something) and what to ask the coach about it. */
export interface SnapshotTile {
  id: 'age' | 'height' | `body-${ScanKey}` | 'food' | 'sleep' | 'recovery' | 'strain' | 'steps' | 'water' | 'activities' | 'heart' | 'stress';
  label: string;
  /** The number, or an en dash when there is nothing to show. */
  value: string;
  unit?: string;
  note: string;
  /** 0 to 1: a bar under the figure, for the ones with a goal or a scale. */
  fraction?: number | null;
  /** The question the tile puts to the coach when it is touched. */
  ask: string;
}

const n0 = (n: number) => Math.round(n).toLocaleString('en-US');
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const NONE = '–';

/**
 * Everything the Coach page shows about the person's day, from what the app already has: nothing is asked of the phone again. A tile with no data says so
 * in words ("Nothing logged") instead of showing zero, since a zero would read as a result.
 */
export function coachSnapshot(d: AppData | null, now = new Date()): { you: SnapshotTile[]; day: SnapshotTile[]; body: SnapshotTile[]; bodyDay: string | null } {
  const today = startOfDay(now);
  const yesterday = new Date(today.getTime() - DAY);
  const age = myAge();
  const heightCm = myHeight() ?? d?.byId.get('height')?.latest?.value;

  const you: SnapshotTile[] = [
    { id: 'age', label: 'Age', value: age === null ? NONE : String(age), unit: age === null ? undefined : 'years', note: age === null ? 'Add it in Profile' : 'Used for your body age', ask: 'How does my age change what I should aim for?' },
    { id: 'height', label: 'Height', value: heightCm ? n0(heightCm) : NONE, unit: heightCm ? 'cm' : undefined, note: myHeight() ? 'You added it' : heightCm ? 'From Health Connect' : 'Add it in the Weight page', ask: 'What is a healthy weight range for my height?' },
  ];

  const meals = Food.inRange(yesterday.getTime(), today.getTime() - 1);
  const eaten = Food.totalsOf(meals).kcal;
  const goal = calorieGoal();
  const sleep = d?.insights?.sleep ?? null;
  const lastNight = d?.sleep?.[0] ?? null;
  const recovery = d?.insights?.recovery ?? null;
  const strain = d?.insights?.strain ?? null;
  const steps = d?.byId.get('steps')?.today;
  const stepsAim = stepGoal();
  const water = waterOn(now);
  const todays = (d?.workouts ?? []).filter((w) => new Date(w.startDate).getTime() >= today.getTime());
  const activeMinutes = todays.reduce((a, w) => a + (new Date(w.endDate).getTime() - new Date(w.startDate).getTime()) / 60_000, 0);
  const hourly = (d?.byId.get('heartRate')?.hourly ?? []).filter((v): v is number => typeof v === 'number');
  const heart = hourly.length ? hourly.reduce((a, b) => a + b, 0) / hourly.length : d?.byId.get('heartRate')?.latest?.value ?? null;
  const stress = d?.stress?.today ?? null;

  const day: SnapshotTile[] = [
    { id: 'food', label: 'Yesterday’s food', value: meals.length ? n0(eaten) : NONE, unit: meals.length ? 'kcal' : undefined, note: meals.length ? `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} · goal ${n0(goal)}` : 'Nothing logged', fraction: meals.length ? clamp01(eaten / goal) : null, ask: 'How was my eating yesterday?' },
    { id: 'sleep', label: 'Sleep', value: sleep ? fmtMinutes(sleep.asleep) : lastNight ? fmtMinutes(lastNight.asleepMinutes) : NONE, note: sleep ? `Performance ${sleep.score}%` : lastNight ? 'Last night' : 'No sleep recorded', fraction: sleep ? sleep.score / 100 : null, ask: 'How did I sleep last night, and what would help tonight?' },
    { id: 'recovery', label: 'Recovery', value: recovery ? String(recovery.score) : NONE, unit: recovery ? '%' : undefined, note: recovery ? recoveryLabel(recovery.score) : 'Still learning you', fraction: recovery ? recovery.score / 100 : null, ask: 'Why is my recovery what it is today?' },
    { id: 'strain', label: 'Strain', value: strain ? strain.strain.toFixed(1) : NONE, unit: strain ? '/ 21' : undefined, note: strain ? STRAIN_WORDS[strain.zone] : 'Nothing measured yet', fraction: strain ? strain.strain / 21 : null, ask: 'Is my strain right for my recovery today?' },
    { id: 'steps', label: 'Steps so far', value: typeof steps === 'number' ? n0(steps) : NONE, note: typeof steps === 'number' ? `${Math.round(clamp01(steps / stepsAim) * 100)}% of ${n0(stepsAim)}` : 'No steps yet', fraction: typeof steps === 'number' ? clamp01(steps / stepsAim) : null, ask: 'Will I reach my step goal today?' },
    { id: 'water', label: 'Water', value: n0(water), unit: 'ml', note: water > 0 ? `${Math.round(clamp01(water / WATER_GOAL) * 100)}% of ${n0(WATER_GOAL)}` : 'Nothing logged', fraction: clamp01(water / WATER_GOAL), ask: 'Am I drinking enough water?' },
    { id: 'activities', label: 'Activities', value: String(todays.length), note: todays.length ? `${n0(activeMinutes)} min today` : 'None today', fraction: null, ask: 'What kind of activity should I do today?' },
    { id: 'heart', label: 'Avg heart rate', value: heart === null ? NONE : n0(heart), unit: heart === null ? undefined : 'bpm', note: hourly.length ? 'Today so far' : heart === null ? 'No readings' : 'Latest reading', fraction: null, ask: 'What does my heart rate say about my day?' },
    { id: 'stress', label: 'Stress', value: stress === null ? NONE : String(Math.round(stress)), unit: stress === null ? undefined : '/ 100', note: stress === null ? 'No estimate yet' : LEVELS[levelOf(stress)], fraction: stress === null ? null : stress / 100, ask: 'How stressed is my body today and what can I do?' },
  ];
  return { you, day, ...bodyTiles() };
}

/** The figures of the latest body composition scan, as tiles: each with the scale's own word under it, or how it moved since the scan before. */
const BODY: { key: ScanKey; label: string; ask: string }[] = [
  { key: 'weight', label: 'Weight', ask: 'What does my weight and body score say about my progress?' },
  { key: 'bodyFat', label: 'Body fat', ask: 'Is my body fat in a healthy range, and how do I bring it down?' },
  { key: 'muscleMass', label: 'Muscle mass', ask: 'How is my muscle mass, and how can I build more?' },
  { key: 'bmi', label: 'BMI', ask: 'What does my BMI mean for me?' },
  { key: 'bodyWater', label: 'Body water', ask: 'Is my body water level good?' },
  { key: 'visceralFat', label: 'Visceral fat', ask: 'What should I do about my visceral fat?' },
  { key: 'bmr', label: 'BMR', ask: 'How many calories should I eat given my BMR?' },
  { key: 'bodyScore', label: 'Body score', ask: 'How can I raise my body score?' },
];

function bodyTiles(): { body: SnapshotTile[]; bodyDay: string | null } {
  const scan = latestScan();
  if (!scan) return { body: [], bodyDay: null };
  const before = scanBefore(scan);
  const body: SnapshotTile[] = [];
  for (const b of BODY) {
    const v = scan.values[b.key];
    if (v === undefined) continue;
    const d = change(scan, before, b.key);
    const f = SCAN_FIELD_UNIT[b.key];
    const moved = d === null ? '' : d === 0 ? 'No change' : `${d > 0 ? '▲' : '▼'} ${fmt(b.key, Math.abs(d))} since last scan`;
    const word = scan.labels?.[b.key];
    body.push({ id: `body-${b.key}`, label: b.label, value: fmt(b.key, v), unit: f || undefined, note: [word ? word.charAt(0) + word.slice(1).toLowerCase() : '', moved].filter(Boolean).join(' · ') || 'From your scale', fraction: b.key === 'bodyScore' ? v / 100 : null, ask: b.ask });
  }
  return { body, bodyDay: scan.day };
}
const SCAN_FIELD_UNIT: Record<string, string> = { weight: 'kg', bodyFat: '%', muscleMass: 'kg', bmi: '', bodyWater: '%', visceralFat: '%', bmr: 'kcal', bodyScore: '/ 100' };
