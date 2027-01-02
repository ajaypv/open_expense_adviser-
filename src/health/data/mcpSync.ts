import { Capacitor, registerPlugin } from '@capacitor/core';
import { DAY, dayKey, startOfDay } from '../core/util';
import * as Food from './food';
import type { AppData } from './health';
import { waterOn } from './water';

const SETTINGS_KEY = 'health.mcpSync.v1';

export interface McpSyncSettings {
  workerUrl: string;
  webClientId: string;
  enabled: boolean;
  email: string;
  lastSyncAt: number | null;
}

const DEFAULT_SETTINGS: McpSyncSettings = {
  workerUrl: 'https://health-mcp.opendots.workers.dev',
  webClientId: '899269278702-h7fo3atllq63amfe0b1b2p8ne23ofae7.apps.googleusercontent.com',
  enabled: false,
  email: '',
  lastSyncAt: null,
};

interface NativeHealthSyncPlugin {
  signIn(options: { webClientId: string }): Promise<{ idToken: string; email: string; displayName: string }>;
  signOut(): Promise<{ ok: boolean }>;
  savePayload(options: { workerUrl?: string; webClientId?: string; payload: string }): Promise<{ ok: boolean }>;
  syncNow(options: { workerUrl: string; webClientId: string; payload: string; idToken?: string }): Promise<{
    ok: boolean;
    synced: number;
    workouts: number;
    meals: number;
    email: string;
    syncedAt: number;
  }>;
  schedulePeriodicSync(options: { enabled: boolean; workerUrl?: string; webClientId?: string }): Promise<{ ok: boolean; enabled: boolean }>;
}

const NativeHealthSync = registerPlugin<NativeHealthSyncPlugin>('HealthSync');

