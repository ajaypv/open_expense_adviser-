/**
 * The AI's suggestion for the daily goals: steps, how far that is, active minutes and calories to eat, from the person's age, weight, weight
 * goal and what the coach remembers about them (all of it through the same switches as the rest of the AI), and from how much they actually
 * walk now. It is a suggestion: nothing changes until the person taps "Use these goals". The last one is kept on the phone.
 */
import { dayKey } from '../core/util';
import { askParsed, GeminiError } from './gemini';
import { calorieGoal, setCalorieGoal } from './goals';
import type { AppData } from './health';
import { memoryLines } from './coachMemory';
import { aboutMe } from './summary';
import { DEFAULT_STRIDE } from './walkDistance';
import { currentWalking, setStepGoal, statsFor, stepGoal } from './walking';

export type Focus = 'lose' | 'maintain' | 'gain' | 'fitness';

export interface GoalPlan {
  at: number;
  steps: number;
  /** Calories to eat in a day, or null when there is not enough about the person to say. */
  kcal: number | null;
  /** Active minutes a day (brisk walking or other movement). */
  activeMinutes: number;
  focus: Focus;
  headline: string;
  why: string[];
}

export const STEPS_MIN = 3000;
export const STEPS_MAX = 20_000;
const KEY = 'h2ai.goalplan';

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export function parseGoalPlan(text: string, now = Date.now()): GoalPlan {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  let o: any;
  try { o = JSON.parse(text.slice(a, b + 1)); } catch { throw new GeminiError('Could not read the goals. Try again.', 0); }
  const steps = Number(o.steps);
  if (!Number.isFinite(steps) || steps <= 0) throw new GeminiError('Could not read the goals. Try again.', 0);
  const kcal = Number(o.kcal);
  const mins = Number(o.activeMinutes);
  const focus: Focus = ['lose', 'maintain', 'gain', 'fitness'].includes(o.focus) ? o.focus : 'fitness';
  const plan: GoalPlan = {
    at: now,
    steps: Math.min(STEPS_MAX, Math.max(STEPS_MIN, Math.round(steps / 500) * 500)),
    kcal: Number.isFinite(kcal) && kcal >= 1200 && kcal <= 4000 ? Math.round(kcal / 50) * 50 : null,
    activeMinutes: Number.isFinite(mins) ? Math.min(120, Math.max(10, Math.round(mins / 5) * 5)) : 30,
    focus,
    headline: str(o.headline, 120),
    why: (Array.isArray(o.why) ? o.why : []).map((x: unknown) => str(x, 140)).filter(Boolean).slice(0, 3),
  };
  if (!plan.headline) throw new GeminiError('Could not read the goals. Try again.', 0);
  return plan;
}

const RULES = `You set daily activity goals for a person using a personal health tracker. Use only the data given. Be realistic, kind and specific.
Rules:
- "steps": a daily step goal, a whole number. Start from what the person really walks now (the 30-day average): ask for about 10 to 25 percent more, so it is reachable, unless they already walk a lot. Never below ${STEPS_MIN} or above ${STEPS_MAX}. Fit it to their age, weight and what they want: losing weight asks for more movement, keeping fit or gaining muscle less, an older person or a first goal a gentler step.
- "kcal": calories to EAT in a day, only when my weight is given (and age if known); otherwise null. For losing weight eat below the usual maintenance by a pace that is safe (at most about 1 percent of body weight a week, never under 1200). For maintaining or gaining, around or above maintenance. Account for the extra calories the step goal burns.
- "activeMinutes": minutes a day of brisk walking or other movement, 10 to 120.
- "focus" is one of "lose", "maintain", "gain", "fitness", from my weight goal and what the coach remembers; "fitness" when nothing says.
- "headline" is one sentence under 100 characters saying the plan in plain words. "why" is 2 or 3 short reasons under 120 characters each, naming my own numbers (age, weight, goal, what I walk now).
- You are not a doctor. No diagnosis, no medicine advice. If something in my notes needs a doctor (an injury, a heart condition), say to check with one before raising activity, calmly, and keep the goals gentle.
- Do not guess what is not given: my sex, medical history, diet. If my age or weight is missing, say so in one reason and keep the goals modest.
Reply with ONLY JSON, no markdown: {"steps":number,"kcal":number|null,"activeMinutes":number,"focus":string,"headline":string,"why":string[]}`;

/** What the person walks now and the goals in use, as the model reads them. */
function activityLines(d: AppData): string[] {
  const w = currentWalking();
  const out = ['', '## What I do now and the goals I use'];
  if (w) {
    const s = statsFor(w.days, stepGoal());
    out.push(`- Steps: ${s.counted ? `average ${Math.round(s.avg).toLocaleString()} a day over ${s.counted} days, best day ${s.best ? Math.round(s.best.steps).toLocaleString() : 'none'}, on my goal ${s.onGoal} of ${s.counted} days` : 'no step data yet'}.`);
  }
  out.push(`- My step goal now: ${stepGoal().toLocaleString()}. My calorie goal now: ${calorieGoal().toLocaleString()} kcal.`);
  out.push(`- A step is about ${DEFAULT_STRIDE} m. Today is ${new Date().toDateString()}.`);
  const workouts = d.workouts.length;
  if (workouts) out.push(`- Workouts logged in the range: ${workouts}.`);
  return out;
}

export async function makeGoalPlan(key: string, d: AppData): Promise<GoalPlan> {
  const context = [...aboutMe(d), ...memoryLines(), ...activityLines(d)].join('\n');
  const { value } = await askParsed(key, [{ text: `${RULES}\n\n${context}` }], true, (t) => parseGoalPlan(t));
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* not kept */ }
  return value;
}

/** The last suggestion, or null. */
export function cachedGoalPlan(): GoalPlan | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GoalPlan | null;
    return o && Number.isFinite(o.steps) && o.headline ? o : null;
  } catch {
    return null;
  }
}

/** Puts the suggestion to work: the step goal, and the calorie goal when it has one. */
export function applyGoalPlan(p: GoalPlan): void {
  setStepGoal(p.steps);
  if (p.kcal !== null) setCalorieGoal(p.kcal);
}

export const planInUse = (p: GoalPlan) => p.steps === stepGoal() && (p.kcal === null || p.kcal === calorieGoal());
export const planIsToday = (p: GoalPlan) => dayKey(new Date(p.at)) === dayKey(new Date());
