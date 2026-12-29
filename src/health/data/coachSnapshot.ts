import { startOfDay } from '../core/util';
import { change, fieldOf, fmt, latestScan, scanBefore } from './bodyScan';
import type { ScanKey } from './bodyScan';
import * as Food from './food';
import { calorieGoal } from './goals';
import type { AppData } from './health';
import { recoveryLabel } from './insights';
import { fmtMinutes } from './metrics';
import { connectedHeightCm, myAge, myHeight } from './profile';
import { STRAIN_WORDS } from './performance';
import { LEVELS, levelOf } from './stress';
import { stepGoal, stepsOn } from './walking';
import { WATER_GOAL, waterOn } from './water';

/** One figure on the Coach page: what it is, its number, a line under it, how full it is (0 to 1, when that means something) and what to ask the coach about it. */
export interface SnapshotTile {
  id: 'age' | 'height' | `body-${ScanKey}` | 'food' | 'todayFood' | 'sleep' | 'recovery' | 'strain' | 'steps' | 'water' | 'activities' | 'heart' | 'stress';
  label: string;
  /** The number, or an en dash when there is nothing to show. */
  value: string;
  unit?: string;
  note: string;
  /** 0 to 1: a bar under the figure, for the ones with a goal or a scale. */
  fraction?: number | null;
  goal?: string;
  /** The question the tile puts to the coach when it is touched. */
  ask: string;
}

type BodyTile = SnapshotTile & { metric: ScanKey; delta: number | null };

const n0 = (n: number) => Math.round(n).toLocaleString('en-US');
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const NONE = '–';

/**
 * Everything the Coach page shows about the person's day, from what the app already has: nothing is asked of the phone again. A tile with no data says so
 * in words ("Nothing logged") instead of showing zero, since a zero would read as a result.
 */