export function loadMcpSyncSettings(): McpSyncSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<McpSyncSettings>;
    return {
      workerUrl: typeof parsed.workerUrl === 'string' ? parsed.workerUrl : '',
      webClientId: typeof parsed.webClientId === 'string' ? parsed.webClientId : '',
      enabled: parsed.enabled === true,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      lastSyncAt: typeof parsed.lastSyncAt === 'number' ? parsed.lastSyncAt : null,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveMcpSyncSettings(next: McpSyncSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
}

export function normalizeWorkerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export interface SyncDailyRecord {
  date: string;
  steps?: number;
  sleepMinutes?: number;
  sleepDeepMinutes?: number;
  sleepRemMinutes?: number;
  sleepLightMinutes?: number;
  sleepScore?: number | null;
  recoveryScore?: number | null;
  strainScore?: number | null;
  rhrBpm?: number | null;
  hrvMs?: number | null;
  avgHeartRate?: number | null;
  respRateRpm?: number | null;
  spo2Avg?: number | null;
  stressScore?: number | null;
  calories?: number;
  foodKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  waterMl?: number | null;
  weightKg?: number | null;
}

export interface SyncPayload {
  records: SyncDailyRecord[];
  workouts: {
    workoutKey: string;
    date: string;
    startAt: string;
    type: string;
    durationMinutes: number;
    calories: number | null;
    avgBpm: number | null;
    maxBpm: number | null;
    distanceM: number | null;
  }[];
  meals: {
    mealKey: string;
    date: string;
    loggedAt: string;
    name: string;
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    source: string;
  }[];
}

/** Build the compact JSON payload sent to `POST /api/sync` on the Cloudflare health-mcp Worker. */
export function buildSyncPayload(data: AppData | null, days = 14): SyncPayload {
  const byDate = new Map<string, SyncDailyRecord>();
  const ensure = (date: string) => {
    let row = byDate.get(date);
    if (!row) {
      row = { date };
      byDate.set(date, row);
    }
    return row;
  };

  const today = startOfDay(new Date());
  const cutoffMs = today.getTime() - (days - 1) * DAY;
  for (let i = 0; i < days; i++) {
    const d = new Date(today.getTime() - i * DAY);
    const key = dayKey(d);
    const water = waterOn(d);
    if (water > 0) ensure(key).waterMl = water;
  }

  const metrics = data?.results ?? [];
  const dailySum = (id: string) => metrics.find((m) => m.id === id)?.daily ?? [];
  for (const pt of dailySum('steps')) {
    ensure(pt.date).steps = Math.round(pt.value);
  }
  for (const pt of dailySum('calories')) {
    ensure(pt.date).calories = Math.round(pt.value);
  }

  const latestVal = (id: string) => metrics.find((m) => m.id === id)?.latest?.value ?? null;
  const todayKey = dayKey(today);
  const todayRow = ensure(todayKey);
  const hrAvg = metrics.find((m) => m.id === 'heartRate')?.avg;
  if (hrAvg != null) todayRow.avgHeartRate = Math.round(hrAvg);
  const hrv = latestVal('heartRateVariability');
  if (hrv != null) todayRow.hrvMs = Math.round(hrv * 10) / 10;
  const rr = latestVal('respiratoryRate');
  if (rr != null) todayRow.respRateRpm = Math.round(rr * 10) / 10;

  if (data?.insights) {
    if (data.insights.sleep?.score != null) todayRow.sleepScore = Math.round(data.insights.sleep.score);
    if (data.insights.recovery?.score != null) todayRow.recoveryScore = Math.round(data.insights.recovery.score);
    if (data.insights.strain?.strain != null) todayRow.strainScore = Math.round(data.insights.strain.strain * 10) / 10;
    const tr = data.insights.trends;
    if (tr) {
      for (let i = 0; i < tr.days.length; i++) {
        const row = ensure(tr.days[i]);
        if (tr.resting[i] != null) row.rhrBpm = Math.round(tr.resting[i]!);
        if (tr.weight[i] != null) row.weightKg = Math.round(tr.weight[i]! * 10) / 10;
        if (tr.hrv[i] != null) row.hrvMs = Math.round(tr.hrv[i]! * 10) / 10;
        if (tr.breathing[i] != null) row.respRateRpm = Math.round(tr.breathing[i]! * 10) / 10;
        if (tr.spo2[i] != null) row.spo2Avg = Math.round(tr.spo2[i]! * 10) / 10;
        if (tr.sleep[i] != null && !row.sleepMinutes) row.sleepMinutes = Math.round(tr.sleep[i]!);
      }
    }
  }

  for (const night of data?.sleep ?? []) {
    const key = dayKey(night.end);
    const row = ensure(key);
    row.sleepMinutes = Math.round(night.asleepMinutes || night.totalMinutes || 0);
    row.sleepDeepMinutes = Math.round(night.stages?.deep ?? 0);
    row.sleepRemMinutes = Math.round(night.stages?.rem ?? 0);
    row.sleepLightMinutes = Math.round(night.stages?.light ?? 0);
  }

  if (data?.stress?.days) {
    for (const pt of data.stress.days) {
      ensure(pt.date).stressScore = Math.round(pt.score);
    }
  }
  if (data?.spo2?.days) {
    for (const pt of data.spo2.days) {
      ensure(pt.date).spo2Avg = Math.round(pt.avg * 10) / 10;
    }
  }

  const mealEntries = Food.inRange(cutoffMs, Date.now());
  const meals = mealEntries.slice(0, 200).map((e) => ({
    mealKey: `${e.at}|${e.name.slice(0, 32)}`,
    date: dayKey(new Date(e.at)),
    loggedAt: new Date(e.at).toISOString(),
    name: e.name,
    kcal: Math.round(e.kcal),
    proteinG: Math.round(e.protein * 10) / 10,
    carbsG: Math.round(e.carbs * 10) / 10,
    fatG: Math.round(e.fat * 10) / 10,
    source: e.source,
  }));

  const foodByDay = new Map<string, { kcal: number; p: number; c: number; f: number }>();
  for (const m of meals) {
    const cur = foodByDay.get(m.date) ?? { kcal: 0, p: 0, c: 0, f: 0 };
    cur.kcal += m.kcal;
    cur.p += m.proteinG;
    cur.c += m.carbsG;
    cur.f += m.fatG;
    foodByDay.set(m.date, cur);
  }
  for (const [date, t] of foodByDay) {
    const row = ensure(date);
    row.foodKcal = Math.round(t.kcal);
    row.proteinG = Math.round(t.p * 10) / 10;
    row.carbsG = Math.round(t.c * 10) / 10;
    row.fatG = Math.round(t.f * 10) / 10;
  }

  const workouts = (data?.workouts ?? []).slice(0, 100).map((w) => {
    const detail = data?.insights?.workouts.get(w.startDate);
    return {
      workoutKey: `${w.startDate}|${w.workoutType}`,
      date: dayKey(w.startDate),
      startAt: w.startDate,
      type: w.workoutType,
      durationMinutes: Math.round((w.duration ?? 0) / 60),
      calories: w.totalEnergyBurned != null ? Math.round(w.totalEnergyBurned) : null,
      avgBpm: detail?.avg != null ? Math.round(detail.avg) : null,
      maxBpm: detail?.maxHr != null ? Math.round(detail.maxHr) : null,
      distanceM: w.totalDistance != null ? Math.round(w.totalDistance) : null,
    };
  });

  const records = [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 90);
  return { records, workouts, meals };
}

export async function signInAndSyncMcp(data: AppData | null, workerUrl: string, webClientId: string): Promise<McpSyncSettings> {
  const cleanUrl = normalizeWorkerUrl(workerUrl);
  const cleanClient = webClientId.trim();
  if (!cleanUrl) throw new Error('Enter your Cloudflare Worker URL first.');
  if (!cleanClient) throw new Error('Enter your Google Web Client ID first.');

  if (!Capacitor.isNativePlatform()) {
    throw new Error('Google Sign-In sync runs in the Android app (Credential Manager). You can still save your Worker URL and copy your MCP link here.');
  }

  const auth = await NativeHealthSync.signIn({ webClientId: cleanClient });
  const payload = JSON.stringify(buildSyncPayload(data));
  const res = await NativeHealthSync.syncNow({
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    payload,
    idToken: auth.idToken,
  });
  await NativeHealthSync.schedulePeriodicSync({ enabled: true, workerUrl: cleanUrl, webClientId: cleanClient });

  const next: McpSyncSettings = {
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    enabled: true,
    email: res.email || auth.email,
    lastSyncAt: res.syncedAt || Date.now(),
  };
  saveMcpSyncSettings(next);
  return next;
}

export async function syncMcpNow(data: AppData | null, settings: McpSyncSettings): Promise<McpSyncSettings> {
  const cleanUrl = normalizeWorkerUrl(settings.workerUrl);
  const cleanClient = settings.webClientId.trim();
  if (!cleanUrl || !cleanClient) throw new Error('Save your Worker URL and Google Web Client ID first.');
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Background sync runs on the Android app.');
  }
  const payload = JSON.stringify(buildSyncPayload(data));
  const res = await NativeHealthSync.syncNow({
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    payload,
  });
  const next: McpSyncSettings = {
    ...settings,
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    email: res.email || settings.email,
    lastSyncAt: res.syncedAt || Date.now(),
  };
  saveMcpSyncSettings(next);
  return next;
}

export async function disconnectMcpSync(settings: McpSyncSettings): Promise<McpSyncSettings> {
  if (Capacitor.isNativePlatform()) {
    await NativeHealthSync.signOut().catch(() => undefined);
  }
  const next: McpSyncSettings = {
    ...settings,
    enabled: false,
    email: '',
    lastSyncAt: null,
  };
  saveMcpSyncSettings(next);
  return next;
}
