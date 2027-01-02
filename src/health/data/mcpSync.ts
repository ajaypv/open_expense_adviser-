import { Capacitor, registerPlugin } from '@capacitor/core';
import { DAY, dayKey, startOfDay } from '../core/util';
import { scans as bodyScans } from './bodyScan';
import { getLatestCbcReport } from './cbcParser';
import * as Food from './food';
import { calorieGoal, macroTargets, setCalorieGoal } from './goals';
import type { AppData } from './health';
import { scrubPii } from './piiScrubber';
import {
  activeMedications,
  activeNotes,
  addMedication,
  addNote,
  documents,
  healthNotes,
  intakeLog,
  logIntake,
  medications,
  removeMedication,
  removeNote,
  updateMedication,
  updateNote,
} from './records';
import type { RegionId } from './nutrients';
import { setStepGoal, stepGoal } from './walking';
import { addWater, removeWaterEvent, WATER_GOAL, waterEventsSince, waterOn } from './water';
import { logWeight, setWeightGoal, validKg, weightEntries, weightGoal } from './weight';

const SETTINGS_KEY = 'health.mcpSync.v1';
const IMPORTED_MEALS_KEY = 'health.mcpSync.importedMeals.v1';
const IMPORTED_WATER_KEY = 'health.mcpSync.importedWater.v1';
const IMPORTED_MEDS_KEY = 'health.mcpSync.importedMeds.v1';
const IMPORTED_CONDS_KEY = 'health.mcpSync.importedConds.v1';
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
  pulledWater: number;
  pulledMeds: number;
  pulledConds: number;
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
  signIn(options: { webClientId: string; workerUrl?: string }): Promise<{ idToken: string; hasSyncToken?: boolean; email: string; displayName: string }>;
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