export function coachSnapshot(d: AppData | null, now = new Date()) {
  const today = startOfDay(now);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const age = myAge();
  const connected = connectedHeightCm(d?.byId.get('height')?.latest?.value);
  const savedHeight = myHeight();

  const you: SnapshotTile[] = [
    { id: 'age', label: 'Age', value: age === null ? NONE : String(age), unit: age === null ? undefined : 'years', note: age === null ? 'Add age' : 'Used for your body age', ask: 'How does my age change what I should aim for?' },
    { id: 'height', label: 'Height', value: savedHeight ? String(savedHeight) : connected ? n0(connected) : NONE, unit: savedHeight || connected ? 'cm' : undefined, note: savedHeight ? 'You added it' : connected ? 'From Health Connect' : 'Add height', ask: 'What is a healthy weight range for my height?' },
  ];

  const meals = Food.inRange(yesterday.getTime(), today.getTime() - 1);
  const eaten = Food.totalsOf(meals).kcal;
  const logged = Food.inRange(today.getTime(), now.getTime());
  const calories = Food.totalsOf(logged).kcal;
  const goal = calorieGoal();
  const sleep = d?.insights?.sleep ?? null;
  const lastNight = d?.sleep?.[0] ?? null;
  const recovery = d?.insights?.recovery ?? null;
  const strain = d?.insights?.strain ?? null;
  const steps = d ? stepsOn(d, now, now) : null;
  const stepsAim = stepGoal();
  const water = waterOn(now);
  const todays = (d?.workouts ?? []).filter((w) => {
    const at = new Date(w.startDate).getTime();
    return at >= today.getTime() && at <= now.getTime();
  });
  const activeMinutes = todays.reduce((a, w) => a + (new Date(w.endDate).getTime() - new Date(w.startDate).getTime()) / 60_000, 0);
  const hourly = (d?.byId.get('heartRate')?.hourly ?? []).filter((v): v is number => typeof v === 'number');
  const heart = hourly.length ? hourly.reduce((a, b) => a + b, 0) / hourly.length : d?.byId.get('heartRate')?.latest?.value ?? null;
  const stress = d?.stress?.today ?? null;

  const day: SnapshotTile[] = [
    { id: 'sleep', label: 'Sleep', value: sleep ? fmtMinutes(sleep.asleep) : lastNight ? fmtMinutes(lastNight.asleepMinutes) : NONE, note: sleep ? `Score ${sleep.score}%` : lastNight ? 'Last night' : 'No sleep data', fraction: sleep ? sleep.score / 100 : null, ask: 'How did I sleep last night, and what would help tonight?' },
    { id: 'recovery', label: 'Recovery', value: recovery ? String(recovery.score) : NONE, unit: recovery ? '%' : undefined, note: recovery ? recoveryLabel(recovery.score) : 'Calibrating', fraction: recovery ? recovery.score / 100 : null, ask: 'Why is my recovery what it is today?' },
    { id: 'strain', label: 'Strain', value: strain ? strain.strain.toFixed(1) : NONE, unit: strain ? '/ 21' : undefined, note: strain ? STRAIN_WORDS[strain.zone] : 'No data yet', fraction: strain ? strain.strain / 21 : null, ask: 'Is my strain right for my recovery today?' },
    { id: 'steps', label: 'Steps so far', value: steps === null ? NONE : n0(steps), goal: n0(stepsAim), note: steps === null ? 'No step data' : steps >= stepsAim ? 'Goal reached' : `${n0(stepsAim - steps)} to go`, fraction: steps === null ? null : clamp01(steps / stepsAim), ask: 'Will I reach my step goal today?' },
    { id: 'water', label: 'Water', value: n0(water), unit: 'ml', goal: n0(WATER_GOAL), note: water >= WATER_GOAL ? 'Goal reached' : water > 0 ? `${n0(WATER_GOAL - water)} ml to go` : 'Nothing logged', fraction: clamp01(water / WATER_GOAL), ask: 'Am I drinking enough water?' },
    { id: 'todayFood', label: 'Food', value: logged.length ? n0(calories) : NONE, unit: 'kcal', goal: n0(goal), note: logged.length ? `${logged.length} ${logged.length === 1 ? 'meal' : 'meals'}` : 'Nothing logged', fraction: logged.length ? clamp01(calories / goal) : null, ask: 'How does my food so far today compare with my goals?' },
    { id: 'activities', label: 'Activities', value: String(todays.length), note: todays.length ? `${n0(activeMinutes)} min today` : 'None today', fraction: null, ask: 'What kind of activity should I do today?' },
    { id: 'heart', label: 'Heart rate', value: heart === null ? NONE : n0(heart), unit: heart === null ? undefined : 'bpm', note: hourly.length ? 'Today’s average' : heart === null ? 'No readings' : 'Latest reading', fraction: null, ask: 'What does my heart rate say about my day?' },
    { id: 'stress', label: 'Stress', value: stress === null ? NONE : String(Math.round(stress)), unit: stress === null ? undefined : '/ 100', note: stress === null ? 'No estimate yet' : LEVELS[levelOf(stress)], fraction: stress === null ? null : stress / 100, ask: 'How stressed is my body today and what can I do?' },
    { id: 'food', label: 'Yesterday’s food', value: meals.length ? n0(eaten) : NONE, unit: meals.length ? 'kcal' : undefined, note: meals.length ? `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}` : 'Nothing logged', ask: 'How was my eating yesterday?' },
  ];
  return { you, day, connected, ...bodyTiles() };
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

function bodyTiles() {
  const scan = latestScan();
  const body: BodyTile[] = [];
  if (!scan) return { body, bodyDay: null, previousDay: null };
  const before = scanBefore(scan);
  for (const b of BODY) {
    const v = scan.values[b.key];
    if (v === undefined) continue;
    const d = change(scan, before, b.key);
    const unit = b.key === 'bodyScore' ? '/ 100' : fieldOf(b.key).unit;
    const note = d === null ? 'No comparison' : d === 0 ? 'No change' : `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)}${unit === '%' ? ' percentage points' : ''} since last scan`;
    body.push({ id: `body-${b.key}`, metric: b.key, delta: d, label: b.label, value: fmt(b.key, v), unit, note, ask: b.ask });
  }
  return { body, bodyDay: scan.day, previousDay: before?.day ?? null };
}
