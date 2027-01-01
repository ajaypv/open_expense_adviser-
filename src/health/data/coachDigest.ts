/**
 * What the coach is told about the person's last weeks, worked out here in code, not by the model: averages, how far from the goal, how
 * many days, the trend of the weight, the plan for today. Google's health coach research found that numbers are best computed by code and
 * only explained by the model, so the prompt lets the model use these figures and no others. Every part follows the same privacy
 * switches as the rest of what the AI sees, and says when there is too little data to judge.
 *
 * The same figures give `coachSignals`: the few things that stand out, shown on the Coach page without asking the AI anything.
 */
import { DAY, dayKey, startOfDay } from '../core/util';
import { HABITS, answersOn } from './checkin';
import { ctxOn } from './aiContext';
import { dayPlan } from './dayPlan';
import type { PlanKind } from './dayPlan';
import * as Food from './food';
import { calorieGoal, macroTargets } from './goals';
import type { AppData } from './health';
import { SLEEP_TARGET } from './insights';
import { fmtMinutes } from './metrics';
import { dosesOn, intakeFor } from './records';
import { clock } from './sleepNeed';
import { currentWalking, statsFor, stepGoal } from './walking';
import { WATER_GOAL, waterOn } from './water';
import { SCAN_FIELDS, change, fmt, latestScan, scanBefore } from './bodyScan';
import type { BodyScan } from './bodyScan';
import { weightEntries, weightGoal } from './weight';
import { KCAL_PER_KG, KCAL_PER_10K_STEPS, MAINTENANCE_PER_KG, spanOf, weightPlan, wayText } from './weightPlan';
import type { WeightPlan } from './weightPlan';

const r0 = (n: number) => Math.round(n).toLocaleString('en-US');
const r1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US');
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const WEEK = 7 * DAY;

/** Fewer logged days than this and food figures are not judged. */
export const MIN_FOOD_DAYS = 3;

export interface Facts {
  steps?: { avg: number; goal: number; met: number; counted: number; streak: number; today: number | null };
  sleep?: { avg: number; nights: number; short: number; bed: string | null };
  workouts?: number;
  food?: {
    days: number;
    kcal: number;
    goalKcal: number;
    protein: number;
    proteinTarget: number;
    lateDays: number;
    breakfastDays: number;
    often: string[];
    todayKcal: number;
    todayProtein: number;
  };
  water?: { avg: number; days: number; goal: number };
  /** How long the weight goal takes by the rule of thumb (see weightPlan.ts); only when the goal is below the weight. */
  loss?: WeightPlan;
  weight?: { latest: number; first: number; span: number; perWeek: number | null; goal: number | null; toGo: number | null; weeksLeft: number | null; n: number };
  /** The latest body composition scan from the person's smart scale, and the one before it. */
  scan?: { now: BodyScan; before: BodyScan | null };
  meds?: { taken: number; due: number };
  habits?: { answered: number; caffeine: number; alcohol: number; lateMeal: number };
  plan?: { done: number; total: number; missed: string[]; next: { title: string; at: number }[] };
}

/** Which switch each kind of plan line belongs to; lines about places and the person's schedule (gym, office, commute) are left out. */
const PLAN_NEEDS: Partial<Record<PlanKind, 'food' | 'activity' | 'records' | 'sleep' | 'heart'>> = {
  meal: 'food',
  water: 'food',
  walk: 'activity',
  dose: 'records',
  checkin: 'records',
  bed: 'sleep',
  breathe: 'heart',
};

