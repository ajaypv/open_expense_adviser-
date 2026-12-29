/**
 * Today laid out as a timeline of what to do, from the person's own usual day: breakfast, lunch and dinner at the times they usually have
 * them, three glasses of water through the day, their usual walk, each dose of a medicine, the daily check-in in the evening, and bed. Each has a
 * state worked out from what is logged: done, now (it is time, or nearly), missed (the time went by) or later. A breathing break comes in when
 * stress is up.
 *
 * The same moments, for the day ahead, are what the timed reminders are set to (`reminderMoments`), so what the page says and what the phone
 * says are one thing. Plain suggestions from the figures, not advice.
 */
import { WIND_DOWN_MIN } from './bedtime';
import { DAY, startOfDay } from '../core/util';
import { HABITS, answersOn } from './checkin';
import * as Food from './food';
import type { AppData } from './health';
import { fmtMinutes } from './metrics';
import { dosesOn, intakeFor } from './records';
import { MEALS, MEAL_IDS, WATER_TIMES, minutesOf, routine } from './routine';
import type { MealId } from './routine';
import { clock, sleepNeed } from './sleepNeed';
import { LEVELS, levelOf } from './stress';
import type { IconName } from '../ui/icons';
import { slotDone, slotsOn } from './slots';
import { stepGoal } from './walking';
import { WATER_GOAL, waterOn } from './water';

export type PlanKind = 'meal' | 'water' | 'walk' | 'dose' | 'checkin' | 'bed' | 'breathe' | 'gym' | 'office' | 'commute';
export type PlanState = 'done' | 'now' | 'missed' | 'later';

export interface PlanItem {
  id: string;
  kind: PlanKind;
  /** When, in ms. */
  at: number;
  state: PlanState;
  icon: IconName;
  title: string;
  detail: string;
  /** For a meal: which. */
  meal?: MealId;
  /** For a dose: which, and its scheduled time (to answer it). */
  dose?: { medId: string; at: number };
  /** For gym time and office hours: which one the person set. */
  slot?: string;
}

/** An item is "now" from this long before its time, and until this long after it; after that, if it was not done, it was missed. */
const LEAD = 20 * 60_000;
const WINDOW = 120 * 60_000;
const r0 = (n: number) => Math.round(n).toLocaleString();
const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const stateOf = (at: number, now: number, done: boolean): PlanState => (done ? 'done' : now < at - LEAD ? 'later' : now <= at + WINDOW ? 'now' : 'missed');

/** When bed is today, in ms: after midnight counts as the night that is coming. Null when there is not enough sleep history to say. */
function bedAt(d: AppData, start: number): number | null {
  const need = sleepNeed(d);
  if (!need || need.bedtime === null) return null;
  return start + need.bedtime * 60_000 + (need.bedtime < 12 * 60 ? DAY : 0);
}

/**
 * Today's plan, in time order. `tip` is a line about what to eat for what food is short of (from the body), added to the next meal that has
 * not been had.
 */
