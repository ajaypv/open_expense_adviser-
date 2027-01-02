/** Water drunk, in millilitres a day plus timestamped events for AI/MCP timing analysis, kept on the phone. */
const KEY = 'h2ai.water';
const EVENTS_KEY = 'h2ai.water.events.v1';
export const WATER_STEP = 250;
export const WATER_GOAL = 2000;
export const WATER_CHANGED = 'health-water-changed';

export interface WaterEvent {
  id: string;
  day: string; // YYYY-MM-DD
  at: number; // ms
  ml: number;
  source?: 'phone' | 'mcp';
}

type Log = Record<string, number>;
const read = (): Log => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Log; } catch { return {}; }
};
const readEvents = (): WaterEvent[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(EVENTS_KEY) ?? '[]');
    return Array.isArray(raw) ? (raw as WaterEvent[]) : [];
  } catch {
    return [];
  }
};
const saveEvents = (list: WaterEvent[]) => {
  try { localStorage.setItem(EVENTS_KEY, JSON.stringify(list.slice(-500))); } catch { /* storage blocked */ }
};
const emit = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(WATER_CHANGED));
};

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const waterOn = (d: Date) => read()[keyOf(d)] ?? 0;

export function waterEventsSince(cutoffMs: number): WaterEvent[] {
  return readEvents().filter((e) => e.at >= cutoffMs);
}

export function addWater(d: Date, ml: number, opts?: { id?: string; at?: number; source?: 'phone' | 'mcp'; silent?: boolean }) {
  const log = read();
  const k = keyOf(d);
  const nextTotal = Math.max(0, (log[k] ?? 0) + ml);
  log[k] = nextTotal;
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }

  if (ml > 0) {
    const events = readEvents();
    const id = opts?.id ?? `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    if (!events.some((e) => e.id === id)) {
      events.push({ id, day: k, at: opts?.at ?? Date.now(), ml: Math.round(ml), source: opts?.source ?? 'phone' });
      saveEvents(events);
    }
  }
  if (!opts?.silent) emit();
}

export function setWaterTotal(d: Date, ml: number, opts?: { silent?: boolean }) {
  const log = read();
  const k = keyOf(d);
  log[k] = Math.max(0, Math.round(ml));
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
  if (!opts?.silent) emit();
}

export function removeWaterEvent(id: string) {
  const events = readEvents();
  const target = events.find((e) => e.id === id);
  if (!target) return;
  saveEvents(events.filter((e) => e.id !== id));
  const log = read();
  log[target.day] = Math.max(0, (log[target.day] ?? 0) - target.ml);
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
  emit();
}

/** The earliest day with water logged, or null when none has been. */
export function firstWaterDay(): Date | null {
  const log = read();
  const days = Object.keys(log).filter((k) => (log[k] ?? 0) > 0).sort();
  if (!days.length) return null;
  const [y, m, d] = days[0].split('-').map(Number);
  return new Date(y, m - 1, d);
}
