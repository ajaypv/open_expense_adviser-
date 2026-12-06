/**
 * The heart rate alert: a notification with a strong vibration when the live heart rate goes above a number the person chose.
 *
 * "Live" here is the newest heart rate reading in Health Connect, looked at every 20 seconds while the app is running. The watch (Samsung
 * Health, Fitbit and the rest) writes into Health Connect when it syncs, which can be every few seconds or every few minutes, so a reading is
 * only used when it is under ten minutes old, and the alert says how old it was. Nothing leaves the phone. A phone may pause the app a
 * while after it is put away, and the alert waits until the app runs again.
 */
import { showNow } from '../../reminders/native';
import { haptics } from '../core/haptics';
import { NATIVE } from '../core/util';
import { Health } from './health';

export interface HeartAlertPrefs { on: boolean; limit: number }
export interface LiveHeart { bpm: number; at: number }

export const LIMIT_MIN = 90;
export const LIMIT_MAX = 200;
export const DEFAULT_LIMIT = 120;
/** A reading older than this is not "now": no alert is made from it. */
export const FRESH_MS = 10 * 60_000;
/** After an alert, none for this long, so a heart rate that stays high is not announced over and over. */
export const COOLDOWN_MS = 10 * 60_000;
export const POLL_MS = 20_000;

const KEY = 'h2ai.heart.alert';
const LAST_KEY = 'h2ai.heart.alert.last';

export const clampLimit = (n: number) => Math.min(LIMIT_MAX, Math.max(LIMIT_MIN, Math.round(n)));

export function alertPrefs(): HeartAlertPrefs {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<HeartAlertPrefs> | null;
    return { on: o?.on === true, limit: Number.isFinite(o?.limit) ? clampLimit(o!.limit as number) : DEFAULT_LIMIT };
  } catch {
    return { on: false, limit: DEFAULT_LIMIT };
  }
}

export function saveAlertPrefs(p: HeartAlertPrefs) {
  try { localStorage.setItem(KEY, JSON.stringify({ on: p.on, limit: clampLimit(p.limit) })); } catch { /* blocked */ }
}

/**
 * The newest heart rate reading from the last `windowMs` (a quarter of an hour unless asked for more), or null when there is none (or Health
 * Connect cannot be read). All the records in the window are read (limit 0): Health Connect hands them over oldest first and stops at the limit,
 * so a limit would drop the newest ones, which are the ones wanted.
 */
export async function readLiveHeart(now = Date.now(), windowMs = 15 * 60_000): Promise<LiveHeart | null> {
  try {
    const { samples } = await Health.readSamples({ dataType: 'heartRate', startDate: new Date(now - windowMs).toISOString(), endDate: new Date(now).toISOString(), limit: 0, ascending: false });
    let best: LiveHeart | null = null;
    for (const s of samples) {
      const at = new Date(s.startDate).getTime();
      if (!Number.isFinite(at) || !(s.value > 0)) continue;
      if (!best || at > best.at) best = { bpm: Math.round(s.value), at };
    }
    return best;
  } catch {
    return null;
  }
}

/** Whether to alert now: a fresh reading at or above the limit, and no alert in the last ten minutes. */
export function alertDue(live: LiveHeart | null, now: number, limit: number, lastAlertAt: number): boolean {
  return !!live && live.bpm >= limit && now - live.at <= FRESH_MS && now - lastAlertAt >= COOLDOWN_MS;
}

/** "just now", "3 min ago", "2 h ago": how old a reading is. */
export function agoText(at: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
}

/** The notification and the vibration. Resolves with whether the phone was handed the notification. */
export async function fireHeartAlert(live: LiveHeart, limit: number, now = Date.now()): Promise<boolean> {
  haptics.alert();
  return showNow('Your heart rate is high', `${live.bpm} bpm (${agoText(live.at, now)}), above your ${limit}. Sit down and breathe slowly: open Guided breathing.`, 'heart-alert');
}

const lastAlert = () => { try { return Number(localStorage.getItem(LAST_KEY)) || 0; } catch { return 0; } };
const setLastAlert = (t: number) => { try { localStorage.setItem(LAST_KEY, String(t)); } catch { /* blocked */ } };

let timer = 0;

/** Looks at the heart rate every 20 seconds while the app runs, and alerts when it is due. Safe to call more than once; only on the phone. */
export function startHeartWatch(): void {
  if (!NATIVE || timer) return;
  const tick = async () => {
    const p = alertPrefs();
    if (!p.on) return;
    const now = Date.now();
    const live = await readLiveHeart(now);
    if (!alertDue(live, now, p.limit, lastAlert())) return;
    setLastAlert(now);
    await fireHeartAlert(live!, p.limit, now);
  };
  timer = window.setInterval(() => void tick(), POLL_MS);
  void tick();
}
