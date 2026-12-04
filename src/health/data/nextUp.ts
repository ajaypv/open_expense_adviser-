/**
 * What to do next, from the person's own day: the dose that is due, a meal to log, water to catch up on, steps still to walk, a breathing
 * break when stress is up, when to be in bed, something to eat for what food is short of, a workout for a week without one. Only what
 * there is to do right now: when the day is in hand the list is empty, and the page says so.
 *
 * Plain suggestions from the figures, not advice: the references are the same ones the body uses (the step goal, 2 L of water, 7h 30m).
 */
import { startOfDay } from '../core/util';
import type { IconName } from '../ui/icons';
import type { Driver } from './drivers';
import * as Food from './food';
import type { AppData } from './health';
import { fmtMinutes } from './metrics';
import { REGION } from './nutrients';
import { nextDose } from './records';
import { clock, sleepNeed } from './sleepNeed';
import { LEVELS, levelOf } from './stress';
import { stepGoal } from './walking';
import { WATER_GOAL, waterOn } from './water';

/** What a row can do when it is tapped; the screen decides how (a sheet, or another place in the app). */
export type NextAction = 'water' | 'meal' | 'breathe' | 'activity' | 'medicines' | 'sleep' | 'food';

export interface NextItem {
  id: string;
  icon: IconName;
  title: string;
  detail: string;
  /** A word about when: "Now", "Overdue", "Tonight". */
  when?: string;
  /** Worth doing now, as against sometime today: shown first, and marked. */
  urgent: boolean;
  action?: { label: string; kind: NextAction };
}

/** The most rows: a list to act on, not a record. */
const MAX_ITEMS = 6;
const round100 = (n: number) => Math.max(100, Math.round(n / 100) * 100);

export function nextUp(d: AppData, drivers: Driver[], now = new Date()): NextItem[] {
  const items: NextItem[] = [];
  const t = now.getTime();
  const hour = now.getHours() + now.getMinutes() / 60;
  const dayStart = startOfDay(now).getTime();

  // A dose: the next one not yet answered, or one that is overdue.
  const dose = nextDose(t);
  if (dose) {
    const overdue = dose.at < t;
    const when = new Date(dose.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    items.push({
      id: 'dose',
      icon: 'shield',
      title: `${dose.med.name}${dose.med.dose ? `, ${dose.med.dose}` : ''}`,
      detail: overdue ? `It was due at ${when}.` : `Due at ${when}.`,
      when: overdue ? 'Overdue' : undefined,
      urgent: overdue,
      action: { label: 'Open', kind: 'medicines' },
    });
  }

  // A meal: by mid-morning one is expected, by mid-afternoon two, by the evening three.
  const logged = Food.inRange(dayStart, t).length;
  const expected = hour >= 20 ? 3 : hour >= 14.5 ? 2 : hour >= 10 ? 1 : 0;
  if (logged < expected) {
    const name = ['breakfast', 'lunch', 'dinner'][expected - 1];
    items.push({
      id: 'meal',
      icon: 'food',
      title: `Log your ${name}`,
      detail: logged ? `${logged} meal${logged > 1 ? 's' : ''} logged so far today.` : 'Nothing logged yet today.',
      when: 'Now',
      urgent: true,
      action: { label: 'Scan a meal', kind: 'meal' },
    });
  }

  // A breathing break when stress is raised.
  const stress = d.stress?.today;
  if (stress != null && levelOf(stress) >= 2) {
    items.push({
      id: 'breathe',
      icon: 'wind',
      title: 'Take a two-minute breathing break',
      detail: `Stress looks ${LEVELS[levelOf(stress)].toLowerCase()} today.`,
      when: 'Now',
      urgent: true,
      action: { label: 'Start', kind: 'breathe' },
    });
  }

  // Water, against how far through the day it is (from 7 in the morning to 10 at night).
  const ml = waterOn(now);
  const due = WATER_GOAL * Math.min(1, Math.max(0, (hour - 7) / 15));
  if (ml < due - 250 && ml < WATER_GOAL) {
    items.push({
      id: 'water',
      icon: 'droplet',
      title: 'Drink some water',
      detail: `${((WATER_GOAL - ml) / 1000).toFixed(1).replace(/\.0$/, '')} L to go to reach ${WATER_GOAL / 1000} L today.`,
      urgent: ml < due - 750,
      action: { label: 'Add a glass', kind: 'water' },
    });
  }

  // Steps still to walk, in the hours it is sensible to.
  const steps = d.byId.get('steps')?.today ?? null;
  const goal = stepGoal();
  if (steps !== null && steps < goal && hour >= 8 && hour < 21) {
    const left = goal - steps;
    items.push({
      id: 'walk',
      icon: 'steps',
      title: left <= 1500 ? 'A short walk finishes your steps' : `Walk ${round100(left).toLocaleString()} more steps`,
      detail: `${Math.round(steps).toLocaleString()} of ${goal.toLocaleString()} so far.`,
      urgent: false,
      action: { label: 'See activity', kind: 'activity' },
    });
  }

  // Bed: the time that fits a full night, counted back from the usual wake-up.
  const need = sleepNeed(d);
  if (need && need.bedtime !== null) {
    items.push({
      id: 'sleep',
      icon: 'moon',
      title: `Be in bed by ${clock(need.bedtime)}`,
      detail: `${fmtMinutes(need.needed)} of sleep${need.catchUp ? `, with ${need.catchUp} minutes to catch up on` : ''}.`,
      when: hour >= 20 ? 'Soon' : 'Tonight',
      urgent: hour >= 21,
      action: { label: 'See sleep', kind: 'sleep' },
    });
  }

  // Something to eat for what food is short of.
  const food = drivers.find((x) => x.id === 'food' && x.tone === 'watch' && x.tip);
  if (food) {
    items.push({
      id: 'food',
      icon: 'meat',
      title: `Eat for your ${REGION[food.region].label.toLowerCase()}`,
      detail: `${food.value[0].toUpperCase()}${food.value.slice(1)} this week. ${food.tip}.`,
      urgent: false,
      action: { label: 'Log food', kind: 'food' },
    });
  }

  // A workout, when there has not been one this week.
  if (d.workouts && !d.workouts.some((w) => t - new Date(w.startDate).getTime() < 7 * 86_400_000)) {
    items.push({ id: 'workout', icon: 'dumbbell', title: 'Plan a workout this week', detail: 'None in the last 7 days.', urgent: false, action: { label: 'See activity', kind: 'activity' } });
  }

  // What is worth doing now comes first; each group keeps the order above.
  return [...items.filter((i) => i.urgent), ...items.filter((i) => !i.urgent)].slice(0, MAX_ITEMS);
}
