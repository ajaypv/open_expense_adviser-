/**
 * The person's own set times in the week that the app does not know by itself: gym and office hours. Each is a name, a start time (and an end
 * for office hours) and the days it happens on. Gym time can be ticked off on the day; office hours are only a stretch of the day to show.
 * Kept on this phone only, like the food log.
 */
import { dayKey } from '../core/util';

export type SlotKind = 'gym' | 'office';

export interface Slot {
  id: string;
  kind: SlotKind;
  title: string;
  /** Minutes after midnight. */
  start: number;
  /** For office hours: minutes after midnight, later than the start. */
  end?: number;
  /** For office hours: minutes of walking from home to the office, 0 for none. The walk is put in the plan just before the start. */
  commute?: number;
  /** Days of the week it happens on, 0 for Sunday to 6 for Saturday. */
  days: number[];
}

const K = { slots: 'h2ai.slots.v1', done: 'h2ai.slotdone.v1' };

function load<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full or blocked */
  }
}

let slots = load<Slot>(K.slots);
/** "slotId|day" for each gym time that was done. */
let done = load<string>(K.done);

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const allSlots = (kind?: SlotKind) => slots.filter((s) => !kind || s.kind === kind);

/** What happens on the given day, in time order. */
export const slotsOn = (day: Date, kind?: SlotKind) =>
  slots
    .filter((s) => s.days.includes(day.getDay()) && (!kind || s.kind === kind))
    .sort((a, b) => a.start - b.start);

export function addSlot(s: Omit<Slot, 'id'>): Slot {
  const slot: Slot = { ...s, id: uid(), title: s.title.trim().slice(0, 40) || (s.kind === 'gym' ? 'Gym' : 'Office'), days: [...new Set(s.days)].sort() };
  slots = [...slots, slot];
  save(K.slots, slots);
  return slot;
}

export function removeSlot(id: string) {
  slots = slots.filter((s) => s.id !== id);
  done = done.filter((d) => !d.startsWith(`${id}|`));
  save(K.slots, slots);
  save(K.done, done);
}

export const slotDone = (id: string, day: Date) => done.includes(`${id}|${dayKey(day)}`);

export function setSlotDone(id: string, day: Date, on: boolean) {
  const key = `${id}|${dayKey(day)}`;
  done = on ? (done.includes(key) ? done : [...done, key]) : done.filter((d) => d !== key);
  save(K.done, done);
}

/** "18:30" to 1110. */
export const minutesOfClock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** 1110 to "18:30", for a time input. */
export const clockOfMinutes = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
