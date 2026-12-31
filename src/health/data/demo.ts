/**
 * Fake Health Connect, used only when the app is opened in a normal browser with `?demo` in the URL.
 * It lets you preview and test the screen on a computer. The Android app never uses it.
 */
import type { Health } from '@capgo/capacitor-health';
import { EMPTY } from '../core/util';

type Api = typeof Health;
type Samples = Awaited<ReturnType<Api['readSamples']>>['samples'];
type Aggregated = Awaited<ReturnType<Api['queryAggregated']>>['samples'];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const rand = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const dayIndex = (d: Date) => Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY);
const between = (seed: number, lo: number, hi: number) => lo + rand(seed) * (hi - lo);
const SRC = 'Demo Watch';

/** One day's steps hour by hour: a quiet night and a busier daytime, scaled so the whole day adds up to that day's total. */
function stepsByHour(day: number): number[] {
  const raw = Array.from({ length: 24 }, (_, h) => {
    const k = day * 24 + h;
    return h >= 8 && h <= 20 && rand(k + 3) > 0.45 ? between(k, 300, 1400) : between(k, 0, 120);
  });
  const total = between(day * 7 + 'steps'.length, 4500, 12500);
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => (v * total) / sum);
}

/** The steps in one hour. An hour still going counts for the whole minutes gone and one not started for nothing, so a day in progress adds up to what its hours show. */
function stepsInHour(day: number, hour: number, hourStart: number, now: number): number {
  const share = Math.min(1, Math.max(0, Math.floor((now - hourStart) / 60_000) / 60));
  return Math.round(stepsByHour(day)[hour] * share);
}

/** A day's steps so far: the same hours the hourly chart is drawn from, added up (the whole day when "now" is null). */
function stepsSoFar(day: number, now: Date | null): number {
  const midnight = now ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() : 0;
  let sum = 0;
  for (let h = 0; h < 24; h++) sum += now ? stepsInHour(day, h, midnight + h * HOUR, +now) : Math.round(stepsByHour(day)[h]);
  return sum;
}

/** Per-day totals, shrunk for today so the day looks partly done. */
function dayTotal(id: string, day: number, isToday: boolean, now: Date) {
  if (id === 'steps') return stepsSoFar(day, isToday ? now : null);
  const f = isToday ? Math.max(0.1, (now.getHours() * 60 + now.getMinutes()) / 1440) : 1;
  const s = day * 7 + id.length;
  const v: Record<string, number> = {
    totalCalories: between(s, 1800, 2600),
    distance: between(s, 3200, 9500),
    calories: between(s, 220, 620),
    dietaryEnergyConsumed: between(s, 1500, 2600),
    dietaryProtein: between(s, 50, 130),
    dietaryWater: between(s, 1, 3),
  };
  return (v[id] ?? 0) * f;
}

const iso = (d: Date | number) => new Date(d).toISOString();