export function coachFacts(d: AppData, now = Date.now()): Facts {
  const f: Facts = {};
  const today = startOfDay(new Date(now));
  const day = (back: number) => new Date(today.getTime() - back * DAY);

  const w = ctxOn('activity') ? currentWalking() : null;
  if (w && w.days.length > 1) {
    const goal = stepGoal();
    const done = w.days.slice(0, -1); // the last entry is today, still in progress
    const st = statsFor(done.slice(-7), goal);
    if (st.counted > 0) f.steps = { avg: st.avg, goal, met: st.onGoal, counted: st.counted, streak: statsFor(done, goal).streak, today: w.days.at(-1)?.steps ?? null };
  }
  if (ctxOn('activity')) {
    const n = (d.workouts ?? []).filter((x) => now - new Date(x.startDate).getTime() < WEEK).length;
    if (n > 0) f.workouts = n;
  }

  if (ctxOn('sleep')) {
    const nights = (d.sleep ?? []).filter((s) => now - new Date(s.end).getTime() < 8 * DAY).slice(0, 7);
    if (nights.length) {
      const bedMins = nights.map((s) => {
        const t = new Date(s.start);
        return (t.getHours() * 60 + t.getMinutes() - 18 * 60 + 1440) % 1440; // minutes since 6 pm, so that midnight does not split the average
      });
      const bed = nights.length >= 3 ? clock((mean(bedMins) + 18 * 60) % 1440) : null;
      f.sleep = { avg: mean(nights.map((s) => s.asleepMinutes)), nights: nights.length, short: nights.filter((s) => s.asleepMinutes < 360).length, bed };
    }
  }

  if (ctxOn('food')) {
    const goalKcal = calorieGoal();
    const entries = Food.inRange(today.getTime() - 14 * DAY, now);
    const mine = entries.filter((e) => e.at >= today.getTime() - 7 * DAY);
    const byDay = new Map<string, typeof mine>();
    for (const e of mine) byDay.set(dayKey(new Date(e.at)), [...(byDay.get(dayKey(new Date(e.at))) ?? []), e]);
    const todayKey = dayKey(today);
    const past = [...byDay.entries()].filter(([k]) => k !== todayKey);
    const totals = past.map(([, list]) => Food.totalsOf(list));
    const t = Food.totalsOf(byDay.get(todayKey) ?? []);
    const names = new Map<string, number>();
    for (const e of entries) {
      const n = e.name.trim().toLowerCase();
      if (n) names.set(n, (names.get(n) ?? 0) + 1);
    }
    if (past.length || t.kcal > 0) {
      f.food = {
        days: past.length,
        kcal: mean(totals.map((x) => x.kcal)),
        goalKcal,
        protein: mean(totals.map((x) => x.protein)),
        proteinTarget: macroTargets(goalKcal).protein,
        lateDays: past.filter(([, list]) => list.some((e) => new Date(e.at).getHours() >= 21)).length,
        breakfastDays: past.filter(([, list]) => list.some((e) => new Date(e.at).getHours() < 10)).length,
        often: [...names.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n),
        todayKcal: t.kcal,
        todayProtein: t.protein,
      };
    }
    const glasses = Array.from({ length: 7 }, (_, i) => waterOn(day(i + 1))).filter((v) => v > 0);
    if (glasses.length) f.water = { avg: mean(glasses), days: glasses.length, goal: WATER_GOAL };
  }

  if (ctxOn('body')) {
    const since = dayKey(day(42));
    const list = weightEntries().filter((e) => e.day >= since).sort((a, b) => a.day.localeCompare(b.day));
    if (list.length) {
      const first = list[0];
      const last = list[list.length - 1];
      const span = (new Date(`${last.day}T12:00`).getTime() - new Date(`${first.day}T12:00`).getTime()) / WEEK;
      const perWeek = list.length >= 2 && span >= 1 ? (last.kg - first.kg) / span : null;
      const goal = weightGoal();
      const toGo = goal === null ? null : last.kg - goal;
      const toward = perWeek !== null && toGo !== null && perWeek !== 0 && Math.sign(perWeek) === -Math.sign(toGo);
      const loss = goal === null ? null : weightPlan(last.kg, goal);
      if (loss) f.loss = loss;
      f.weight = { latest: last.kg, first: first.kg, span, perWeek, goal, toGo, weeksLeft: toward ? Math.abs((toGo as number) / (perWeek as number)) : null, n: list.length };
    }
    const scan = latestScan();
    if (scan) f.scan = { now: scan, before: scanBefore(scan) };
  }

  if (ctxOn('records')) {
    let due = 0;
    let taken = 0;
    for (let i = 0; i < 7; i++) {
      for (const x of dosesOn(day(i))) {
        if (x.at >= now) continue;
        due++;
        if (intakeFor(x.med.id, x.at)?.status === 'taken') taken++;
      }
    }
    if (due > 0) f.meds = { taken, due };
    let answered = 0;
    const c = { caffeine: 0, alcohol: 0, lateMeal: 0 };
    for (let i = 0; i < 7; i++) {
      const a = answersOn(day(i));
      if (HABITS.some((h) => a[h.key] !== undefined)) answered++;
      for (const h of HABITS) if (a[h.key] === true) c[h.key]++;
    }
    if (answered > 0) f.habits = { answered, ...c };
  }

  try {
    const items = dayPlan(d, now).filter((i) => {
      const need = PLAN_NEEDS[i.kind];
      return need !== undefined && ctxOn(need);
    });
    if (items.length) {
      f.plan = {
        done: items.filter((i) => i.state === 'done').length,
        total: items.length,
        missed: items.filter((i) => i.state === 'missed').map((i) => i.title),
        next: items.filter((i) => i.state === 'now' || i.state === 'later').sort((a, b) => a.at - b.at).slice(0, 3).map((i) => ({ title: i.title, at: i.at })),
      };
    }
  } catch {
    /* a plan could not be made from this data */
  }
  return f;
}

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** The figures as lines of text for the model. */
export function coachDigest(d: AppData, now = Date.now()): string[] {
  const f = coachFacts(d, now);
  const L: string[] = [];
  if (f.steps) {
    const s = f.steps;
    L.push(`- Steps: average ${r0(s.avg)} a day over the last ${plural(s.counted, 'full day')} with data (goal ${r0(s.goal)}); reached the goal on ${s.met} of them; ${s.streak > 0 ? `${plural(s.streak, 'day')} in a row on goal` : 'no streak on goal right now'}.${s.today !== null ? ` Today so far: ${r0(s.today)}.` : ''}`);
  }
  if (f.workouts) L.push(`- Workouts recorded in the last 7 days: ${f.workouts}.`);
  if (f.sleep) {
    const s = f.sleep;
    L.push(`- Sleep: average ${fmtMinutes(s.avg)} over the last ${plural(s.nights, 'night')} (target ${fmtMinutes(SLEEP_TARGET)}); ${s.short} of them under 6 h.${s.bed ? ` Usual bedtime about ${s.bed}.` : ''}`);
  }
  if (f.food) {
    const x = f.food;
    if (x.days < MIN_FOOD_DAYS) L.push(`- Food: only ${plural(x.days, 'earlier day')} logged in the last week, too few to judge a pattern. Do not judge the diet; encourage logging.`);
    else {
      L.push(`- Food over ${plural(x.days, 'logged day')} of the last 7: average ${r0(x.kcal)} kcal (goal ${r0(x.goalKcal)}) and ${r0(x.protein)} g protein (target about ${r0(x.proteinTarget)} g).`);
      L.push(`- Eating pattern: breakfast logged on ${x.breakfastDays} of ${x.days} days; a meal after 9 pm on ${x.lateDays} of them.${x.often.length ? ` Foods that come up often: ${x.often.join(', ')}.` : ''}`);
    }
    L.push(`- Food today so far: ${r0(x.todayKcal)} kcal and ${r0(x.todayProtein)} g protein.`);
  }
  if (f.water) L.push(`- Water logged in the app: average ${r0(f.water.avg)} ml on the ${plural(f.water.days, 'day')} it was logged (goal ${r0(f.water.goal)} ml). Days with no entry may just mean it was not logged.`);
  if (f.weight) {
    const w = f.weight;
    let line = `- Weight: latest ${r1(w.latest)} kg`;
    if (w.perWeek !== null) line += `; ${w.perWeek === 0 ? 'unchanged' : `${w.perWeek < 0 ? 'down' : 'up'} ${r1(Math.abs(w.perWeek))} kg a week`} over ${r1(w.span)} weeks (${w.n} readings, ${r1(w.first)} kg at the start)`;
    else line += ` (${plural(w.n, 'reading')}; too few or too close together for a trend)`;
    if (w.goal !== null && w.toGo !== null) line += `. Goal ${r1(w.goal)} kg, ${r1(Math.abs(w.toGo))} kg ${w.toGo > 0 ? 'to lose' : w.toGo < 0 ? 'to gain' : 'reached'}${w.weeksLeft !== null ? `; at this pace about ${plural(Math.max(1, Math.round(w.weeksLeft)), 'week')}` : ''}`;
    L.push(`${line}.`);
  }
  if (f.scan) {
    const { now, before } = f.scan;
    const shown = SCAN_FIELDS.filter((x) => now.values[x.key] !== undefined);
    const part = (x: (typeof SCAN_FIELDS)[number]) => `${x.label.toLowerCase()} ${fmt(x.key, now.values[x.key] as number)}${x.unit ? ` ${x.unit}` : ''}${now.labels?.[x.key] ? ` (${now.labels[x.key]!.toLowerCase()})` : ''}`;
    let line = `- Body scan from the person's smart scale on ${now.day} (its own numbers, estimates from body impedance, not a medical measurement): ${shown.map(part).join(', ')}.`;
    if (now.about?.age !== undefined) line += ` The person is ${now.about.age}.`;
    if (before) {
      const moved = shown.flatMap((x) => {
        const d = change(now, before, x.key);
        return d === null || d === 0 ? [] : [`${x.label.toLowerCase()} ${d > 0 ? '+' : '−'}${fmt(x.key, Math.abs(d))}`];
      });
      if (moved.length) line += ` Since the scan on ${before.day}: ${moved.join(', ')}.`;
    }
    L.push(line);
  }
  if (f.loss) {
    const p = f.loss;
    const ways = p.ways.map((w) => `${wayText(w)}: about ${spanOf(w.days)} (${w.kgPerWeek} kg a week)`);
    L.push(`- Weight plan (a rough rule of thumb, an estimate and not a promise): ${r1(p.kg)} kg to ${r1(p.goal)} kg is ${r1(p.toLose)} kg, about ${r0(p.totalKcal)} kcal (1 kg of fat is about ${r0(KCAL_PER_KG)} kcal). Calories that keep the weight steady are about ${r0(p.maintenance)} a day (weight x ${MAINTENANCE_PER_KG}); 10,000 steps burn about ${KCAL_PER_10K_STEPS} kcal. The ways: ${ways.join(' | ')}. Never suggest a gap bigger than about ${r0(p.cap)} kcal a day (1% of body weight a week) or eating under 1,200 kcal.`);
  }
  if (f.meds) L.push(`- Medicine doses marked taken: ${f.meds.taken} of ${f.meds.due} that were due in the last 7 days. Unmarked may just mean not logged. Never advise on medicines.`);
  if (f.habits) L.push(`- Daily check-in, ${plural(f.habits.answered, 'day')} answered of the last 7: caffeine late ${f.habits.caffeine}, alcohol ${f.habits.alcohol}, late meal ${f.habits.lateMeal}.`);
  if (f.plan) {
    const p = f.plan;
    L.push(`- Plan for today (from the Next page): ${p.done} of ${p.total} done.${p.missed.length ? ` Missed: ${p.missed.slice(0, 4).join(', ')}.` : ''}${p.next.length ? ` Coming up: ${p.next.map((n) => `${n.title} at ${time(n.at)}`).join('; ')}.` : ' Nothing left for today.'}`);
  }
  const sig = coachSignals(d, now, f);
  if (sig.length) L.push(`- What stands out right now: ${sig.map((s) => s.text).join(' | ')}`);
  return L.length ? ['', '## Coach digest (worked out by the app from my logs; quote these figures, never compute your own)', ...L] : [];
}