export function dayPlan(d: AppData, now = Date.now(), tip?: string): PlanItem[] {
  const start = startOfDay(new Date(now)).getTime();
  const at = (min: number) => start + min * 60_000;
  const usual = routine(d.workouts, now);
  const items: PlanItem[] = [];

  // Meals: done once anything is logged in the meal's window.
  const eaten = Food.inRange(start, now);
  let tipPlaced = !tip;
  for (const id of MEAL_IDS) {
    const m = MEALS[id];
    const had = eaten.filter((e) => minutesOf(e.at) >= m.from && minutesOf(e.at) < m.to).sort((a, b) => a.at - b.at);
    const when = at(usual.meals[id].at);
    const state = stateOf(when, now, had.length > 0);
    let detail: string;
    if (had.length) detail = `Logged at ${clockOf(had[0].at)}, ${r0(had.reduce((a, e) => a + e.kcal, 0))} kcal.`;
    else {
      detail = `${usual.meals[id].learned ? `You usually eat around ${clockOf(when)}.` : `Around ${clockOf(when)} is a good time.`}${state === 'now' || state === 'missed' ? ' Nothing logged yet.' : ''}`;
      if (!tipPlaced && state !== 'missed') {
        detail += ` ${tip}.`;
        tipPlaced = true;
      }
    }
    items.push({ id: `meal-${id}`, kind: 'meal', at: when, state, icon: 'food', title: m.label, detail, meal: id });
  }

  // Water: three glasses; each is done once the day's total passes its share.
  const ml = waterOn(new Date(now));
  WATER_TIMES.forEach((min, i) => {
    const share = (WATER_GOAL * (i + 1)) / WATER_TIMES.length;
    const done = ml >= share - 1;
    items.push({
      id: `water-${i}`,
      kind: 'water',
      at: at(min),
      state: stateOf(at(min), now, done),
      icon: 'droplet',
      title: 'A glass of water',
      detail: done ? `${r0(ml)} ml so far, on pace.` : `${r0(ml)} of ${r0(WATER_GOAL)} ml so far.`,
    });
  });

  // A walk, at the usual time, done when the step goal is reached or there was a workout today.
  const steps = d.byId.get('steps')?.today ?? null;
  const goal = stepGoal();
  const worked = d.workouts.some((w) => new Date(w.startDate).getTime() >= start);
  const walked = (steps !== null && steps >= goal) || worked;
  const walkAt = at(usual.walk.at);
  const hour = usual.walk.at / 60;
  items.push({
    id: 'walk',
    kind: 'walk',
    at: walkAt,
    state: stateOf(walkAt, now, walked),
    icon: 'steps',
    title: hour < 12 ? 'Morning walk' : hour < 17 ? 'Afternoon walk' : 'Evening walk',
    detail: walked
      ? steps !== null && steps >= goal
        ? 'Step goal reached.'
        : 'Workout done.'
      : steps !== null
        ? `${r0(goal - steps)} steps to go${usual.walk.learned ? ', and it is your usual time' : ''}.`
        : 'A walk helps with your steps.',
  });

  // Each dose of each medicine today.
  for (const dose of dosesOn(new Date(now))) {
    const answer = intakeFor(dose.med.id, dose.at);
    items.push({
      id: `dose-${dose.med.id}-${dose.at}`,
      kind: 'dose',
      at: dose.at,
      state: stateOf(dose.at, now, !!answer),
      icon: 'shield',
      title: `${dose.med.name}${dose.med.dose ? `, ${dose.med.dose}` : ''}`,
      detail: answer ? (answer.status === 'taken' ? 'Taken.' : 'Skipped.') : `Due at ${clockOf(dose.at)}.`,
      dose: { medId: dose.med.id, at: dose.at },
    });
  }

  // The person's own gym times and office hours for today. Gym time is ticked off; office hours run from their start to their end.
  for (const slot of slotsOn(new Date(now))) {
    const when = at(slot.start);
    if (slot.kind === 'gym') {
      const isDone = slotDone(slot.id, new Date(now));
      items.push({ id: `slot-${slot.id}`, kind: 'gym', at: when, state: stateOf(when, now, isDone), icon: 'dumbbell', title: slot.title, detail: isDone ? 'Done.' : `At ${clockOf(when)}.`, slot: slot.id });
    } else {
      const until = at(slot.end ?? slot.start + 8 * 60);
      const state: PlanState = now > until ? 'done' : now >= when - LEAD ? 'now' : 'later';
      const detail = now > until ? 'Finished for today.' : now >= when ? `At work until ${clockOf(until)}.` : `${clockOf(when)} to ${clockOf(until)}.`;
      items.push({ id: `slot-${slot.id}`, kind: 'office', at: when, state, icon: 'briefcase', title: slot.title, detail, slot: slot.id });
      // The walk there, when the person walks to work: it starts that many minutes before the day does, and is over when the day starts.
      if (slot.commute && slot.commute > 0) {
        const leave = when - slot.commute * 60_000;
        const cState: PlanState = now >= when ? 'done' : now >= leave - LEAD ? 'now' : 'later';
        items.push({ id: `commute-${slot.id}`, kind: 'commute', at: leave, state: cState, icon: 'steps', title: `Walk to ${slot.title.toLowerCase()}`, detail: now >= when ? 'You are there.' : `${slot.commute} min on foot. Leave by ${clockOf(leave)}.`, slot: slot.id });
      }
    }
  }

  // The daily check-in, in the evening (an hour and a half before bed when that is earlier than nine), and bed.
  const bed = bedAt(d, start);
  const checkAt = bed !== null ? Math.min(at(21 * 60), bed - 90 * 60_000) : at(21 * 60);
  const answered = HABITS.filter((h) => answersOn(new Date(now))[h.key] !== undefined).length;
  items.push({
    id: 'checkin',
    kind: 'checkin',
    at: checkAt,
    // It can be answered any time from its hour on, so it is never "missed".
    state: answered === HABITS.length ? 'done' : now >= checkAt - LEAD ? 'now' : 'later',
    icon: 'check',
    title: 'Daily check-in',
    detail: answered === HABITS.length ? 'All three answered.' : `${answered} of ${HABITS.length} answered. Ten seconds, and it shows what affects your sleep.`,
  });
  const need = sleepNeed(d);
  if (bed !== null && need) {
    const state: PlanState = now < bed - 45 * 60_000 ? 'later' : now <= bed + 60 * 60_000 ? 'now' : 'missed';
    if (state !== 'missed') {
      items.push({
        id: 'bed',
        kind: 'bed',
        at: bed,
        state,
        icon: 'moon',
        title: `Wind down, bed by ${clock(need.bedtime!)}`,
        detail: `${fmtMinutes(need.needed)} of sleep${need.catchUp ? `, with ${need.catchUp} minutes to catch up on` : ''}.`,
      });
    }
  }

  // A breathing break, when stress is raised.
  const stress = d.stress?.today;
  if (stress != null && levelOf(stress) >= 2) {
    items.push({ id: 'breathe', kind: 'breathe', at: now, state: 'now', icon: 'wind', title: 'Take a breathing break', detail: `Stress looks ${LEVELS[levelOf(stress)].toLowerCase()} today. Two minutes will do.` });
  }

  return items.sort((a, b) => a.at - b.at);
}

