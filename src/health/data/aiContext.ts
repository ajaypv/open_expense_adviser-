/**
 * What the AI may be shown. Existing categories remain on by default; Journal totals are a separate opt-in. The Copy for AI
 * button follows its own export choices rather than these AI-context switches.
 */
import type { ExportData, MetricResult } from './types';
import type { IconName } from '../ui/icons';

export type CtxKey = 'heart' | 'sleep' | 'activity' | 'food' | 'body' | 'records' | 'places' | 'journal';

export const CTX: { key: CtxKey; label: string; sub: string; icon: IconName }[] = [
  { key: 'heart', label: 'Heart and stress', sub: 'Heart rate, HRV, blood oxygen, breathing, stress estimate', icon: 'pulse' },
  { key: 'sleep', label: 'Sleep', sub: 'Nights, stages and the sleep score', icon: 'moon' },
  { key: 'activity', label: 'Activity', sub: 'Steps, distance, calories burned and workouts', icon: 'steps' },
  { key: 'food', label: 'Food and water', sub: 'Meals you logged, nutrition totals, your calorie goal and water', icon: 'food' },
  { key: 'body', label: 'Body measurements', sub: 'Your age, weight and weight goal, height, body fat, temperature', icon: 'scale' },
  { key: 'records', label: 'Medicines, notes and check-ins', sub: 'Names of medicines, notes you added and your daily check-in answers', icon: 'shield' },
  { key: 'places', label: 'Places', sub: 'Where you spend your time: names of places, visits and how long (never coordinates). Only when place tracking is on', icon: 'pin' },
  { key: 'journal', label: 'Journal activity totals', sub: 'Activity count, duration, steps and distance only; never route points or maps. Off until you opt in.', icon: 'steps' },
];

const KEY = 'h2ai.ai.context';
const JOURNAL_KEY = 'h2ai.ai.journal';
const off = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { return new Set(); } };
const journalOn = () => {
  try { return localStorage.getItem(JOURNAL_KEY) === 'on'; } catch { return false; }
};

export const ctxOn = (k: CtxKey) => k === 'journal' ? journalOn() : !off().has(k);
export function setCtx(k: CtxKey, on: boolean) {
  if (k === 'journal') {
    try { localStorage.setItem(JOURNAL_KEY, on ? 'on' : 'off'); } catch { /* blocked */ }
    return;
  }
  const s = off();
  if (on) s.delete(k); else s.add(k);
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* blocked */ }
}
export const ctxHidden = () => CTX.filter((c) => !ctxOn(c.key));

const GROUP_KEY: Record<MetricResult['group'], CtxKey> = { 'Heart & stress': 'heart', Activity: 'activity', Body: 'body', Nutrition: 'food' };

/** A copy of the export without the kinds of data the user switched off. */
export function scopeExport(src: ExportData): ExportData {
  const heart = ctxOn('heart');
  const sleep = ctxOn('sleep');
  const activity = ctxOn('activity');
  const body = ctxOn('body');
  const ins = src.insights;
  return {
    ...src,
    metrics: src.metrics.filter((r) => ctxOn(GROUP_KEY[r.group])),
    sleep: sleep ? src.sleep : [],
    workouts: activity ? src.workouts : [],
    food: ctxOn('food') ? src.food : undefined,
    places: ctxOn('places') ? src.places : undefined,
    journal: ctxOn('journal') ? src.journal : undefined,
    stress: heart ? src.stress : undefined,
    spo2: heart ? src.spo2 : undefined,
    insights: ins ? {
      ...ins,
      sleepScore: sleep ? ins.sleepScore : undefined,
      recovery: sleep && heart ? ins.recovery : undefined,
      trends30Days: ins.trends30Days.flatMap((t) => {
        const row = { date: t.date, restingHeartRate: heart ? t.restingHeartRate : undefined, asleepMinutes: sleep ? t.asleepMinutes : undefined, weightKg: body ? t.weightKg : undefined };
        return row.restingHeartRate === undefined && row.asleepMinutes === undefined && row.weightKg === undefined ? [] : [row];
      }),
      workoutHeart: activity ? ins.workoutHeart : [],
    } : undefined,
  };
}
