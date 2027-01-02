import { Capacitor, registerPlugin } from '@capacitor/core';
import { DAY, dayKey, startOfDay } from '../core/util';
import { scans as bodyScans } from './bodyScan';
import { getLatestCbcReport } from './cbcParser';
import * as Food from './food';
import { calorieGoal, macroTargets } from './goals';
import type { AppData } from './health';
import { scrubPii } from './piiScrubber';
import { activeMedications, activeNotes, documents } from './records';
import { stepGoal } from './walking';
import { addWater, WATER_GOAL, waterOn } from './water';
import { logWeight, validKg, weightEntries, weightGoal } from './weight';

const SETTINGS_KEY = 'health.mcpSync.v1';
const IMPORTED_MEALS_KEY = 'health.mcpSync.importedMeals.v1';
const LAB_PANELS_KEY = 'h2ai.vitals.labPanels.v3';

export interface McpSyncSettings {
  workerUrl: string;
  webClientId: string;
  enabled: boolean;
  email: string;
  lastSyncAt: number | null;
  lastPullAt?: string | null;
}

export interface McpSyncSummary {
  settings: McpSyncSettings;
  pulledMeals: number;
  updatedDays: number;
  labsSynced: number;
  bodyScansSynced: number;
}

const DEFAULT_SETTINGS: McpSyncSettings = {
  workerUrl: 'https://health-mcp.opendots.workers.dev',
  webClientId: '899269278702-h7fo3atllq63amfe0b1b2p8ne23ofae7.apps.googleusercontent.com',
  enabled: false,
  email: '',
  lastSyncAt: null,
  lastPullAt: null,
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
    labs?: number;
    bodyScans?: number;
    email: string;
    syncedAt: number;
  }>;
  pullNow(options: { workerUrl: string; webClientId: string; since?: string; idToken?: string }): Promise<{
    ok: boolean;
    raw: string;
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
      lastPullAt: typeof parsed.lastPullAt === 'string' ? parsed.lastPullAt : null,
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

function loadImportedMealMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(IMPORTED_MEALS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    /* ignore */
  }
  return {};
}