/** How many of the day's things are done, out of how many (the bed time and the breathing break are not counted: they cannot be ticked). */
export function planProgress(items: PlanItem[]): { done: number; total: number } {
  const counted = items.filter((i) => i.kind !== 'bed' && i.kind !== 'breathe' && i.kind !== 'office' && i.kind !== 'commute');
  return { done: counted.filter((i) => i.state === 'done').length, total: counted.length };
}

/** A nudge to send: when, and what it says. `kind` is what it is about (the notification carries it). */
export interface Moment {
  id: string;
  kind: 'meal' | 'water' | 'walk' | 'checkin' | 'bed';
  at: number;
  title: string;
  body: string;
}

const BODY: Record<Moment['kind'], string> = {
  meal: 'A photo is enough to log it. It takes a few seconds.',
  water: 'Add it in the app with one tap.',
  walk: 'A walk now helps you reach your steps.',
  checkin: 'Three quick yes or no questions.',
  bed: 'Winding down now gives you a full night.',
};

/**
 * The nudges worth sending in the next two days, from the usual day: today's that are still to come and not already done, and tomorrow's. Doses
 * are not here: they have their own reminders.
 */
export function reminderMoments(d: AppData | null, now = Date.now()): Moment[] {
  const out: Moment[] = [];
  const todayStart = startOfDay(new Date(now)).getTime();

  // Today: the plan's own items that are still to come.
  if (d) {
    for (const i of dayPlan(d, now)) {
      if (i.state !== 'later' || i.at <= now + 60_000) continue;
      if (i.kind === 'dose' || i.kind === 'breathe' || i.kind === 'gym' || i.kind === 'office' || i.kind === 'commute') continue;
      out.push({ id: i.id, kind: i.kind, at: i.at, title: momentTitle(i.kind, i.title, i.meal), body: BODY[i.kind] });
    }
  }

  // Tomorrow: the usual day, with nothing done yet.
  const usual = routine(d?.workouts ?? [], now);
  const at = (min: number) => todayStart + DAY + min * 60_000;
  for (const id of MEAL_IDS) out.push({ id: `next-meal-${id}`, kind: 'meal', at: at(usual.meals[id].at), title: momentTitle('meal', MEALS[id].label, id), body: BODY.meal });
  WATER_TIMES.forEach((min, i) => out.push({ id: `next-water-${i}`, kind: 'water', at: at(min), title: 'Time for a glass of water', body: BODY.water }));
  out.push({ id: 'next-walk', kind: 'walk', at: at(usual.walk.at), title: 'Your usual walking time', body: BODY.walk });
  const need = d ? sleepNeed(d) : null;
  const bed = need && need.bedtime !== null ? at(need.bedtime) + (need.bedtime < 12 * 60 ? DAY : 0) : null;
  out.push({ id: 'next-checkin', kind: 'checkin', at: bed !== null ? Math.min(at(21 * 60), bed - 90 * 60_000) : at(21 * 60), title: 'Daily check-in', body: BODY.checkin });
  if (bed !== null && need) out.push({ id: 'next-bed', kind: 'bed', at: bed - WIND_DOWN_MIN * 60_000, title: `Wind down, bed by ${clock(need.bedtime!)}`, body: BODY.bed });
  return out.sort((a, b) => a.at - b.at);
}

function momentTitle(kind: Moment['kind'], title: string, meal?: MealId): string {
  if (kind === 'meal') return `${meal ? MEALS[meal].label : title} time`;
  if (kind === 'water') return 'Time for a glass of water';
  if (kind === 'walk') return 'Your usual walking time';
  return title;
}
