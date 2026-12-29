/**
 * What the coach remembers about the person between chats: a goal, how they live, what they like, health background, what is coming up.
 * Short lines, kept on this phone only, and sent to the AI with the questions they ask while memory is on. The person can read, change
 * and delete every line, and turn memory off (nothing is then kept, added or sent). The coach only suggests a line; it is saved when the
 * person taps Save on the card, like everything else the chat records.
 */
import { DEMO, EMPTY } from '../core/util';

export type MemoryKind = 'goal' | 'lifestyle' | 'preference' | 'health' | 'event' | 'reminder';

export const MEMORY_KINDS: { id: MemoryKind; label: string; hint: string }[] = [
  { id: 'goal', label: 'Goal', hint: 'What you want to change' },
  { id: 'lifestyle', label: 'Lifestyle', hint: 'Work, sleep, routine, who you cook for' },
  { id: 'preference', label: 'Preference', hint: 'Foods you like or avoid, how you like to be coached' },
  { id: 'health', label: 'Health background', hint: 'Injuries, conditions, allergies' },
  { id: 'event', label: 'Coming up', hint: 'A trip, an event, a deadline' },
  { id: 'reminder', label: 'Reminder', hint: 'Something to remind you of, on a day' },
];

export interface MemoryItem {
  id: string;
  kind: MemoryKind;
  text: string;
  at: number;
  /** "YYYY-MM-DD": when it happened or is due (a fever last week, a check-up on the 3rd). A reminder with a day is notified at 9 am that day. */
  date?: string;
}

const KEY = 'h2ai.coach.memory.v1';
const OFF = 'h2ai.coach.memory.off';
export const MEMORY_MAX = 30;
export const MEMORY_TEXT = 160;

let items: MemoryItem[] = [];
let persist = true;
let ready = false;
const listeners = new Set<() => void>();
let version = 0;

const isKind = (k: unknown): k is MemoryKind => MEMORY_KINDS.some((m) => m.id === k);

function ensure() {
  if (ready) return;
  ready = true;
  if (DEMO) {
    // The demo keeps nothing on disk. With data, the coach already knows a goal and a routine.
    persist = false;
    if (!EMPTY) {
      const at = Date.now();
      items = [
        { id: 'demo-goal', kind: 'goal', text: 'Wants to get to 70 kg slowly, without feeling hungry', at },
        { id: 'demo-life', kind: 'lifestyle', text: 'Works at a desk and prefers a walk after dinner', at },
      ];
    }
    return;
  }
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    items = (Array.isArray(raw) ? raw : []).filter((x): x is MemoryItem => !!x && isKind((x as MemoryItem).kind) && typeof (x as MemoryItem).text === 'string' && typeof (x as MemoryItem).id === 'string').slice(0, MEMORY_MAX);
  } catch {
    items = [];
  }
}

function save() {
  version++;
  if (persist) {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* storage full or blocked */
    }
  }
  for (const f of listeners) f();
}

/** For a screen to redraw when the list changes (use with `useSyncExternalStore`). */
export const onMemory = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const memoryVersion = () => version;

export const memoryOn = (): boolean => {
  try {
    return localStorage.getItem(OFF) !== '1';
  } catch {
    return true;
  }
};

export function setMemoryOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(OFF);
    else localStorage.setItem(OFF, '1');
  } catch {
    /* blocked */
  }
  version++;
  for (const f of listeners) f();
}

/** The lines kept, newest last. */
export const coachMemory = (): MemoryItem[] => {
  ensure();
  return items;
};

export const hasGoal = () => coachMemory().some((m) => m.kind === 'goal');

const clean = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, MEMORY_TEXT);

/** Keeps one line. The same words twice are kept once; past 30 lines the oldest goes. Returns null when there is nothing to keep. */
export const validDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

export function addMemory(kind: MemoryKind, text: string, date?: string): MemoryItem | null {
  ensure();
  const t = clean(text);
  if (!t || !isKind(kind)) return null;
  const same = items.find((m) => m.text.toLowerCase() === t.toLowerCase());
  if (same) {
    if (validDay(date) && same.date !== date) {
      items = items.map((m) => (m.id === same.id ? { ...m, date } : m));
      save();
    }
    return same;
  }
  const item: MemoryItem = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind, text: t, at: Date.now(), ...(validDay(date) ? { date } : {}) };
  items = [...items, item].slice(-MEMORY_MAX);
  save();
  return item;
}

export function updateMemory(id: string, text: string, date?: string) {
  ensure();
  const t = clean(text);
  if (!t) return;
  items = items.map((m) => (m.id === id ? { ...m, text: t, date: validDay(date) ? date : undefined } : m));
  save();
}

export function removeMemory(id: string) {
  ensure();
  items = items.filter((m) => m.id !== id);
  save();
}

export function clearMemory() {
  ensure();
  items = [];
  save();
}

/** What the AI is told about the person, in their own words. Nothing at all while memory is off. */
export function memoryLines(): string[] {
  if (!memoryOn()) return [];
  const list = coachMemory();
  const out = ['', '## What the coach remembers about me (I can change or delete these)'];
  if (!list.length) return [...out, '- Nothing yet. I have not told the coach my goal.'];
  for (const k of MEMORY_KINDS) {
    const mine = list.filter((m) => m.kind === k.id);
    if (mine.length) out.push(`- ${k.label}: ${mine.map((m) => (m.date ? `${m.text} (${m.date})` : m.text)).join('; ')}.`);
  }
  return out;
}