function loadKeyMap(storageKey: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(storageKey);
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

function saveKeyMap(storageKey: string, map: Record<string, string>): void {
  try {
    const entries = Object.entries(map);
    const trimmed = entries.length > 600 ? Object.fromEntries(entries.slice(entries.length - 600)) : map;
    localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
}

function invertMap(map: Record<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [remoteKey, localId] of Object.entries(map)) {
    out.set(localId, remoteKey);
  }
  return out;
}

/** Detect generic lab-report interpretation footnotes mistakenly saved as active conditions. */
function isFootnoteCondition(title: string, notes?: string): boolean {
  const text = `${title} ${notes ?? ''}`.toLowerCase();
  if (/\(mentioned\)/.test(text)) return true;
  if (/mentioned in .*interpretation/.test(text)) return true;
  if (/vitamin d deficiency/.test(text) && /34\.75/.test(text)) return true;
  return false;
}

export interface SyncDailyRecord {
  date: string;
  steps?: number;
  sleepMinutes?: number;
  sleepDeepMinutes?: number;
  sleepRemMinutes?: number;
  sleepLightMinutes?: number;
  sleepAwakeMinutes?: number | null;
  sleepStartAt?: string | null;
  sleepEndAt?: string | null;
  sleepEfficiencyPct?: number | null;
  sleepConsistencyPct?: number | null;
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
    fiberG: number | null;
    addedSugarG: number | null;
    ultraProcessed: boolean | null;
    source: string;
  }[];
  waterEvents: {
    eventKey: string;
    date: string;
    loggedAt: string;
    ml: number;
    source: string;
  }[];
  medications: {
    medKey: string;
    name: string;
    kind: string;
    dose: string;
    times: string[];
    notes: string | null;
    addedAtMs: number;
    endedAtMs: number | null;
    source: string;
  }[];
  medicationIntakes: {
    intakeKey: string;
    medKey: string;
    medName: string | null;
    date: string;
    scheduledAtMs: number;
    loggedAtMs: number;
    status: string;
    source: string;
  }[];
  conditions: {
    condKey: string;
    kind: string;
    region: string | null;
    title: string;
    date: string;
    untilDate: string | null;
    status: string;
    notes: string | null;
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
  markers: { id?: string; name: string; value: number; unit: string; lo: number; hi: number; status: string }[];
}

function cleanText(raw: string | undefined): string {
  return raw ? scrubPii(raw).text.trim() : '';
}

/** Canonical ranges to repair stale localStorage lab entries where older parser wrote lo === hi. */
const RANGE_FIXES: Record<string, { lo: number | null; hi: number | null; label?: string }> = {
  'serum iron': { lo: 65, hi: 175 },
  tibc: { lo: 228, hi: 428 },
  uibc: { lo: 69, hi: 240 },
  'vitamin b12': { lo: 187, hi: 883 },
  hba1c: { lo: null, hi: 5.7, label: '< 5.7' },
  'non-hdl cholesterol': { lo: null, hi: 130, label: '< 130' },
  'ldl cholesterol': { lo: null, hi: 100, label: '< 100' },
  'vldl cholesterol': { lo: null, hi: 30, label: '< 30' },
  'chol / hdl ratio': { lo: 0, hi: 5.0 },
  'hdl / ldl ratio': { lo: 0.5, hi: 3.0 },
  'ldl / hdl ratio': { lo: 0, hi: 3.0 },
  'tsh (ultrasensitive)': { lo: 0.35, hi: 4.94 },
};

function sanitizeLabRange(name: string, value: number, rawLo: number | null, rawHi: number | null, rawStatus: string | null) {
  let lo = rawLo;
  let hi = rawHi;
  let refRange = lo !== null && hi !== null ? `${lo}-${hi}` : lo !== null ? `> ${lo}` : hi !== null ? `< ${hi}` : null;
  let status = rawStatus || null;

  if (lo !== null && hi !== null && lo >= hi) {
    const fix = RANGE_FIXES[name.toLowerCase().trim()];
    if (fix) {
      lo = fix.lo;
      hi = fix.hi;
      refRange = fix.label ?? (lo !== null && hi !== null ? `${lo}-${hi}` : hi !== null ? `< ${hi}` : null);
      if (hi !== null && value > hi) status = 'high';
      else if (lo !== null && value < lo) status = 'low';
      else status = 'optimal';
    } else {
      // One-sided upper bound fallback when unknown marker collided lo == hi
      lo = null;
      refRange = `< ${hi}`;
      status = value > hi ? 'high' : 'optimal';
    }
  }
  return { refLo: lo, refHi: hi, refRange, status };
}

function collectLabRecords(): SyncLabRecord[] {
  const out: SyncLabRecord[] = [];
  const seen = new Set<string>();
  const push = (rec: SyncLabRecord) => {
    if (seen.has(rec.recordKey)) return;
    seen.add(rec.recordKey);
    out.push(rec);
  };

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
            const fixed = sanitizeLabRange(
              m.name,
              Number(m.value),
              typeof m.lo === 'number' ? m.lo : null,
              typeof m.hi === 'number' ? m.hi : null,
              m.status || null,
            );
            push({
              recordKey: `panel:${p.code}:${m.name.toLowerCase().trim()}:${date ?? 'latest'}`,
              panelCode: p.code,
              panelName: cleanText(p.name) || p.code,
              date,
              markerName: m.name,
              value: String(m.value),
              unit: m.unit || null,
              refLo: fixed.refLo,
              refHi: fixed.refHi,
              refRange: fixed.refRange,
              status: fixed.status,
              source: 'vitals_panel',
            });
          }
        }
      }
    }
  } catch {
    /* ignore */
  }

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
  const realNotes = activeNotes().filter((n) => !isFootnoteCondition(n.title, n.notes));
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
    notes: realNotes.slice(0, 40).map((n) => ({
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
    const asleep = Math.round(night.asleepMinutes || night.totalMinutes || 0);
    row.sleepMinutes = asleep;
    row.sleepDeepMinutes = Math.round(night.stages?.deep ?? 0);
    row.sleepRemMinutes = Math.round(night.stages?.rem ?? 0);
    row.sleepLightMinutes = Math.round(night.stages?.light ?? 0);
    row.sleepAwakeMinutes = night.stages?.awake != null ? Math.round(night.stages.awake) : null;
    row.sleepStartAt = night.start;
    row.sleepEndAt = night.end;
    row.sleepEfficiencyPct =
      night.totalMinutes > 0 ? Math.round((asleep / night.totalMinutes) * 1000) / 10 : null;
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

  const mealKeyByLocalId = invertMap(loadKeyMap(IMPORTED_MEALS_KEY));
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
      fiberG: e.fiber ?? null,
      addedSugarG: e.addedSugar ?? null,
      ultraProcessed: e.ultraProcessed ?? null,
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

  const waterKeyByLocalId = invertMap(loadKeyMap(IMPORTED_WATER_KEY));
  const waterEvents = waterEventsSince(cutoffMs).slice(-250).map((e) => {
    const remoteKey = waterKeyByLocalId.get(e.id);
    return {
      eventKey: remoteKey ?? e.id,
      date: e.day,
      loggedAt: new Date(e.at).toISOString(),
      ml: Math.round(e.ml),
      source: remoteKey ? 'claude_mcp' : 'phone',
    };
  });

  const medKeyByLocalId = invertMap(loadKeyMap(IMPORTED_MEDS_KEY));
  const medList = medications().slice(0, 80).map((m) => {
    const remoteKey = medKeyByLocalId.get(m.id);
    return {
      medKey: remoteKey ?? `seed:${m.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`,
      name: cleanText(m.name) || m.name,
      kind: m.kind,
      dose: m.dose,
      times: m.times,
      notes: m.notes ? cleanText(m.notes) : null,
      addedAtMs: m.addedAt,
      endedAtMs: m.endedAt ?? null,
      source: remoteKey ? 'claude_mcp' : 'phone',
    };
  });

  const medNameById = new Map(medications().map((m) => [m.id, m.name]));
  const intakes = intakeLog()
    .filter((i) => i.loggedAt >= cutoffMs)
    .slice(-150)
    .map((i) => {
      const mKey = medKeyByLocalId.get(i.medId) ?? `seed:${(medNameById.get(i.medId) ?? i.medId).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`;
      return {
        intakeKey: `phone:intake:${mKey}:${i.at}`,
        medKey: mKey,
        medName: medNameById.get(i.medId) ?? null,
        date: dayKey(new Date(i.at)),
        scheduledAtMs: i.at,
        loggedAtMs: i.loggedAt,
        status: i.status,
        source: 'phone',
      };
    });

  const condKeyByLocalId = invertMap(loadKeyMap(IMPORTED_CONDS_KEY));
  const condList = healthNotes()
    .filter((n) => !isFootnoteCondition(n.title, n.notes))
    .slice(0, 80)
    .map((n) => {
      const remoteKey = condKeyByLocalId.get(n.id);
      return {
        condKey: remoteKey ?? `seed:${n.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`,
        kind: n.kind,
        region: n.region,
        title: cleanText(n.title) || n.title,
        date: dayKey(new Date(n.date)),
        untilDate: n.until ? dayKey(new Date(n.until)) : null,
        status: n.status,
        notes: n.notes ? cleanText(n.notes) : null,
        source: remoteKey ? 'claude_mcp' : 'phone',
      };
    });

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
  return {
    records,
    workouts,
    meals,
    waterEvents,
    medications: medList,
    medicationIntakes: intakes,
    conditions: condList,
    labs: collectLabRecords(),
    bodyScans: collectBodyScans(),
    profileContext: collectProfileContext(),
  };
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
    fiber_g?: number | null;
    added_sugar_g?: number | null;
    ultra_processed?: number | null;
    deleted?: number;
  }[];
  waterEvents?: {
    event_key: string;
    date: string;
    logged_at: string;
    ml: number;
    deleted?: number;
  }[];
  medications?: {
    med_key: string;
    name: string;
    kind: string;
    dose: string;
    times_json: string;
    notes: string | null;
    added_at_ms: number | null;
    ended_at_ms: number | null;
    deleted?: number;
  }[];
  medicationIntakes?: {
    intake_key: string;
    med_key: string;
    med_name: string | null;
    date: string;
    scheduled_at_ms: number;
    status: string;
  }[];
  conditions?: {
    cond_key: string;
    kind: string;
    region: string | null;
    title: string;
    date: string | null;
    until_date: string | null;
    status: string;
    notes: string | null;
    deleted?: number;
  }[];
  daily?: {
    date: string;
    water_ml: number | null;
    weight_kg: number | null;
    notes: string | null;
  }[];
  goals?: {
    calorieGoal?: number;
    stepGoal?: number;
    weightGoalKg?: number | null;
  } | null;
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
) {
  let pulledMeals = 0;
  let pulledWater = 0;
  let pulledMeds = 0;
  let pulledConds = 0;
  let updatedDays = 0;

  try {
    const res = await NativeHealthSync.pullNow({
      workerUrl,
      webClientId,
      since: since || undefined,
      idToken: idToken || undefined,
    });
    const parsed = JSON.parse(res.raw) as PullResponse;

    // 1) Meals (add / update / delete)
    const mealMap = loadKeyMap(IMPORTED_MEALS_KEY);
    let mealMapDirty = false;
    for (const m of parsed.meals ?? []) {
      if (!m?.meal_key) continue;
      const localId = mealMap[m.meal_key];
      if (m.deleted) {
        if (localId) {
          Food.removeFood(localId);
          delete mealMap[m.meal_key];
          mealMapDirty = true;
        }
        continue;
      }
      const atMs = Date.parse(m.logged_at) || parseLocalDate(m.date)?.getTime() || Date.now();
      const patch = {
        at: atMs,
        name: m.name,
        kcal: Math.round(m.kcal ?? 0),
        protein: Math.round((m.protein_g ?? 0) * 10) / 10,
        carbs: Math.round((m.carbs_g ?? 0) * 10) / 10,
        fat: Math.round((m.fat_g ?? 0) * 10) / 10,
        ...(m.fiber_g != null ? { fiber: m.fiber_g } : {}),
        ...(m.added_sugar_g != null ? { addedSugar: m.added_sugar_g } : {}),
        ...(m.ultra_processed != null ? { ultraProcessed: Boolean(m.ultra_processed) } : {}),
      };
      if (localId && Food.foodEntries().some((e) => e.id === localId)) {
        Food.updateFood(localId, patch);
      } else {
        const newId = Food.addFood({ ...patch, source: 'chat', confidence: 'mcp' });
        mealMap[m.meal_key] = newId;
        mealMapDirty = true;
        pulledMeals++;
      }
    }
    if (mealMapDirty) saveKeyMap(IMPORTED_MEALS_KEY, mealMap);

    // 2) Timestamped water events (add / delete)
    const waterMap = loadKeyMap(IMPORTED_WATER_KEY);
    let waterMapDirty = false;
    for (const w of parsed.waterEvents ?? []) {
      if (!w?.event_key) continue;
      const localId = waterMap[w.event_key];
      if (w.deleted) {
        if (localId) {
          removeWaterEvent(localId);
          delete waterMap[w.event_key];
          waterMapDirty = true;
        }
        continue;
      }
      if (!localId) {
        const d = parseLocalDate(w.date);
        if (!d) continue;
        const id = w.event_key;
        addWater(d, Math.round(w.ml ?? 0), {
          id,
          at: Date.parse(w.logged_at) || Date.now(),
          source: 'mcp',
          silent: true,
        });
        waterMap[w.event_key] = id;
        waterMapDirty = true;
        pulledWater++;
      }
    }
    if (waterMapDirty) saveKeyMap(IMPORTED_WATER_KEY, waterMap);

    // 3) Medications / prescriptions (add / update / end / delete)
    const medMap = loadKeyMap(IMPORTED_MEDS_KEY);
    let medMapDirty = false;
    for (const m of parsed.medications ?? []) {
      if (!m?.med_key) continue;
      const localId = medMap[m.med_key];
      if (m.deleted) {
        if (localId) {
          removeMedication(localId);
          delete medMap[m.med_key];
          medMapDirty = true;
        }
        continue;
      }
      let times: string[] = [];
      try {
        const t = JSON.parse(m.times_json || '[]');
        if (Array.isArray(t)) times = t.filter((x) => typeof x === 'string');
      } catch {
        times = [];
      }
      const existing =
        (localId ? medications().find((x) => x.id === localId) : undefined) ??
        medications().find((x) => x.name.toLowerCase() === m.name.toLowerCase());
      if (existing) {
        updateMedication(existing.id, {
          name: m.name,
          kind: m.kind === 'supplement' ? 'supplement' : 'medicine',
          dose: m.dose ?? '',
          times,
          notes: m.notes ?? undefined,
          endedAt: m.ended_at_ms ?? undefined,
        });
        if (!medMap[m.med_key]) {
          medMap[m.med_key] = existing.id;
          medMapDirty = true;
        }
      } else {
        const created = addMedication({
          name: m.name,
          kind: m.kind === 'supplement' ? 'supplement' : 'medicine',
          dose: m.dose ?? '',
          times,
          notes: m.notes ?? undefined,
          source: 'chat',
          addedAt: m.added_at_ms ?? Date.now(),
          endedAt: m.ended_at_ms ?? undefined,
        });
        medMap[m.med_key] = created.id;
        medMapDirty = true;
        pulledMeds++;
      }
    }
    if (medMapDirty) saveKeyMap(IMPORTED_MEDS_KEY, medMap);

    // 4) Medication intakes
    for (const i of parsed.medicationIntakes ?? []) {
      const localId =
        medMap[i.med_key] ??
        (i.med_name ? medications().find((m) => m.name.toLowerCase() === i.med_name!.toLowerCase())?.id : undefined);
      if (localId && (i.status === 'taken' || i.status === 'skipped')) {
        logIntake(localId, i.scheduled_at_ms, i.status);
      }
    }

    // 5) Conditions (add / update / resolve / delete)
    const condMap = loadKeyMap(IMPORTED_CONDS_KEY);
    let condMapDirty = false;
    for (const c of parsed.conditions ?? []) {
      if (!c?.cond_key) continue;
      const localId = condMap[c.cond_key];
      if (c.deleted) {
        if (localId) {
          removeNote(localId);
          delete condMap[c.cond_key];
          condMapDirty = true;
        }
        continue;
      }
      const existing =
        (localId ? healthNotes().find((x) => x.id === localId) : undefined) ??
        healthNotes().find((x) => x.title.toLowerCase() === c.title.toLowerCase());
      const dateMs = c.date ? parseLocalDate(c.date)?.getTime() ?? Date.now() : Date.now();
      const untilMs = c.until_date ? parseLocalDate(c.until_date)?.getTime() : undefined;
      if (existing) {
        updateNote(existing.id, {
          title: c.title,
          kind: c.kind === 'injury' || c.kind === 'hospital' ? c.kind : 'condition',
          region: (c.region as RegionId | null) ?? null,
          status: c.status === 'resolved' ? 'resolved' : 'active',
          until: untilMs,
          notes: c.notes ?? undefined,
        });
        if (!condMap[c.cond_key]) {
          condMap[c.cond_key] = existing.id;
          condMapDirty = true;
        }
      } else {
        const created = addNote({
          title: c.title,
          kind: c.kind === 'injury' || c.kind === 'hospital' ? c.kind : 'condition',
          region: (c.region as RegionId | null) ?? null,
          date: dateMs,
          until: untilMs,
          status: c.status === 'resolved' ? 'resolved' : 'active',
          notes: c.notes ?? undefined,
          source: 'chat',
        });
        condMap[c.cond_key] = created.id;
        condMapDirty = true;
        pulledConds++;
      }
    }
    if (condMapDirty) saveKeyMap(IMPORTED_CONDS_KEY, condMap);

    // 6) Daily weight fallback
    const existingWeights = new Map(weightEntries().map((w) => [w.day, w.kg]));
    for (const row of parsed.daily ?? []) {
      if (!row?.date) continue;
      if (typeof row.weight_kg === 'number' && validKg(row.weight_kg)) {
        const rounded = Math.round(row.weight_kg * 10) / 10;
        if (existingWeights.get(row.date) !== rounded) {
          logWeight(row.date, rounded);
          updatedDays++;
        }
      }
    }

    // 7) Goals updated via Claude
    if (parsed.goals) {
      if (typeof parsed.goals.calorieGoal === 'number' && parsed.goals.calorieGoal >= 800 && parsed.goals.calorieGoal <= 6000) {
        setCalorieGoal(parsed.goals.calorieGoal);
      }
      if (typeof parsed.goals.stepGoal === 'number' && parsed.goals.stepGoal >= 1000 && parsed.goals.stepGoal <= 50000) {
        setStepGoal(parsed.goals.stepGoal);
      }
      if (typeof parsed.goals.weightGoalKg === 'number' && validKg(parsed.goals.weightGoalKg)) {
        setWeightGoal(parsed.goals.weightGoalKg);
      }
    }

    return {
      pulledMeals,
      pulledWater,
      pulledMeds,
      pulledConds,
      updatedDays,
      pulledAt: typeof parsed.pulledAt === 'string' ? parsed.pulledAt : null,
    };
  } catch {
    return { pulledMeals: 0, pulledWater: 0, pulledMeds: 0, pulledConds: 0, updatedDays: 0, pulledAt: null };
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
  const auth = await NativeHealthSync.signIn({ webClientId: cleanClient, workerUrl: cleanUrl });
  const pulled = await pullAndApplyMcpUpdates(cleanUrl, cleanClient, prev.lastPullAt, auth.idToken);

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
    pulledWater: pulled.pulledWater,
    pulledMeds: pulled.pulledMeds,
    pulledConds: pulled.pulledConds,
    updatedDays: pulled.updatedDays,
    labsSynced: res.labs ?? payloadObj.labs.length,
    bodyScansSynced: res.bodyScans ?? payloadObj.bodyScans.length,
  };
}

let inFlight = false;

export async function syncMcpNow(data: AppData | null, settings: McpSyncSettings): Promise<McpSyncSummary> {
  const cleanUrl = normalizeWorkerUrl(settings.workerUrl);
  const cleanClient = settings.webClientId.trim();
  if (!cleanUrl || !cleanClient) throw new Error('Save your Worker URL and Google Web Client ID first.');
  if (!Capacitor.isNativePlatform()) throw new Error('Background sync runs on the Android app.');

  const pulled = await pullAndApplyMcpUpdates(cleanUrl, cleanClient, settings.lastPullAt);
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
    pulledWater: pulled.pulledWater,
    pulledMeds: pulled.pulledMeds,
    pulledConds: pulled.pulledConds,
    updatedDays: pulled.updatedDays,
    labsSynced: res.labs ?? payloadObj.labs.length,
    bodyScansSynced: res.bodyScans ?? payloadObj.bodyScans.length,
  };
}

/**
 * Silent two-way auto-sync triggered on app open/resume (throttled) and after logging food/water/meds/notes.
 * Never throws or shows intrusive errors.
 */
export async function autoSyncMcp(data: AppData | null, opts?: { minGapMs?: number }): Promise<void> {
  if (!Capacitor.isNativePlatform() || inFlight) return;
  const settings = loadMcpSyncSettings();
  if (!settings.enabled || !settings.workerUrl || !settings.webClientId) return;
  const minGap = opts?.minGapMs ?? 10 * 60_000;
  if (settings.lastSyncAt && Date.now() - settings.lastSyncAt < minGap) return;

  inFlight = true;
  try {
    await syncMcpNow(data, settings);
  } catch {
    // Silent retry next open/change or 6h WorkManager fallback.
  } finally {
    inFlight = false;
  }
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
