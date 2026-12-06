/**
 * The line of the day: one short, kind sentence at the top of Home, written by the AI from the person's own data (their steps, sleep, goals,
 * how the week has gone) and made once a day. Every line is kept on the phone, one for each day, in its own small IndexedDB database (Dexie,
 * as the Money side and the chat history use), so today's costs nothing to show again and the earlier ones are there to read back. The recent
 * ones are shown to the AI so it does not say the same thing twice. With no AI key, or when the AI cannot be reached, a plain line from a small
 * set stands in for it (and is not kept). It never gives medical advice and never invents numbers. In the demo (?demo) lines are kept in
 * memory only.
 */
import Dexie from 'dexie';
import type { Table } from 'dexie';
import { app } from '../core/store';
import { DEMO, dayKey } from '../core/util';
import { askParsed, GeminiError } from './gemini';
import type { AppData } from './health';
import { summaryContext } from './summary';

/** The line read aloud: the sound itself (as the bytes the speech service sent), what kind of sound it is, and the voice that spoke it (a sound made in another voice is made again). */
export interface LineAudio { type: string; data: ArrayBuffer; voice?: string }

/** One line of the AI's, the day it was written (`YYYY-MM-DD`, the key: there is one a day) and when, with the sound of it once that has been made. */
export interface DayLine { day: string; at: number; line: string; audio?: LineAudio }

/** The longest line that is shown: it is drawn large, in a few short rows. */
export const MAX_LINE = 64;
/** How many of the latest lines the AI is shown, to avoid repeating them. */
const RECENT = 7;

class LineDb extends Dexie {
  lines!: Table<DayLine, string>;
  constructor() {
    super('health-day-lines');
    this.version(1).stores({ lines: 'day, at' });
  }
}

let db: LineDb | null = null;
const open = () => (db ??= new LineDb());
const memory = new Map<string, DayLine>();

/** Keeps a line, replacing the one for that day if there is one. */
export async function saveDayLine(l: DayLine): Promise<void> {
  if (DEMO) { memory.set(l.day, l); return; }
  await open().lines.put(l);
}

/** Keeps the sound of the line written on `day`, next to the line. Does nothing when that day has no line. */
export async function saveLineAudio(day: string, audio: LineAudio): Promise<void> {
  if (DEMO) {
    const l = memory.get(day);
    if (l) memory.set(day, { ...l, audio });
    return;
  }
  await open().lines.update(day, { audio });
}

/** The line written today, or null when there is none yet (or the database cannot be read). */
export async function todaysLine(): Promise<DayLine | null> {
  const day = dayKey(new Date());
  try {
    if (DEMO) return memory.get(day) ?? null;
    return (await open().lines.get(day)) ?? null;
  } catch { return null; }
}

/** Every line kept, newest day first. */
export async function listDayLines(): Promise<DayLine[]> {
  if (DEMO) return [...memory.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
  return open().lines.orderBy('day').reverse().toArray();
}

export async function clearDayLines(): Promise<void> {
  if (DEMO) { memory.clear(); return; }
  await open().lines.clear();
}

const RULES = `You write one line of encouragement for the top of a personal health tracker's home screen, for the person whose data is below.
Rules:
- One sentence, 4 to 9 words, at most ${MAX_LINE} characters. Plain words, warm and confident, in the second person or as a gentle push ("Your legs earned a longer walk today.").
- Make it about THEM: use what the data shows (yesterday's steps or sleep, the step goal, a streak, water, the weight goal, the week so far). Do not put numbers in it unless they are in the data.
- If the data is thin or missing, write something kind and general instead of guessing.
- No medical advice, no diagnosis, no mention of medicines, no scare words, no emojis, no hashtags, no quotation marks, no exclamation marks.
- Do not start with "Great", "Keep going" or "You've got this". Be specific, not a poster.
Reply with ONLY JSON, no markdown: {"line": string}`;

/** The rules, then what was said on the latest days (so it is not said again). */
const rulesWith = (recent: DayLine[]) => (recent.length ? `${RULES}\n\nLines already used on recent days (write something different, not a rewording of these):\n${recent.map((r) => `- ${r.line}`).join('\n')}` : RULES);

/** Reads the line out of the model's reply: JSON with a "line", or (when it ignored the format) the plain sentence. */
export function parseDayLine(text: string): string {
  let line = '';
  let json = false;
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      line = String(JSON.parse(text.slice(a, b + 1))?.line ?? '');
      json = true;
    } catch { /* try it as plain text */ }
  }
  // JSON that has no line in it is not a line: only an answer that was not JSON at all is read as the sentence.
  if (!json) line = text.replace(/```[a-z]*/gi, '').trim().split('\n')[0] ?? '';
  line = line.replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '').replace(/\s+/g, ' ');
  if (line.length < 8 || line.length > MAX_LINE) throw new GeminiError('Could not read the line. Try again.', 0);
  return line;
}

export async function makeDayLine(key: string, d: AppData): Promise<DayLine> {
  const now = new Date();
  const recent = (await listDayLines().catch(() => [] as DayLine[])).slice(0, RECENT);
  const line = DEMO && !key
    ? await demoLine()
    : (await askParsed(key, [{ text: `${rulesWith(recent)}\n\nToday is ${now.toDateString()}, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} now.\n\n${summaryContext(app.data ?? d)}` }], true, parseDayLine)).value;
  const stored: DayLine = { day: dayKey(now), at: Date.now(), line };
  // Kept for good; if the database cannot be written the line is still shown today.
  await saveDayLine(stored).catch(() => { /* not kept */ });
  return stored;
}

async function demoLine(): Promise<string> {
  await new Promise((r) => setTimeout(r, 600));
  return 'Your steady week is paying off.';
}

/** What stands in for the AI's line: a fixed set, one for each day, so it does not change at every look. */
const PLAIN = [
  'A small walk still counts today.',
  'Steady beats perfect, every single day.',
  'Look after the body that carries you.',
  'One good choice leads to the next.',
  'Drink some water, then go and move.',
  'Rest well tonight and the day pays you back.',
  'Today is a fresh page for your health.',
];
export function plainLine(day: string): string {
  let h = 0;
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PLAIN[h % PLAIN.length];
}

/**
 * Breaks a line into short rows of about the same length (at most three) so it can be drawn large in a narrow, short space: "Your steady
 * week is paying off." becomes "Your steady\nweek is\npaying off.".
 */
export function balanced(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const rows = Math.min(3, Math.max(1, Math.ceil(text.length / 20)));
  if (rows === 1 || words.length < 2) return words.join(' ');
  const target = Math.ceil(text.length / rows);
  const out: string[] = [];
  let row = '';
  for (const w of words) {
    const next = row ? `${row} ${w}` : w;
    // Start a new row when this word would take the row past the target by more than it would fall short of it, as long as rows remain.
    if (row && out.length < rows - 1 && next.length - target > target - row.length) {
      out.push(row);
      row = w;
    } else row = next;
  }
  out.push(row);
  return out.join('\n');
}
