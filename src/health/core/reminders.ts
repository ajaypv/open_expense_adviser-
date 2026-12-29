/**
 * Local reminders (nothing leaves the phone): medicine doses with Taken / Snooze / Skip buttons, and gentle nudges at the person's usual
 * times (or three fixed ones) to log meals, drink water, take a walk, answer the check-in and wind down.
 *
 * Android notes: 13 and later need the notification permission; exact timing needs the "alarms" permission, which the user can
 * take away, so a dose reminder can arrive a few minutes late when it is off. The plugin re-creates schedules after a reboot.
 */
import { LocalNotifications } from '@capacitor/local-notifications';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import { reminderMoments } from '../data/dayPlan';
import * as Food from '../data/food';
import type { AppData } from '../data/health';
import { coachMemory, memoryOn } from '../data/coachMemory';
import { activeMedications, logIntake } from '../data/records';
import { SOUND_FIELDS, ensureChannel, expandable } from '../../reminders/channel';
import { requestRefresh } from './events';
import { DAY, NATIVE } from './util';

export interface MealSlot { id: 'breakfast' | 'lunch' | 'dinner'; label: string; time: string; on: boolean }
/** `coach`: nudges at the person's usual times for meals, water, a walk, the evening check-in and winding down (replaces the fixed meal nudges). */
export interface ReminderPrefs { meds: boolean; meals: boolean; coach: boolean; slots: MealSlot[] }

/** At most three nudges a day, one per meal slot. */
const DEFAULT: ReminderPrefs = {
  meds: true,
  meals: false,
  coach: false,
  slots: [
    { id: 'breakfast', label: 'Breakfast', time: '09:30', on: true },
    { id: 'lunch', label: 'Lunch', time: '14:00', on: true },
    { id: 'dinner', label: 'Dinner', time: '20:30', on: true },
  ],
};
const KEY = 'h2ai.reminders.v1';

export function prefs(): ReminderPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<ReminderPrefs>;
      return { meds: p.meds ?? DEFAULT.meds, meals: p.meals ?? DEFAULT.meals, coach: p.coach ?? DEFAULT.coach, slots: DEFAULT.slots.map((s) => ({ ...s, ...(p.slots?.find((x) => x.id === s.id) ?? {}) })) };
    }
  } catch { /* use defaults */ }
  return structuredClone(DEFAULT);
}
export function savePrefs(p: ReminderPrefs) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* blocked */ }
}

export const remindersAvailable = () => NATIVE;

// Stable numeric ids, so a schedule can be replaced without piling up copies.
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 1000 + (h % 1_000_000); };
const MEAL_BASE = 2_000_000;
/** The timed nudges, from the usual day. Below SNOOZE_BASE, so a re-sync replaces them like the others. */
const COACH_BASE = 2_100_000;
/** Things the person asked to be reminded of, one notification at 9 am on the day. Below SNOOZE_BASE, so a re-sync replaces them. */
const MEMORY_BASE = 2_200_000;
const SNOOZE_BASE = 3_000_000;
/** The most timed nudges scheduled at once: two days of them is about this many. */
const COACH_MAX = 24;

const hm = (t: string) => { const [h, m] = t.split(':').map(Number); return { hour: h || 0, minute: m || 0 }; };
const atTime = (day: Date, t: string) => { const { hour, minute } = hm(t); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime(); };

export async function permissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unavailable'> {
  if (!NATIVE) return 'unavailable';
  try { return (await LocalNotifications.checkPermissions()).display as 'granted' | 'denied' | 'prompt'; } catch { return 'unavailable'; }
}