function saveImportedMealMap(map: Record<string, string>): void {
  try {
    const entries = Object.entries(map);
    const trimmed = entries.length > 500 ? Object.fromEntries(entries.slice(entries.length - 500)) : map;
    localStorage.setItem(IMPORTED_MEALS_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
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

export interface SyncLabRecord {
  recordKey: string;
  panelCode?: string | null;
  panelName?: string | null;
  date?: string | null;
  markerName: string;
  value: string;
  unit?: string | null;
  refLo?: number | null;
  refHi?: number | null;
  refRange?: string | null;
  status?: string | null;
  source?: string | null;
}

export interface SyncBodyScan {
  scanKey: string;
  date: string;
  atMs?: number | null;
  weightKg?: number | null;
  bmi?: number | null;
  bodyFatPct?: number | null;
  muscleRatePct?: number | null;
  bodyWaterPct?: number | null;
  boneMassKg?: number | null;
  bmrKcal?: number | null;
  metabolicAge?: number | null;
  visceralFat?: number | null;
  subcutaneousFatPct?: number | null;
  proteinMassKg?: number | null;
  muscleMassKg?: number | null;
  fatFreeWeightKg?: number | null;
  skeletalMuscleMassKg?: number | null;
  idealWeightKg?: number | null;
  waterWeightKg?: number | null;
  fatMassKg?: number | null;
  bodyScore?: number | null;
  obesityLevel?: string | null;
  obesityGrade?: string | null;
  labelsJson?: string | null;
  aboutJson?: string | null;
}

export interface SyncProfileContext {
  goals: {
    calorieGoal: number;
    proteinGoalG: number;
    carbsGoalG: number;
    fatGoalG: number;
    stepGoal: number;
    waterGoalMl: number;
    weightGoalKg: number | null;
  };
  medications: {
    name: string;
    kind: string;
    dose: string;
    times: string[];
    notes?: string;
  }[];
  notes: {
    kind: string;
    region: string | null;
    title: string;
    date: string;
    status: string;
    notes?: string;
  }[];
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
  labs: SyncLabRecord[];
  bodyScans: SyncBodyScan[];
  profileContext: SyncProfileContext;
}

interface StoredPanel {
  code: string;
  name: string;
  status: string;
  date?: string;
  markers: { name: string; value: number; unit: string; lo: number; hi: number; status: string }[];
}

function cleanText(raw: string | undefined): string {
  return raw ? scrubPii(raw).text.trim() : '';
}

function collectLabRecords(): SyncLabRecord[] {
  const out: SyncLabRecord[] = [];
  const seen = new Set<string>();
  const push = (rec: SyncLabRecord) => {
    if (seen.has(rec.recordKey)) return;
    seen.add(rec.recordKey);
    out.push(rec);
  };

  // 1) Structured Vitals lab panels (all markers, both optimal & flagged).
  try {
    const raw = localStorage.getItem(LAB_PANELS_KEY);
    if (raw) {
      const panels = JSON.parse(raw) as StoredPanel[];
      if (Array.isArray(panels)) {
        for (const p of panels) {
          if (!p || !Array.isArray(p.markers)) continue;
          const date = typeof p.date === 'string' ? p.date : null;
          for (const m of p.markers) {
            if (!m || typeof m.name !== 'string' || m.value === undefined) continue;
            const refRange =
              typeof m.lo === 'number' && typeof m.hi === 'number' ? `${m.lo}-${m.hi}` : null;
            push({
              recordKey: `panel:${p.code}:${m.name.toLowerCase().trim()}:${date ?? 'latest'}`,
              panelCode: p.code,
              panelName: cleanText(p.name) || p.code,
              date,
              markerName: m.name,
              value: String(m.value),
              unit: m.unit || null,
              refLo: typeof m.lo === 'number' ? m.lo : null,
              refHi: typeof m.hi === 'number' ? m.hi : null,
              refRange,
              status: m.status || null,
              source: 'vitals_panel',
            });
          }
        }
      }
    }
  } catch {
    /* ignore storage errors */
  }

  // 2) Latest on-device parsed CBC PDF report (de-identified: no patient/lab name sent).
  const cbc = getLatestCbcReport();
  if (cbc && cbc.markerCount > 0) {
    const cbcDate = cbc.reportDate || dayKey(new Date(cbc.parsedAt));
    for (const [id, m] of Object.entries(cbc.markers)) {
      if (!m) continue;
      const status = m.flagged
        ? m.hi !== undefined && m.value > m.hi
          ? 'high'
          : m.lo !== undefined && m.value < m.lo
            ? 'low'
            : 'flagged'
        : 'optimal';
      push({
        recordKey: `cbc:${cbcDate}:${id}`,
        panelCode: 'CBC',
        panelName: 'Complete Blood Count (PDF)',
        date: cbcDate,
        markerName: id.toUpperCase(),
        value: String(m.value),
        unit: m.unit || null,
        refLo: m.lo ?? null,
        refHi: m.hi ?? null,
        refRange: m.lo !== undefined && m.hi !== undefined ? `${m.lo}-${m.hi}` : null,
        status,
        source: 'cbc_pdf',
      });
    }
  }

  // 3) User-verified lab findings from uploaded medical documents.
  for (const doc of documents()) {
    if (!doc.findings?.length) continue;
    const d = doc.date || dayKey(new Date(doc.addedAt));
    const panelName = cleanText(doc.title || doc.name) || 'Medical Document';
    for (const f of doc.findings) {
      push({
        recordKey: `doc:${doc.id}:${f.name.toLowerCase().trim()}`,
        panelCode: (doc.kind || 'DOC').toUpperCase(),
        panelName,
        date: d,
        markerName: cleanText(f.name) || f.name,
        value: f.value,
        unit: f.unit || null,
        refLo: null,
        refHi: null,
        refRange: f.range || null,
        status: f.flag || 'recorded',
        source: 'document',
      });
    }
  }

  return out.slice(0, 300);
}

function collectBodyScans(): SyncBodyScan[] {
  return bodyScans()
    .slice(0, 50)
    .map((s) => ({
      scanKey: s.id,
      date: s.day,
      atMs: s.at,
      weightKg: s.values.weight ?? null,
      bmi: s.values.bmi ?? null,
      bodyFatPct: s.values.bodyFat ?? null,
      muscleRatePct: s.values.muscleRate ?? null,
      bodyWaterPct: s.values.bodyWater ?? null,
      boneMassKg: s.values.boneMass ?? null,
      bmrKcal: s.values.bmr ?? null,
      metabolicAge: s.values.metabolicAge ?? null,
      visceralFat: s.values.visceralFat ?? null,
      subcutaneousFatPct: s.values.subcutaneousFat ?? null,
      proteinMassKg: s.values.proteinMass ?? null,
      muscleMassKg: s.values.muscleMass ?? null,
      fatFreeWeightKg: s.values.fatFreeWeight ?? null,
      skeletalMuscleMassKg: s.values.skeletalMuscleMass ?? null,
      idealWeightKg: s.values.idealWeight ?? null,
      waterWeightKg: s.values.waterWeight ?? null,
      fatMassKg: s.values.fatMass ?? null,
      bodyScore: s.values.bodyScore ?? null,
      obesityLevel: s.obesityLevel ?? null,
      obesityGrade: s.obesityGrade ?? null,
      labelsJson: s.labels ? JSON.stringify(s.labels) : null,
      aboutJson: s.about ? JSON.stringify(s.about) : null,
    }));
}

function collectProfileContext(): SyncProfileContext {
  const kcal = calorieGoal();
  const macros = macroTargets(kcal);
  return {
    goals: {
      calorieGoal: kcal,
      proteinGoalG: macros.protein,
      carbsGoalG: macros.carbs,
      fatGoalG: macros.fat,
      stepGoal: stepGoal(),
      waterGoalMl: WATER_GOAL,
      weightGoalKg: weightGoal(),
    },
    medications: activeMedications().slice(0, 40).map((m) => ({
      name: cleanText(m.name) || m.name,
      kind: m.kind,
      dose: m.dose,
      times: m.times,
      ...(m.notes ? { notes: cleanText(m.notes) } : {}),
    })),
    notes: activeNotes().slice(0, 40).map((n) => ({
      kind: n.kind,
      region: n.region,
      title: cleanText(n.title) || n.title,
      date: dayKey(new Date(n.date)),
      status: n.status,
      ...(n.notes ? { notes: cleanText(n.notes) } : {}),
    })),
  };
}

/** Build the full JSON payload sent to `POST /api/sync` on the Cloudflare health-mcp Worker. */
export function buildSyncPayload(data: AppData | null, days = 30): SyncPayload {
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

  for (const w of weightEntries()) {
    if (w.day >= dayKey(new Date(cutoffMs))) {
      ensure(w.day).weightKg = w.kg;
    }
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
        if (tr.weight[i] != null && row.weightKg == null) row.weightKg = Math.round(tr.weight[i]! * 10) / 10;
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

  // Reverse lookup so meals originally pulled from Claude/ChatGPT keep their original meal_key in D1.
  const importedMap = loadImportedMealMap();
  const mealKeyByLocalId = new Map<string, string>();
  for (const [mealKey, localId] of Object.entries(importedMap)) {
    mealKeyByLocalId.set(localId, mealKey);
  }

  const mealEntries = Food.inRange(cutoffMs, Date.now());
  const meals = mealEntries.slice(0, 250).map((e) => {
    const remoteKey = mealKeyByLocalId.get(e.id);
    return {
      mealKey: remoteKey ?? `${e.at}|${e.name.slice(0, 32)}`,
      date: dayKey(new Date(e.at)),
      loggedAt: new Date(e.at).toISOString(),
      name: e.name,
      kcal: Math.round(e.kcal),
      proteinG: Math.round(e.protein * 10) / 10,
      carbsG: Math.round(e.carbs * 10) / 10,
      fatG: Math.round(e.fat * 10) / 10,
      source: remoteKey ? 'claude_mcp' : e.source,
    };
  });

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
  const labs = collectLabRecords();
  const scans = collectBodyScans();
  const profileContext = collectProfileContext();

  return { records, workouts, meals, labs, bodyScans: scans, profileContext };
}

interface PullResponse {
  ok?: boolean;
  pulledAt?: string;
  meals?: {
    meal_key: string;
    date: string;
    logged_at: string;
    name: string;
    kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    source: string;
  }[];
  daily?: {
    date: string;
    water_ml: number | null;
    weight_kg: number | null;
    notes: string | null;
  }[];
}

function parseLocalDate(dateKey: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

async function pullAndApplyMcpUpdates(
  workerUrl: string,
  webClientId: string,
  since: string | null | undefined,
  idToken?: string,
): Promise<{ pulledMeals: number; updatedDays: number; pulledAt: string | null }> {
  try {
    const res = await NativeHealthSync.pullNow({
      workerUrl,
      webClientId,
      since: since || undefined,
      idToken: idToken || undefined,
    });
    const parsed = JSON.parse(res.raw) as PullResponse;
    const importedMap = loadImportedMealMap();
    let pulledMeals = 0;

    for (const m of parsed.meals ?? []) {
      if (!m?.meal_key || importedMap[m.meal_key]) continue;
      const atMs = Date.parse(m.logged_at) || parseLocalDate(m.date)?.getTime() || Date.now();
      const localId = Food.addFood({
        at: atMs,
        name: m.name,
        kcal: Math.round(m.kcal ?? 0),
        protein: Math.round((m.protein_g ?? 0) * 10) / 10,
        carbs: Math.round((m.carbs_g ?? 0) * 10) / 10,
        fat: Math.round((m.fat_g ?? 0) * 10) / 10,
        source: 'chat',
        confidence: 'mcp',
      });
      importedMap[m.meal_key] = localId;
      pulledMeals++;
    }
    if (pulledMeals > 0) saveImportedMealMap(importedMap);

    let updatedDays = 0;
    const existingWeights = new Map(weightEntries().map((w) => [w.day, w.kg]));
    for (const row of parsed.daily ?? []) {
      if (!row?.date) continue;
      const d = parseLocalDate(row.date);
      if (!d) continue;
      let touched = false;
      if (typeof row.water_ml === 'number' && row.water_ml > 0) {
        const cur = waterOn(d);
        if (row.water_ml !== cur) {
          addWater(d, row.water_ml - cur);
          touched = true;
        }
      }
      if (typeof row.weight_kg === 'number' && validKg(row.weight_kg)) {
        const rounded = Math.round(row.weight_kg * 10) / 10;
        if (existingWeights.get(row.date) !== rounded) {
          logWeight(row.date, rounded);
          touched = true;
        }
      }
      if (touched) updatedDays++;
    }

    return {
      pulledMeals,
      updatedDays,
      pulledAt: typeof parsed.pulledAt === 'string' ? parsed.pulledAt : null,
    };
  } catch {
    // Do not block push sync if Worker is still on v1 (no /api/pull yet) or offline blip occurs.
    return { pulledMeals: 0, updatedDays: 0, pulledAt: null };
  }
}

export async function signInAndSyncMcp(data: AppData | null, workerUrl: string, webClientId: string): Promise<McpSyncSummary> {
  const cleanUrl = normalizeWorkerUrl(workerUrl);
  const cleanClient = webClientId.trim();
  if (!cleanUrl) throw new Error('Enter your Cloudflare Worker URL first.');
  if (!cleanClient) throw new Error('Enter your Google Web Client ID first.');

  if (!Capacitor.isNativePlatform()) {
    throw new Error('Google Sign-In sync runs in the Android app (Credential Manager). You can still save your Worker URL and copy your MCP link here.');
  }

  const prev = loadMcpSyncSettings();
  const auth = await NativeHealthSync.signIn({ webClientId: cleanClient });

  // 1) Pull any meals / water / weight written by Claude or ChatGPT first.
  const pulled = await pullAndApplyMcpUpdates(cleanUrl, cleanClient, prev.lastPullAt, auth.idToken);

  // 2) Push full health snapshot (daily vitals, workouts, meals, labs, body scans, goals/meds/notes).
  const payloadObj = buildSyncPayload(data);
  const res = await NativeHealthSync.syncNow({
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    payload: JSON.stringify(payloadObj),
    idToken: auth.idToken,
  });
  await NativeHealthSync.schedulePeriodicSync({ enabled: true, workerUrl: cleanUrl, webClientId: cleanClient });

  const next: McpSyncSettings = {
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    enabled: true,
    email: res.email || auth.email,
    lastSyncAt: res.syncedAt || Date.now(),
    lastPullAt: pulled.pulledAt ?? prev.lastPullAt ?? null,
  };
  saveMcpSyncSettings(next);
  return {
    settings: next,
    pulledMeals: pulled.pulledMeals,
    updatedDays: pulled.updatedDays,
    labsSynced: res.labs ?? payloadObj.labs.length,
    bodyScansSynced: res.bodyScans ?? payloadObj.bodyScans.length,
  };
}

export async function syncMcpNow(data: AppData | null, settings: McpSyncSettings): Promise<McpSyncSummary> {
  const cleanUrl = normalizeWorkerUrl(settings.workerUrl);
  const cleanClient = settings.webClientId.trim();
  if (!cleanUrl || !cleanClient) throw new Error('Save your Worker URL and Google Web Client ID first.');
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Background sync runs on the Android app.');
  }

  // 1) Pull Claude/ChatGPT MCP writes down into local stores first.
  const pulled = await pullAndApplyMcpUpdates(cleanUrl, cleanClient, settings.lastPullAt);

  // 2) Push full snapshot up to Cloudflare D1.
  const payloadObj = buildSyncPayload(data);
  const res = await NativeHealthSync.syncNow({
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    payload: JSON.stringify(payloadObj),
  });
  const next: McpSyncSettings = {
    ...settings,
    workerUrl: cleanUrl,
    webClientId: cleanClient,
    email: res.email || settings.email,
    lastSyncAt: res.syncedAt || Date.now(),
    lastPullAt: pulled.pulledAt ?? settings.lastPullAt ?? null,
  };
  saveMcpSyncSettings(next);
  return {
    settings: next,
    pulledMeals: pulled.pulledMeals,
    updatedDays: pulled.updatedDays,
    labsSynced: res.labs ?? payloadObj.labs.length,
    bodyScansSynced: res.bodyScans ?? payloadObj.bodyScans.length,
  };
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
    lastPullAt: null,
  };
  saveMcpSyncSettings(next);
  return next;
}