export interface Signal {
  id: string;
  /** What stands out, in plain words with the figure. */
  text: string;
  /** The question to ask the coach about it. */
  ask: string;
}

/** The few things that stand out, most useful first. Each is a plain rule over `coachFacts`, so the Coach page can show it without an AI. */
export function coachSignals(d: AppData, now = Date.now(), facts?: Facts): Signal[] {
  const f = facts ?? coachFacts(d, now);
  const out: Signal[] = [];
  if (f.plan?.missed.length) out.push({ id: 'plan', text: `${f.plan.done} of ${f.plan.total} tasks done today`, ask: 'What should I do next today?' });
  if (f.food && f.food.days >= MIN_FOOD_DAYS && f.food.protein < f.food.proteinTarget * 0.8) {
    out.push({ id: 'protein', text: `Protein is averaging ${r0(f.food.protein)} g, under your ${r0(f.food.proteinTarget)} g target`, ask: 'How can I get more protein in?' });
  }
  if (f.sleep && f.sleep.nights >= 3 && f.sleep.avg < 390) out.push({ id: 'sleep', text: `Sleep is averaging ${fmtMinutes(f.sleep.avg)}, under 6 h 30 m`, ask: 'How can I sleep better this week?' });
  if (f.steps && f.steps.counted >= 3 && f.steps.avg < f.steps.goal * 0.6) out.push({ id: 'steps', text: `Steps are averaging ${r0(f.steps.avg)}, well under your ${r0(f.steps.goal)} goal`, ask: 'How can I walk more without it feeling like a chore?' });
  const w = f.weight;
  if (w?.goal != null && w.perWeek !== null) {
    const fast = Math.abs(w.perWeek) > Math.max(1, w.latest * 0.01);
    const rate = `${w.perWeek < 0 ? '−' : '+'}${r1(Math.abs(w.perWeek))} kg/wk`;
    const wksText =
      w.weeksLeft !== null
        ? w.weeksLeft < 10
          ? `~${r1(w.weeksLeft)} weeks`
          : `~${Math.round(w.weeksLeft)} weeks`
        : null;
    out.push(
      fast
        ? { id: 'weight', text: `Trending ${rate}, faster than the usual 0.5–1% weekly pace`, ask: 'Is my weight changing too fast?' }
        : {
            id: 'weight',
            text:
              wksText !== null
                ? `Trending ${rate} · ${wksText} to reach ${r1(w.goal)} kg at this pace`
                : `Weight is ${r1(Math.abs(w.toGo ?? 0))} kg from ${r1(w.goal)} kg and holding steady`,
            ask: 'Am I on track for my weight goal?',
          },
    );
  }
  if (f.loss) {
    const both = f.loss.ways.find((w) => w.id === 'both');
    if (both) out.push({ id: 'goalplan', text: `${r1(f.loss.kg)} kg to ${r1(f.loss.goal)} kg: about ${spanOf(both.days)} by walking and eating a little less`, ask: 'Walk me through my plan to reach my goal' });
  }
  if (f.food && f.food.days >= MIN_FOOD_DAYS && f.food.lateDays >= 3) out.push({ id: 'late', text: `You ate after 9 pm on ${f.food.lateDays} of ${f.food.days} days`, ask: 'Does eating late matter for me?' });
  if (f.water && f.water.avg < f.water.goal * 0.5) out.push({ id: 'water', text: `Water averages ${r0(f.water.avg)} ml on the days you log it`, ask: 'How do I drink more water through the day?' });
  return out;
}

/** Questions that are always worth asking the coach, whatever the data says (the Coach page adds the ones the figures point to). */
export const COACH_ASKS = ['Plan my day', 'Review my week', 'What should I eat next?'] as const;