/** Ask for the notification permission. Call this only from a tap that says why. */
export async function askPermission(): Promise<boolean> {
  if (!NATIVE) return false;
  try {
    const cur = await LocalNotifications.checkPermissions();
    if (cur.display === 'granted') return true;
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch { return false; }
}

/** Whether exact alarms are allowed. false means reminders may be a few minutes late. */
export async function exactAllowed(): Promise<boolean> {
  if (!NATIVE) return false;
  try { return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch { return false; }
}
export async function openExactSettings() {
  try { await LocalNotifications.changeExactNotificationSetting(); } catch { /* not on this device */ }
}

let typesRegistered = false;
async function registerTypes() {
  if (typesRegistered) return;
  typesRegistered = true;
  await LocalNotifications.registerActionTypes({
    types: [{ id: 'dose', actions: [{ id: 'taken', title: 'Taken' }, { id: 'snooze', title: 'Snooze 15 min' }, { id: 'skip', title: 'Skip' }] }],
  });
}

// The last health data a sync was given, so a sync from a place that has none (a pill switched, a medicine added) still knows the usual day.
let lastData: AppData | null = null;

/** What the pulled-down notification says beyond its first line: what each button does, or what the nudge is for. */
function moreFor(n: LocalNotificationSchema): string | undefined {
  const kind = (n.extra as { kind?: string } | undefined)?.kind;
  if (kind === 'dose') return 'Taken logs it now. Snooze 15 min asks again in a quarter of an hour. Skip leaves it unlogged for today.';
  if (kind === 'meal') return 'Open the app and take a photo of the plate, or type what you ate. A few words are enough.';
  if (kind === 'water') return 'A glass now keeps the day on track. Log it from Home in one tap.';
  if (kind === 'reminder') return 'You asked your coach to remind you of this.';
  return 'Tap to open the app.';
}

/**
 * Re-create every schedule from what is stored. Safe to call as often as needed (app open, after any change). Pass the health data when there
 * is some (after it has been read): the timed nudges are worked out from it.
 */
export async function syncReminders(data?: AppData | null): Promise<void> {
  if (data) lastData = data;
  if (!NATIVE) return;
  try {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    await registerTypes();
    const pending = await LocalNotifications.getPending();
    // Leave snoozes alone, replace everything else.
    const mine = pending.notifications.filter((n) => n.id < SNOOZE_BASE);
    if (mine.length) await LocalNotifications.cancel({ notifications: mine.map((n) => ({ id: n.id })) });

    const p = prefs();
    const list: LocalNotificationSchema[] = [];

    if (p.meds) {
      for (const med of activeMedications()) {
        for (const t of med.times) {
          list.push({
            id: hash(`${med.id}@${t}`),
            title: `Time for ${med.name}`,
            body: med.dose ? `${med.dose}. Tap Taken when done.` : 'Tap Taken when done.',
            actionTypeId: 'dose',
            extra: { kind: 'dose', medId: med.id, time: t },
            schedule: { on: hm(t), allowWhileIdle: true },
          });
        }
      }
    }

    if (p.coach) {
      // Timed nudges from the usual day: a meal when it is the person's usual time to eat, a glass of water, the usual walk, the evening
      // check-in and winding down. What is already done today is left out; each one says what it is for and opens the app.
      const now = Date.now();
      reminderMoments(lastData, now)
        .filter((m) => m.at > now + 60_000)
        .slice(0, COACH_MAX)
        .forEach((m, i) =>
          list.push({
            id: COACH_BASE + i,
            title: m.title,
            body: m.body,
            extra: { kind: m.kind },
            schedule: { at: new Date(m.at), allowWhileIdle: true },
          }),
        );
    } else if (p.meals) {
      // One-off nudges for the next three days, skipping a slot that already has a meal logged near it.
      const now = Date.now();
      const slots = p.slots.filter((s) => s.on).slice(0, 3);
      for (let day = 0; day < 3; day++) {
        const d = new Date(now + day * DAY);
        slots.forEach((s, i) => {
          const when = atTime(d, s.time);
          if (when <= now + 60_000) return;
          const near = Food.inRange(when - 90 * 60_000, when + 90 * 60_000).length > 0;
          if (near) return;
          list.push({
            id: MEAL_BASE + day * 10 + i,
            title: `${s.label}: log it?`,
            body: 'A photo or a few words is enough.',
            extra: { kind: 'meal' },
            schedule: { at: new Date(when), allowWhileIdle: true },
          });
        });
      }
    }
    if (memoryOn()) {
      const now = Date.now();
      coachMemory()
        .filter((m) => m.kind === 'reminder' && m.date)
        .slice(0, 30)
        .forEach((m, i) => {
          const [y, mo, d] = (m.date as string).split('-').map(Number);
          const when = new Date(y, mo - 1, d, 9, 0).getTime();
          if (when > now + 60_000) list.push({ id: MEMORY_BASE + i, title: 'Reminder', body: m.text, extra: { kind: 'reminder' }, schedule: { at: new Date(when), allowWhileIdle: true } });
        });
    }
    if (list.length) {
      await ensureChannel();
      await LocalNotifications.schedule({ notifications: list.map((n) => ({ ...n, autoCancel: true, ...expandable('Health', n.body ?? '', moreFor(n)), ...SOUND_FIELDS })) });
    }
  } catch { /* reminders are a convenience: never break the app over them */ }
}

let listening = false;
/** Make the Taken / Snooze / Skip buttons work. Call once at start. */
export async function initReminders() {
  if (!NATIVE || listening) return;
  listening = true;
  try {
    await LocalNotifications.addListener('localNotificationActionPerformed', async (ev) => {
      const x = ev.notification.extra as { kind?: string; medId?: string; time?: string; at?: number } | undefined;
      if (x?.kind !== 'dose' || !x.medId) return;
      const when = x.at ?? (x.time ? atTime(new Date(), x.time) : Date.now());
      if (ev.actionId === 'taken') logIntake(x.medId, when, 'taken');
      else if (ev.actionId === 'skip') logIntake(x.medId, when, 'skipped');
      else if (ev.actionId === 'snooze') {
        await ensureChannel();
        await LocalNotifications.schedule({
          notifications: [{
            ...SOUND_FIELDS,
            autoCancel: true,
            ...expandable('Health', ev.notification.body ?? '', moreFor({ extra: { kind: 'dose' } } as LocalNotificationSchema)),
            id: SNOOZE_BASE + (hash(x.medId) % 1000), title: ev.notification.title, body: ev.notification.body, actionTypeId: 'dose',
            extra: { kind: 'dose', medId: x.medId, at: when },
            schedule: { at: new Date(Date.now() + 15 * 60_000), allowWhileIdle: true },
          }],
        });
        return;
      }
      requestRefresh();
    });
    await syncReminders();
  } catch { /* no notifications on this device */ }
}