export const demoHealth: Pick<Api, 'isAvailable' | 'checkAuthorization' | 'requestAuthorization' | 'readSamples' | 'queryAggregated' | 'queryWorkouts' | 'openHealthConnectSettings'> = {
  async openHealthConnectSettings() { /* nothing to open in the demo */ },
  async isAvailable() {
    return { available: true, platform: 'android' };
  },
  async checkAuthorization(o) {
    // `?demo&fresh` previews the first-run "Connect" screen.
    const fresh = location.search.includes('fresh');
    return { readAuthorized: fresh ? [] : (o.read ?? []), readDenied: [], writeAuthorized: [], writeDenied: [] };
  },
  async requestAuthorization(o) {
    return { readAuthorized: o.read ?? [], readDenied: [], writeAuthorized: [], writeDenied: [] };
  },

  async queryAggregated(o) {
    if (EMPTY) return { samples: [] };
    const start = new Date(o.startDate ?? Date.now() - DAY);
    const end = new Date(o.endDate ?? Date.now());
    const now = new Date();
    const out: Aggregated = [];
    const aggs = Array.isArray(o.aggregation) ? o.aggregation : [o.aggregation ?? 'sum'];

    if (o.bucket === 'hour') {
      if (o.dataType === 'steps') {
        let s = new Date(start.getFullYear(), start.getMonth(), start.getDate(), start.getHours());
        for (; s < end; s = new Date(+s + HOUR)) {
          const n = stepsInHour(dayIndex(s), s.getHours(), +s, +now);
          out.push({ startDate: iso(s), endDate: iso(+s + HOUR), value: n, values: { sum: n }, unit: 'count' });
        }
        return { samples: out };
      }
      let t = new Date(start.getFullYear(), start.getMonth(), start.getDate(), start.getHours());
      for (; t < end; t = new Date(+t + HOUR)) {
        const h = t.getHours();
        const bpm = 58 + (h >= 7 && h <= 22 ? 14 : 0) + (h === 18 ? 30 : 0) + between(+t / HOUR, 0, 8);
        out.push({ startDate: iso(t), endDate: iso(+t + HOUR), value: bpm, values: { average: bpm }, unit: 'bpm' });
      }
      return { samples: out };
    }

    for (let t = new Date(start.getFullYear(), start.getMonth(), start.getDate()); t < end; t = new Date(+t + DAY)) {
      const d = dayIndex(t);
      const today = d === dayIndex(now);
      if (o.dataType === 'heartRate' || o.dataType === 'restingHeartRate') {
        const base = o.dataType === 'heartRate' ? between(d, 66, 76) : between(d, 56, 62);
        const values = { average: base, min: base - 14, max: base + (o.dataType === 'heartRate' ? 62 : 6) };
        out.push({ startDate: iso(t), endDate: iso(+t + DAY), value: values[aggs[0] as 'average'], values: Object.fromEntries(aggs.map((a) => [a, values[a as 'average']])), unit: 'bpm' });
      } else {
        const v = dayTotal(o.dataType, d, today, now);
        out.push({ startDate: iso(t), endDate: iso(+t + DAY), value: v, values: { sum: v }, unit: 'count' });
      }
    }
    return { samples: out };
  },

  async readSamples(o) {
    if (EMPTY) return { samples: [] };
    const now = new Date();
    const start = +new Date(o.startDate ?? now.getTime() - DAY);
    const samples: Samples = [];
    const base = { sourceName: SRC, sourceId: 'demo.watch' };
    const span = Math.max(HOUR, now.getTime() - start);

    if (o.dataType === 'sleep') {
      const nights = Math.max(1, Math.ceil(span / DAY));
      for (let n = 0; n < Math.min(nights, 30); n++) {
        const wake = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 6, 40 + Math.round(between(n, 0, 40)));
        if (+wake > +now) continue;
        const dur = Math.round(between(n + 3, 380, 510));
        const begin = +wake - dur * 60_000;
        if (begin < start - 12 * HOUR) continue;
        // Cycles through the night: deep sleep early, more REM towards the morning, a few short wakings.
        const parts: [string, number][] = [['light', 0.12], ['deep', 0.1], ['light', 0.08], ['rem', 0.06], ['awake', 0.01], ['light', 0.1], ['deep', 0.06], ['light', 0.07], ['rem', 0.1], ['awake', 0.01], ['light', 0.08], ['rem', 0.09], ['awake', 0.02], ['light', 0.06], ['rem', 0.04]];
        let t = begin;
        const stages = parts.map(([stage, share]) => {
          const m = Math.max(1, Math.round(dur * share));
          const st = { startDate: iso(t), endDate: iso(t + m * 60_000), stage: stage as 'light', durationMinutes: m };
          t += m * 60_000;
          return st;
        });
        samples.push({ ...base, dataType: 'sleep', value: dur, unit: 'minute', startDate: iso(begin), endDate: iso(wake), sleepState: 'asleep', hasStageData: true, stages });
      }
      return { samples };
    }

    const units: Record<string, [number, number, string]> = {
      heartRate: [58, 110, 'bpm'], restingHeartRate: [56, 62, 'bpm'], heartRateVariability: [28, 78, 'millisecond'],
      oxygenSaturation: [94, 99, 'percent'], respiratoryRate: [13, 17, 'bpm'], vo2Max: [41, 44, 'mL/min/kg'],
      weight: [71.5, 72.4, 'kilogram'], height: [178, 178, 'centimeter'], bodyFat: [17, 19, 'percent'],
      bodyTemperature: [36.4, 36.9, 'celsius'], basalCalories: [1650, 1700, 'kilocalorie'], flightsClimbed: [1, 6, 'count'],
      mindfulness: [5, 20, 'minute'],
    };

    if (o.dataType === 'bloodPressure') {
      samples.push({ ...base, dataType: 'bloodPressure', value: 118, unit: 'mmHg', startDate: iso(now.getTime() - 2 * DAY), endDate: iso(now.getTime() - 2 * DAY), systolic: 118, diastolic: 76 });
      return { samples };
    }
    if (o.dataType === 'heartRate' && o.endDate) {
      // A window (a workout or a night's sleep): one reading a minute that looks like it.
      const end = Math.min(+new Date(o.endDate), now.getTime());
      const len = end - start;
      for (let t = start, i = 0; t < end && i < (o.limit ?? 1500); t += 60_000, i++) {
        const sleepy = len > 3 * HOUR;
        const p = (t - start) / Math.max(1, len);
        const v = sleepy ? between(t / 60_000, 47, 60) : 100 + 55 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.9) + between(t / 60_000, -6, 6);
        samples.push({ ...base, dataType: 'heartRate', value: Math.round(v), unit: 'bpm', startDate: iso(t), endDate: iso(t), deviceType: 'watch' });
      }
      return { samples };
    }
    if (o.dataType === 'oxygenSaturation') {
      // A reading every 30 minutes, a little lower overnight.
      const first = Math.max(start, now.getTime() - 30 * DAY);
      for (let t = Math.ceil(first / (30 * 60_000)) * 30 * 60_000; t < now.getTime() - 20 * 60_000; t += 30 * 60_000) {
        const h = new Date(t).getHours();
        const night = h < 7 || h >= 23;
        const v = Math.round(between(t / 60_000, night ? 91.5 : 95.5, 99.4));
        samples.push({ ...base, dataType: 'oxygenSaturation', value: v, unit: 'percent', startDate: iso(t), endDate: iso(t), deviceType: 'watch' });
      }
      return { samples };
    }
    if (o.dataType === 'totalCalories') {
      // One total for each day (today's cut down to the part gone), as a single reading: the app adds a day's readings together, so a dozen full-day figures would pile up.
      const first = new Date(start);
      for (let t = new Date(first.getFullYear(), first.getMonth(), first.getDate()); +t <= now.getTime(); t = new Date(+t + DAY)) {
        const d = dayIndex(t);
        samples.push({ ...base, dataType: 'totalCalories', value: dayTotal('totalCalories', d, d === dayIndex(now), now), unit: 'kilocalorie', startDate: iso(t), endDate: iso(Math.min(+t + DAY, now.getTime())), deviceType: 'watch' });
      }
      return { samples };
    }
    if (o.dataType === 'weight') {
      // 14 daily weigh-ins so 7D and 30D trend charts render realistically in demo mode.
      for (let d = 0; d < 14; d++) {
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 7, 30);
        if (+at < start) break;
        const val = Math.round((71.6 + (13 - d) * 0.04 + (rand(d * 13 + 7) - 0.5) * 0.9) * 10) / 10;
        samples.push({ ...base, dataType: 'weight', value: val, unit: 'kilogram', startDate: iso(at), endDate: iso(at), deviceType: 'watch' });
      }
      return { samples };
    }
    const u = units[o.dataType];
    if (!u) return { samples }; // e.g. cycling, glucose, basal temperature: "no data"

    const count = o.dataType === 'heartRate' ? 200 : ['weight', 'height', 'bodyFat', 'bodyTemperature', 'vo2Max', 'basalCalories'].includes(o.dataType) ? 3 : 12;
    const gap = o.dataType === 'heartRate' ? 5 * 60_000 : Math.min(span, 30 * DAY) / count;
    for (let i = 0; i < count; i++) {
      const at = now.getTime() - 20 * 60_000 - i * gap;
      if (at < start) break;
      samples.push({ ...base, dataType: o.dataType, value: between(i + o.dataType.length, u[0], u[1]), unit: u[2] as 'bpm', startDate: iso(at), endDate: iso(at), deviceType: 'watch' });
    }
    return { samples };
  },

  async queryWorkouts(o) {
    if (EMPTY) return { workouts: [] };
    const nowDate = new Date();
    const now = nowDate.getTime();
    const atToday = (hour: number, minute: number, mins: number, type: string, km: number, kcal: number) => {
      const start = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), hour, minute);
      const startMs = Math.min(start.getTime(), now - mins * 60_000 - 5 * 60_000);
      return {
        workoutType: type as 'running',
        duration: mins * 60,
        totalDistance: km * 1000,
        totalEnergyBurned: kcal,
        startDate: iso(startMs),
        endDate: iso(startMs + mins * 60_000),
        sourceName: SRC,
      };
    };
    const mk = (hoursAgo: number, mins: number, type: string, km: number, kcal: number) => ({
      workoutType: type as 'running', duration: mins * 60, totalDistance: km * 1000, totalEnergyBurned: kcal,
      startDate: iso(now - hoursAgo * HOUR), endDate: iso(now - hoursAgo * HOUR + mins * 60_000), sourceName: SRC,
    });
    // Only the ones inside the dates asked for, newest first, as Health Connect answers.
    const from = o?.startDate ? +new Date(o.startDate) : -Infinity;
    const to = o?.endDate ? +new Date(o.endDate) : Infinity;
    const all = [
      atToday(8, 30, 17, 'walking', 1.4, 95),
      atToday(7, 10, 32, 'running', 4.6, 340),
      atToday(6, 45, 12, 'mindfulness', 0, 18),
      atToday(9, 15, 15, 'pushups', 0, 110),
      atToday(11, 0, 10, 'stretching', 0, 35),
      atToday(12, 15, 38, 'strengthTraining', 0, 265),
      atToday(13, 30, 20, 'walking', 1.8, 105),
      atToday(15, 0, 25, 'cycling', 7.5, 220),
      mk(24, 38, 'running', 5.4, 410),
      mk(48, 28, 'yoga', 0, 120),
      mk(72, 55, 'strengthTraining', 0, 280),
      mk(96, 22, 'walking', 2.1, 130),
      mk(120, 62, 'cycling', 18.2, 520),
    ].sort((a, b) => +new Date(b.startDate) - +new Date(a.startDate));
    return { workouts: all.filter((w) => +new Date(w.startDate) >= from && +new Date(w.startDate) <= to).slice(0, o?.limit ?? 100) };
  },
};
