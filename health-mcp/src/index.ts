import OAuthProvider, { type OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler, getMcpAuthContext } from "agents/mcp/server";
import { z } from "zod";

export interface Env {
  DB: D1Database;
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
  GOOGLE_WEB_CLIENT_ID: string;
}

interface AuthProps {
  userId: string;
  email: string;
}

interface DailyRecordInput {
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
  notes?: string | null;
}

interface WorkoutInput {
  workoutKey?: string;
  date: string;
  startAt: string;
  type: string;
  durationMinutes?: number;
  calories?: number | null;
  avgBpm?: number | null;
  maxBpm?: number | null;
  distanceM?: number | null;
}

interface MealInput {
  mealKey?: string;
  date: string;
  loggedAt: string;
  name: string;
  kcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number | null;
  addedSugarG?: number | null;
  ultraProcessed?: boolean | null;
  source?: string | null;
  deleted?: boolean;
}

interface WaterEventInput {
  eventKey: string;
  date: string;
  loggedAt: string;
  ml: number;
  source?: string | null;
  deleted?: boolean;
}

interface MedicationInput {
  medKey: string;
  name: string;
  kind?: string;
  dose?: string;
  times?: string[];
  notes?: string | null;
  addedAtMs?: number | null;
  endedAtMs?: number | null;
  source?: string | null;
  deleted?: boolean;
}

interface MedicationIntakeInput {
  intakeKey: string;
  medKey: string;
  medName?: string | null;
  date: string;
  scheduledAtMs: number;
  loggedAtMs: number;
  status: string;
  source?: string | null;
}

interface ConditionInput {
  condKey: string;
  kind?: string;
  region?: string | null;
  title: string;
  date?: string | null;
  untilDate?: string | null;
  status?: string;
  notes?: string | null;
  source?: string | null;
  deleted?: boolean;
}

interface LabRecordInput {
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

interface BodyScanInput {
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

interface ProfileContextInput {
  goals?: Record<string, unknown>;
  medications?: unknown[];
  notes?: unknown[];
}

const VALID_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const DEFAULT_TZ_OFFSET_MIN = 330; // IST (+05:30) default for local meal-time readability

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function todayDateKey(tzOffsetMin = DEFAULT_TZ_OFFSET_MIN): string {
  return new Date(Date.now() + tzOffsetMin * 60_000).toISOString().slice(0, 10);
}

function dateDaysAgo(days: number, tzOffsetMin = DEFAULT_TZ_OFFSET_MIN): string {
  return new Date(Date.now() + tzOffsetMin * 60_000 - days * 86_400_000).toISOString().slice(0, 10);
}

function localTimeLabel(iso: string, tzOffsetMin = DEFAULT_TZ_OFFSET_MIN): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + tzOffsetMin * 60_000).toISOString().slice(11, 16);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function jsonOut(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  };
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function avgOf(values: (number | null | undefined)[]): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  if (!valid.length) return null;
  return round1(valid.reduce((a, b) => a + b, 0) / valid.length);
}

function annotateMealTiming(
  meals: {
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
    source: string | null;
  }[],
  tzOffsetMin = DEFAULT_TZ_OFFSET_MIN,
) {
  const asc = [...meals].sort((a, b) => Date.parse(a.logged_at) - Date.parse(b.logged_at));
  const byDay = new Map<string, typeof asc>();
  for (const m of asc) {
    const arr = byDay.get(m.date) ?? [];
    arr.push(m);
    byDay.set(m.date, arr);
  }

  let prevMs: number | null = null;
  const annotated = asc.map((m) => {
    const ms = Date.parse(m.logged_at);
    const gapMin = prevMs !== null && Number.isFinite(ms) ? Math.round((ms - prevMs) / 60_000) : null;
    const isOvernightGap = gapMin !== null && gapMin >= 420;
    if (Number.isFinite(ms)) prevMs = ms;
    return {
      ...m,
      local_time: localTimeLabel(m.logged_at, tzOffsetMin),
      gap_since_prev_min: gapMin,
      gap_since_prev_hrs: gapMin !== null ? round1(gapMin / 60) : null,
      overnight_fast_before: isOvernightGap,
    };
  });

  const daySummaries = [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, list]) => {
      const firstMs = Date.parse(list[0].logged_at);
      const lastMs = Date.parse(list[list.length - 1].logged_at);
      const windowHrs =
        list.length >= 2 && Number.isFinite(firstMs) && Number.isFinite(lastMs)
          ? round1((lastMs - firstMs) / 3_600_000)
          : null;
      return {
        date,
        meal_count: list.length,
        total_kcal: Math.round(list.reduce((s, x) => s + (x.kcal || 0), 0)),
        protein_g: round1(list.reduce((s, x) => s + (x.protein_g || 0), 0)),
        carbs_g: round1(list.reduce((s, x) => s + (x.carbs_g || 0), 0)),
        fat_g: round1(list.reduce((s, x) => s + (x.fat_g || 0), 0)),
        fiber_g: list.some((x) => x.fiber_g != null)
          ? round1(list.reduce((s, x) => s + (x.fiber_g || 0), 0))
          : null,
        first_meal_local: localTimeLabel(list[0].logged_at, tzOffsetMin),
        last_meal_local: localTimeLabel(list[list.length - 1].logged_at, tzOffsetMin),
        eating_window_hrs: windowHrs,
      };
    });

  return { meals: annotated.reverse(), daySummaries };
}

async function verifyGoogleIdToken(
  idToken: string,
  expectedClientId: string,
): Promise<AuthProps | null> {
  if (!idToken || !expectedClientId) return null;
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!res.ok) return null;
    const claims = (await res.json()) as Record<string, string | undefined>;
    if (claims.aud !== expectedClientId) return null;
    if (!claims.iss || !VALID_ISSUERS.has(claims.iss)) return null;
    if (claims.email_verified !== "true") return null;
    const exp = Number(claims.exp ?? 0);
    if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) return null;
    if (!claims.sub || !claims.email) return null;
    return { userId: claims.sub, email: claims.email };
  } catch {
    return null;
  }
}

const SYNC_TOKEN_PREFIX = "alf_sync_";

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateSyncToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return SYNC_TOKEN_PREFIX + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Accepts either a long-lived revocable Alifebook sync token (`alf_sync_...`)
 * for popup-free / locked-screen background sync, or a Google ID token.
 */
async function verifySyncAuth(request: Request, env: Env): Promise<AuthProps | null> {
  const authHeader = request.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  if (token.startsWith(SYNC_TOKEN_PREFIX)) {
    const hash = await sha256Hex(token);
    const row = await env.DB.prepare(
      `SELECT user_id, email FROM sync_tokens WHERE token_hash = ? AND revoked_at IS NULL LIMIT 1`,
    )
      .bind(hash)
      .first<{ user_id: string; email: string }>();
    if (!row) return null;
    await env.DB.prepare(
      `UPDATE sync_tokens SET last_used_at = CURRENT_TIMESTAMP WHERE token_hash = ?`,
    )
      .bind(hash)
      .run()
      .catch(() => {});
    return { userId: row.user_id, email: row.email };
  }

  return verifyGoogleIdToken(token, env.GOOGLE_WEB_CLIENT_ID);
}

function requireUserId(): string {
  const auth = getMcpAuthContext();
  const userId = (auth?.props as Partial<AuthProps> | undefined)?.userId;
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

async function recalcDailyFoodTotals(db: D1Database, userId: string, date: string) {
  const agg = await db
    .prepare(
      `SELECT COALESCE(SUM(kcal), 0) AS kcal,
              COALESCE(SUM(protein_g), 0) AS protein,
              COALESCE(SUM(carbs_g), 0) AS carbs,
              COALESCE(SUM(fat_g), 0) AS fat
       FROM meals
       WHERE user_id = ? AND date = ? AND COALESCE(deleted, 0) = 0`,
    )
    .bind(userId, date)
    .first<{ kcal: number; protein: number; carbs: number; fat: number }>();

  await db
    .prepare(
      `INSERT INTO daily_health (user_id, date, food_kcal, protein_g, carbs_g, fat_g, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id, date) DO UPDATE SET
         food_kcal = excluded.food_kcal,
         protein_g = excluded.protein_g,
         carbs_g = excluded.carbs_g,
         fat_g = excluded.fat_g,
         updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(
      userId,
      date,
      Math.round(agg?.kcal ?? 0),
      round1(agg?.protein ?? 0),
      round1(agg?.carbs ?? 0),
      round1(agg?.fat ?? 0),
    )
    .run();
}

async function recalcDailyWaterTotal(db: D1Database, userId: string, date: string) {
  const agg = await db
    .prepare(
      `SELECT COALESCE(SUM(ml), 0) AS total_ml
       FROM water_events
       WHERE user_id = ? AND date = ? AND COALESCE(deleted, 0) = 0`,
    )
    .bind(userId, date)
    .first<{ total_ml: number }>();

  const total = Math.max(0, Math.round(agg?.total_ml ?? 0));
  await db
    .prepare(
      `INSERT INTO daily_health (user_id, date, water_ml, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id, date) DO UPDATE SET
         water_ml = excluded.water_ml,
         updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(userId, date, total)
    .run();
  return total;
}

function createHealthMcpServer(env: Env): McpServer {
  const server = new McpServer({
    name: "Alifebook Health",
    version: "3.0.0",
  });

  // =========================================================================
  // 7 CONSOLIDATED READ TOOLS (Rich pre-computed JSON, minimal token overhead)
  // =========================================================================

  server.registerTool(
    "get_daily_brief",
    {
      title: "Get Daily Brief",
      description:
        "One-call full snapshot for a day (default today): daily vitals, sleep, steps, kcal/macros vs goal & remaining, water total + timestamped drinks, meals with local timestamps & gaps, active medications + doses logged today, active conditions, and latest body metrics.",
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD (defaults to today)"),
        tz_offset_min: z.number().int().min(-720).max(840).default(DEFAULT_TZ_OFFSET_MIN).describe("Local timezone offset in minutes (default 330 for IST)"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ date, tz_offset_min }) => {
      const userId = requireUserId();
      const d = date ?? todayDateKey(tz_offset_min);

      const [dailyRow, mealsRes, waterRes, medsRes, intakesRes, condsRes, profileRow, scanRow] =
        await Promise.all([
          env.DB.prepare(`SELECT * FROM daily_health WHERE user_id = ? AND date = ?`)
            .bind(userId, d)
            .first<Record<string, unknown>>(),
          env.DB.prepare(
            `SELECT meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, added_sugar_g, ultra_processed, source
             FROM meals WHERE user_id = ? AND date = ? AND COALESCE(deleted, 0) = 0 ORDER BY logged_at ASC`,
          )
            .bind(userId, d)
            .all<any>(),
          env.DB.prepare(
            `SELECT event_key, logged_at, ml, source FROM water_events
             WHERE user_id = ? AND date = ? AND COALESCE(deleted, 0) = 0 ORDER BY logged_at ASC`,
          )
            .bind(userId, d)
            .all<any>(),
          env.DB.prepare(
            `SELECT med_key, name, kind, dose, times_json, notes FROM medications
             WHERE user_id = ? AND COALESCE(deleted, 0) = 0 AND ended_at_ms IS NULL ORDER BY name ASC`,
          )
            .bind(userId)
            .all<any>(),
          env.DB.prepare(
            `SELECT intake_key, med_key, med_name, scheduled_at_ms, logged_at_ms, status
             FROM medication_intakes WHERE user_id = ? AND date = ? ORDER BY logged_at_ms ASC`,
          )
            .bind(userId, d)
            .all<any>(),
          env.DB.prepare(
            `SELECT cond_key, kind, region, title, status, date, notes FROM conditions
             WHERE user_id = ? AND COALESCE(deleted, 0) = 0 AND status = 'active' ORDER BY date DESC`,
          )
            .bind(userId)
            .all<any>(),
          env.DB.prepare(`SELECT goals_json FROM user_profile_context WHERE user_id = ?`)
            .bind(userId)
            .first<{ goals_json: string | null }>(),
          env.DB.prepare(
            `SELECT date, weight_kg, bmi, body_fat_pct, visceral_fat, skeletal_muscle_mass_kg, body_score
             FROM body_scans WHERE user_id = ? ORDER BY date DESC, at_ms DESC LIMIT 1`,
          )
            .bind(userId)
            .first<Record<string, unknown>>(),
        ]);

      const goals = parseJsonSafe<Record<string, number | null>>(profileRow?.goals_json, {});
      const timing = annotateMealTiming(mealsRes.results ?? [], tz_offset_min);
      const dayTotals = timing.daySummaries[0] ?? {
        total_kcal: Number(dailyRow?.food_kcal ?? 0),
        protein_g: Number(dailyRow?.protein_g ?? 0),
        carbs_g: Number(dailyRow?.carbs_g ?? 0),
        fat_g: Number(dailyRow?.fat_g ?? 0),
      };
      const waterEvents = (waterRes.results ?? []).map((w) => ({
        ...w,
        local_time: localTimeLabel(w.logged_at, tz_offset_min),
      }));
      const waterTotal =
        waterEvents.length > 0
          ? waterEvents.reduce((s, x) => s + (x.ml || 0), 0)
          : Number(dailyRow?.water_ml ?? 0);

      const remaining = {
        kcal: typeof goals.calorieGoal === "number" ? Math.round(goals.calorieGoal - dayTotals.total_kcal) : null,
        protein_g: typeof goals.proteinGoalG === "number" ? round1(goals.proteinGoalG - dayTotals.protein_g) : null,
        water_ml: typeof goals.waterGoalMl === "number" ? Math.round(goals.waterGoalMl - waterTotal) : null,
        steps:
          typeof goals.stepGoal === "number" && typeof dailyRow?.steps === "number"
            ? Math.round(goals.stepGoal - Number(dailyRow.steps))
            : null,
      };

      return jsonOut({
        date: d,
        dailyMetrics: dailyRow ?? null,
        goals,
        remaining,
        nutrition: { ...dayTotals, meals: timing.meals },
        hydration: { total_ml: waterTotal, goal_ml: goals.waterGoalMl ?? null, events: waterEvents },
        medications: (medsRes.results ?? []).map((m) => ({
          ...m,
          times: parseJsonSafe<string[]>(m.times_json, []),
        })),
        medicationIntakesToday: intakesRes.results ?? [],
        activeConditions: condsRes.results ?? [],
        latestBodyScan: scanRow ?? null,
      });
    },
  );

  server.registerTool(
    "get_sleep_report",
    {
      title: "Get Sleep Report",
      description:
        "Detailed night-by-night sleep analysis: bedtime/wake time, total, deep/REM/light/awake (minutes & percentages), efficiency, consistency, score, overnight RHR/HRV/SpO2/breathing, plus baseline averages and gap flags.",
      inputSchema: {
        days: z.number().int().min(1).max(90).default(14).describe("Number of recent nights"),
        tz_offset_min: z.number().int().min(-720).max(840).default(DEFAULT_TZ_OFFSET_MIN),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days, tz_offset_min }) => {
      const userId = requireUserId();
      const { results } = await env.DB.prepare(
        `SELECT date, sleep_minutes, sleep_deep_minutes, sleep_rem_minutes, sleep_light_minutes,
                sleep_awake_minutes, sleep_start_at, sleep_end_at, sleep_efficiency_pct,
                sleep_consistency_pct, sleep_score, rhr_bpm, hrv_ms, resp_rate_rpm, spo2_avg
         FROM daily_health
         WHERE user_id = ? AND sleep_minutes > 0
         ORDER BY date DESC
         LIMIT ?`,
      )
        .bind(userId, days)
        .all<Record<string, any>>();

      const nights: Record<string, any>[] = (results ?? []).map((n) => {
        const total = Number(n.sleep_minutes) || 0;
        const pct = (v: unknown) => (total > 0 && typeof v === "number" ? round1((v / total) * 100) : null);
        return {
          ...n,
          bedtime_local: n.sleep_start_at ? localTimeLabel(n.sleep_start_at, tz_offset_min) : null,
          wake_local: n.sleep_end_at ? localTimeLabel(n.sleep_end_at, tz_offset_min) : null,
          total_hrs: round2(total / 60),
          deep_pct: pct(n.sleep_deep_minutes),
          rem_pct: pct(n.sleep_rem_minutes),
          light_pct: pct(n.sleep_light_minutes),
        };
      });

      const avgSleep = avgOf(nights.map((n) => n.sleep_minutes));
      const avgDeep = avgOf(nights.map((n) => n.sleep_deep_minutes));
      const avgRem = avgOf(nights.map((n) => n.sleep_rem_minutes));
      const avgLight = avgOf(nights.map((n) => n.sleep_light_minutes));

      return jsonOut({
        nightsCount: nights.length,
        averages: {
          sleep_minutes: avgSleep,
          sleep_hrs: avgSleep ? round2(avgSleep / 60) : null,
          deep_minutes: avgDeep,
          rem_minutes: avgRem,
          light_minutes: avgLight,
          deep_pct: avgSleep && avgDeep ? round1((avgDeep / avgSleep) * 100) : null,
          rem_pct: avgSleep && avgRem ? round1((avgRem / avgSleep) * 100) : null,
          efficiency_pct: avgOf(nights.map((n) => n.sleep_efficiency_pct)),
          consistency_pct: avgOf(nights.map((n) => n.sleep_consistency_pct)),
          score: avgOf(nights.map((n) => n.sleep_score)),
          rhr_bpm: avgOf(nights.map((n) => n.rhr_bpm)),
          hrv_ms: avgOf(nights.map((n) => n.hrv_ms)),
          spo2_avg: avgOf(nights.map((n) => n.spo2_avg)),
        },
        referenceNote: "Typical healthy adult targets: 7-9h sleep, ~13-23% deep, ~20-25% REM.",
        nights,
      });
    },
  );

  server.registerTool(
    "get_nutrition_report",
    {
      title: "Get Nutrition, Meal Timing & Hydration Report",
      description:
        "Meals with exact local timestamps, gap since previous meal, daily eating window & overnight fast, fiber/added sugar/ultra-processed flags, timestamped water events, daily totals, and adherence vs calorie/macro/water goals.",
      inputSchema: {
        days: z.number().int().min(1).max(30).default(7).describe("Lookback days (ignored if date is set)"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Specific YYYY-MM-DD"),
        tz_offset_min: z.number().int().min(-720).max(840).default(DEFAULT_TZ_OFFSET_MIN),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days, date, tz_offset_min }) => {
      const userId = requireUserId();
      const cutoff = date ?? dateDaysAgo(days - 1, tz_offset_min);

      const [mealsRes, waterRes, dailyRes, profileRow] = await Promise.all([
        env.DB.prepare(
          `SELECT meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, added_sugar_g, ultra_processed, source
           FROM meals
           WHERE user_id = ? AND COALESCE(deleted, 0) = 0 AND ${date ? "date = ?" : "date >= ?"}
           ORDER BY logged_at ASC LIMIT 250`,
        )
          .bind(userId, cutoff)
          .all<any>(),
        env.DB.prepare(
          `SELECT event_key, date, logged_at, ml, source
           FROM water_events
           WHERE user_id = ? AND COALESCE(deleted, 0) = 0 AND ${date ? "date = ?" : "date >= ?"}
           ORDER BY logged_at ASC LIMIT 250`,
        )
          .bind(userId, cutoff)
          .all<any>(),
        env.DB.prepare(
          `SELECT date, water_ml, food_kcal, protein_g, carbs_g, fat_g
           FROM daily_health
           WHERE user_id = ? AND ${date ? "date = ?" : "date >= ?"}
           ORDER BY date DESC`,
        )
          .bind(userId, cutoff)
          .all<any>(),
        env.DB.prepare(`SELECT goals_json FROM user_profile_context WHERE user_id = ?`)
          .bind(userId)
          .first<{ goals_json: string | null }>(),
      ]);

      const goals = parseJsonSafe<Record<string, number | null>>(profileRow?.goals_json, {});
      const timing = annotateMealTiming(mealsRes.results ?? [], tz_offset_min);
      const waterEvents = (waterRes.results ?? []).map((w) => ({
        ...w,
        local_time: localTimeLabel(w.logged_at, tz_offset_min),
      }));

      return jsonOut({
        goals,
        dailySummaries: timing.daySummaries,
        dailyWaterAndTotals: dailyRes.results ?? [],
        averages: {
          kcal: avgOf(timing.daySummaries.map((d) => d.total_kcal)),
          protein_g: avgOf(timing.daySummaries.map((d) => d.protein_g)),
          carbs_g: avgOf(timing.daySummaries.map((d) => d.carbs_g)),
          fat_g: avgOf(timing.daySummaries.map((d) => d.fat_g)),
          eating_window_hrs: avgOf(timing.daySummaries.map((d) => d.eating_window_hrs)),
          water_ml: avgOf((dailyRes.results ?? []).map((d: any) => d.water_ml)),
        },
        meals: timing.meals,
        waterEvents,
      });
    },
  );

  server.registerTool(
    "get_activity_and_vitals",
    {
      title: "Get Activity, Workouts & Vitals Trends",
      description:
        "Fetch workouts plus daily steps, calories burned, RHR, HRV, SpO2, respiratory rate, stress, strain, recovery, and 7-day vs 30-day baseline comparisons.",
      inputSchema: {
        days: z.number().int().min(1).max(90).default(14).describe("Number of recent days"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days }) => {
      const userId = requireUserId();
      const cutoff = dateDaysAgo(days - 1);
      const [baselineRes, workoutsRes] = await Promise.all([
        env.DB.prepare(
          `SELECT date, steps, calories_burned, rhr_bpm, hrv_ms, avg_heart_rate, resp_rate_rpm,
                  spo2_avg, stress_score, strain_score, recovery_score, weight_kg
           FROM daily_health WHERE user_id = ? ORDER BY date DESC LIMIT 30`,
        )
          .bind(userId)
          .all<Record<string, any>>(),
        env.DB.prepare(
          `SELECT workout_key, date, start_at, type, duration_minutes, calories, avg_bpm, max_bpm, distance_m
           FROM workouts WHERE user_id = ? AND date >= ? ORDER BY start_at DESC LIMIT 60`,
        )
          .bind(userId, cutoff)
          .all<any>(),
      ]);

      const rows30 = baselineRes.results ?? [];
      const rows7 = rows30.slice(0, 7);
      const metricKeys = ["steps", "calories_burned", "rhr_bpm", "hrv_ms", "spo2_avg", "stress_score", "strain_score", "recovery_score", "weight_kg"];
      const trends = Object.fromEntries(
        metricKeys.map((k) => {
          const avg7 = avgOf(rows7.map((r) => r[k]));
          const avg30 = avgOf(rows30.map((r) => r[k]));
          return [k, { avg7, avg30, delta: avg7 !== null && avg30 !== null ? round1(avg7 - avg30) : null }];
        }),
      );

      return jsonOut({
        trends7v30: trends,
        daily: rows30.slice(0, days),
        workouts: workoutsRes.results ?? [],
      });
    },
  );

  server.registerTool(
    "get_labs_and_body",
    {
      title: "Get Lab Records & Body Composition",
      description:
        "Fetch blood test panels, CBC markers, and document findings (grouped by panel with corrected reference ranges & flagged count), plus all 18 smart-scale body composition / BMI metrics with scan-to-scan deltas.",
      inputSchema: {
        panel_code: z.string().optional().describe("Optional filter, e.g. CBC, LIP, VIT, MET, LFT, KFT, THY"),
        flagged_only: z.boolean().default(false).describe("Only return non-optimal lab markers"),
        scan_limit: z.number().int().min(1).max(30).default(10).describe("Recent body scans to return"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ panel_code, flagged_only, scan_limit }) => {
      const userId = requireUserId();
      const clauses = ["user_id = ?"];
      const binds: (string | number)[] = [userId];
      if (panel_code?.trim()) {
        clauses.push("lower(panel_code) = lower(?)");
        binds.push(panel_code.trim());
      }
      if (flagged_only) {
        clauses.push("status IS NOT NULL AND lower(status) NOT IN ('optimal', 'normal', '')");
      }

      const [labsRes, scansRes] = await Promise.all([
        env.DB.prepare(
          `SELECT record_key, panel_code, panel_name, date, marker_name, value, unit, ref_lo, ref_hi, ref_range, status, source
           FROM lab_records WHERE ${clauses.join(" AND ")}
           ORDER BY panel_code ASC, date DESC, marker_name ASC LIMIT 300`,
        )
          .bind(...binds)
          .all<any>(),
        env.DB.prepare(
          `SELECT * FROM body_scans WHERE user_id = ? ORDER BY date DESC, at_ms DESC LIMIT ?`,
        )
          .bind(userId, scan_limit)
          .all<any>(),
      ]);

      const labs = labsRes.results ?? [];
      const flaggedCount = labs.filter((l) => l.status && !["optimal", "normal"].includes(String(l.status).toLowerCase())).length;
      const scans = (scansRes.results ?? []).map((s) => ({
        ...s,
        labels: parseJsonSafe(s.labels_json, null),
        about: parseJsonSafe(s.about_json, null),
      }));

      let scanDeltas: Record<string, number> | null = null;
      if (scans.length >= 2) {
        const a = scans[0];
        const b = scans[1];
        const fields = ["weight_kg", "bmi", "body_fat_pct", "visceral_fat", "muscle_mass_kg", "skeletal_muscle_mass_kg", "body_water_pct", "bmr_kcal", "body_score"];
        scanDeltas = {};
        for (const f of fields) {
          if (typeof a[f] === "number" && typeof b[f] === "number") {
            scanDeltas[f] = round2(a[f] - b[f]);
          }
        }
      }

      return jsonOut({
        labsSummary: { totalMarkers: labs.length, flaggedCount, optimalCount: labs.length - flaggedCount },
        labs,
        bodyScansCount: scans.length,
        latestScanDeltaVsPrev: scanDeltas,
        bodyScans: scans,
      });
    },
  );

  server.registerTool(
    "get_health_profile",
    {
      title: "Get Goals, Medications, Conditions & Notes",
      description:
        "Fetch daily health goals, medications/supplements/topicals (with schedule & 7-day adherence counts), recorded conditions/injuries, and recent daily notes.",
      inputSchema: {
        include_ended: z.boolean().default(false).describe("Include ended medications and resolved conditions"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ include_ended }) => {
      const userId = requireUserId();
      const cutoff7 = dateDaysAgo(6);
      const [profileRow, medsRes, intakesRes, condsRes, notesRes] = await Promise.all([
        env.DB.prepare(`SELECT goals_json, updated_at FROM user_profile_context WHERE user_id = ?`)
          .bind(userId)
          .first<{ goals_json: string | null; updated_at: string | null }>(),
        env.DB.prepare(
          `SELECT med_key, name, kind, dose, times_json, notes, added_at_ms, ended_at_ms, source
           FROM medications
           WHERE user_id = ? AND COALESCE(deleted, 0) = 0 ${include_ended ? "" : "AND ended_at_ms IS NULL"}
           ORDER BY name ASC`,
        )
          .bind(userId)
          .all<any>(),
        env.DB.prepare(
          `SELECT intake_key, med_key, med_name, date, scheduled_at_ms, logged_at_ms, status
           FROM medication_intakes WHERE user_id = ? AND date >= ? ORDER BY logged_at_ms DESC LIMIT 100`,
        )
          .bind(userId, cutoff7)
          .all<any>(),
        env.DB.prepare(
          `SELECT cond_key, kind, region, title, date, until_date, status, notes, source
           FROM conditions
           WHERE user_id = ? AND COALESCE(deleted, 0) = 0 ${include_ended ? "" : "AND status = 'active'"}
           ORDER BY date DESC`,
        )
          .bind(userId)
          .all<any>(),
        env.DB.prepare(
          `SELECT date, notes FROM daily_health WHERE user_id = ? AND notes IS NOT NULL AND trim(notes) != ''
           ORDER BY date DESC LIMIT 20`,
        )
          .bind(userId)
          .all<any>(),
      ]);

      const meds = (medsRes.results ?? []).map((m) => ({
        ...m,
        times: parseJsonSafe<string[]>(m.times_json, []),
      }));

      return jsonOut({
        goals: parseJsonSafe(profileRow?.goals_json, null),
        medications: meds,
        recentMedicationIntakes: intakesRes.results ?? [],
        conditions: condsRes.results ?? [],
        recentDailyNotes: notesRes.results ?? [],
        profileUpdatedAt: profileRow?.updated_at ?? null,
      });
    },
  );

  server.registerTool(
    "query_health_history",
    {
      title: "Query Health History",
      description:
        "Flexible search & date-range query across any health domain (daily, sleep, meals, water, workouts, labs, body_scans, meds, intakes, conditions) for deep custom analysis.",
      inputSchema: {
        domain: z.enum(["daily", "sleep", "meals", "water", "workouts", "labs", "body_scans", "meds", "intakes", "conditions"]),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        query: z.string().max(80).optional().describe("Case-insensitive text filter on name/title/marker/type"),
        limit: z.number().int().min(1).max(200).default(60),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ domain, from, to, query, limit }) => {
      const userId = requireUserId();
      const qLike = query?.trim() ? `%${query.trim().toLowerCase()}%` : null;
      let sql = "";
      const binds: (string | number)[] = [userId];

      const addDateRange = (col: string) => {
        let s = "";
        if (from) { s += ` AND ${col} >= ?`; binds.push(from); }
        if (to) { s += ` AND ${col} <= ?`; binds.push(to); }
        return s;
      };

      switch (domain) {
        case "daily":
          sql = `SELECT * FROM daily_health WHERE user_id = ?${addDateRange("date")} ORDER BY date DESC LIMIT ?`;
          break;
        case "sleep":
          sql = `SELECT date, sleep_minutes, sleep_deep_minutes, sleep_rem_minutes, sleep_light_minutes, sleep_awake_minutes, sleep_start_at, sleep_end_at, sleep_efficiency_pct, sleep_consistency_pct, sleep_score, rhr_bpm, hrv_ms, spo2_avg FROM daily_health WHERE user_id = ? AND sleep_minutes > 0${addDateRange("date")} ORDER BY date DESC LIMIT ?`;
          break;
        case "meals":
          sql = `SELECT * FROM meals WHERE user_id = ? AND COALESCE(deleted, 0) = 0${addDateRange("date")}`;
          if (qLike) { sql += ` AND lower(name) LIKE ?`; binds.push(qLike); }
          sql += ` ORDER BY logged_at DESC LIMIT ?`;
          break;
        case "water":
          sql = `SELECT * FROM water_events WHERE user_id = ? AND COALESCE(deleted, 0) = 0${addDateRange("date")} ORDER BY logged_at DESC LIMIT ?`;
          break;
        case "workouts":
          sql = `SELECT * FROM workouts WHERE user_id = ?${addDateRange("date")}`;
          if (qLike) { sql += ` AND lower(type) LIKE ?`; binds.push(qLike); }
          sql += ` ORDER BY start_at DESC LIMIT ?`;
          break;
        case "labs":
          sql = `SELECT * FROM lab_records WHERE user_id = ?`;
          if (qLike) { sql += ` AND (lower(marker_name) LIKE ? OR lower(panel_name) LIKE ? OR lower(panel_code) LIKE ?)`; binds.push(qLike, qLike, qLike); }
          sql += ` ORDER BY date DESC LIMIT ?`;
          break;
        case "body_scans":
          sql = `SELECT * FROM body_scans WHERE user_id = ?${addDateRange("date")} ORDER BY date DESC, at_ms DESC LIMIT ?`;
          break;
        case "meds":
          sql = `SELECT * FROM medications WHERE user_id = ? AND COALESCE(deleted, 0) = 0`;
          if (qLike) { sql += ` AND lower(name) LIKE ?`; binds.push(qLike); }
          sql += ` ORDER BY name ASC LIMIT ?`;
          break;
        case "intakes":
          sql = `SELECT * FROM medication_intakes WHERE user_id = ?${addDateRange("date")}`;
          if (qLike) { sql += ` AND lower(COALESCE(med_name, '')) LIKE ?`; binds.push(qLike); }
          sql += ` ORDER BY logged_at_ms DESC LIMIT ?`;
          break;
        case "conditions":
          sql = `SELECT * FROM conditions WHERE user_id = ? AND COALESCE(deleted, 0) = 0`;
          if (qLike) { sql += ` AND (lower(title) LIKE ? OR lower(COALESCE(notes, '')) LIKE ?)`; binds.push(qLike, qLike); }
          sql += ` ORDER BY date DESC LIMIT ?`;
          break;
      }

      binds.push(limit);
      const { results } = await env.DB.prepare(sql).bind(...binds).all();
      return jsonOut({ domain, count: (results ?? []).length, rows: results ?? [] });
    },
  );

  // =========================================================================
  // 7 FULL WRITE / EDIT / DELETE TOOLS (Two-way synced back to Android phone)
  // =========================================================================

  server.registerTool(
    "manage_meal",
    {
      title: "Add, Edit, or Delete Meal",
      description:
        "Add a meal (e.g. from photo/text calorie estimation), update an existing meal's macros/name/time, or delete a meal. Automatically updates daily nutrition totals and syncs back to the phone Food log.",
      inputSchema: {
        action: z.enum(["add", "update", "delete"]).default("add"),
        meal_key: z.string().optional().describe("Required for update/delete"),
        name: z.string().min(1).max(160).optional(),
        kcal: z.number().min(0).max(6000).optional(),
        protein_g: z.number().min(0).max(500).optional(),
        carbs_g: z.number().min(0).max(800).optional(),
        fat_g: z.number().min(0).max(400).optional(),
        fiber_g: z.number().min(0).max(200).optional(),
        added_sugar_g: z.number().min(0).max(300).optional(),
        ultra_processed: z.boolean().optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        logged_at: z.string().optional().describe("ISO timestamp (defaults to now for add)"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const userId = requireUserId();
      if (args.action === "add") {
        if (!args.name?.trim()) throw new Error("name is required for action=add");
        const d = args.date ?? todayDateKey();
        const at = args.logged_at ?? new Date().toISOString();
        const mealKey = `mcp:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
        await env.DB.prepare(
          `INSERT INTO meals (user_id, meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, added_sugar_g, ultra_processed, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'claude_mcp', 0, CURRENT_TIMESTAMP)`,
        )
          .bind(
            userId, mealKey, d, at, args.name.trim(),
            Math.round(args.kcal ?? 0), round1(args.protein_g ?? 0), round1(args.carbs_g ?? 0), round1(args.fat_g ?? 0),
            args.fiber_g ?? null, args.added_sugar_g ?? null,
            args.ultra_processed === undefined ? null : args.ultra_processed ? 1 : 0,
          )
          .run();
        await recalcDailyFoodTotals(env.DB, userId, d);
        return jsonOut({ ok: true, action: "add", meal_key: mealKey, date: d, name: args.name.trim(), kcal: Math.round(args.kcal ?? 0) });
      }

      if (!args.meal_key) throw new Error("meal_key is required for update/delete");
      const existing = await env.DB.prepare(`SELECT * FROM meals WHERE user_id = ? AND meal_key = ?`)
        .bind(userId, args.meal_key)
        .first<any>();
      if (!existing) throw new Error(`Meal not found: ${args.meal_key}`);

      if (args.action === "delete") {
        await env.DB.prepare(`UPDATE meals SET deleted = 1, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND meal_key = ?`)
          .bind(userId, args.meal_key)
          .run();
        await recalcDailyFoodTotals(env.DB, userId, existing.date);
        return jsonOut({ ok: true, action: "delete", meal_key: args.meal_key, date: existing.date });
      }

      const nextDate = args.date ?? existing.date;
      await env.DB.prepare(
        `UPDATE meals SET
           date = ?, logged_at = ?, name = ?, kcal = ?, protein_g = ?, carbs_g = ?, fat_g = ?,
           fiber_g = ?, added_sugar_g = ?, ultra_processed = ?, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND meal_key = ?`,
      )
        .bind(
          nextDate, args.logged_at ?? existing.logged_at, args.name?.trim() ?? existing.name,
          Math.round(args.kcal ?? existing.kcal ?? 0), round1(args.protein_g ?? existing.protein_g ?? 0),
          round1(args.carbs_g ?? existing.carbs_g ?? 0), round1(args.fat_g ?? existing.fat_g ?? 0),
          args.fiber_g ?? existing.fiber_g ?? null, args.added_sugar_g ?? existing.added_sugar_g ?? null,
          args.ultra_processed === undefined ? existing.ultra_processed : args.ultra_processed ? 1 : 0,
          userId, args.meal_key,
        )
        .run();
      await recalcDailyFoodTotals(env.DB, userId, existing.date);
      if (nextDate !== existing.date) await recalcDailyFoodTotals(env.DB, userId, nextDate);
      return jsonOut({ ok: true, action: "update", meal_key: args.meal_key, date: nextDate });
    },
  );

  server.registerTool(
    "log_hydration",
    {
      title: "Log, Set, or Delete Water Intake",
      description:
        "Add a timestamped glass/bottle of water (tracks WHEN you drank water, not just the total), set a day's total, or delete a water entry. Automatically updates daily_health.water_ml and syncs back to the phone.",
      inputSchema: {
        action: z.enum(["add", "set", "delete"]).default("add"),
        ml: z.number().int().min(0).max(15000).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        logged_at: z.string().optional().describe("ISO timestamp (defaults to now)"),
        event_key: z.string().optional().describe("Required for action=delete"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ action, ml, date, logged_at, event_key }) => {
      const userId = requireUserId();
      const d = date ?? todayDateKey();

      if (action === "delete") {
        if (!event_key) throw new Error("event_key is required for delete");
        const existing = await env.DB.prepare(`SELECT date FROM water_events WHERE user_id = ? AND event_key = ?`)
          .bind(userId, event_key)
          .first<{ date: string }>();
        if (!existing) throw new Error(`Water event not found: ${event_key}`);
        await env.DB.prepare(`UPDATE water_events SET deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND event_key = ?`)
          .bind(userId, event_key)
          .run();
        const total = await recalcDailyWaterTotal(env.DB, userId, existing.date);
        return jsonOut({ ok: true, action: "delete", event_key, date: existing.date, water_ml_total: total });
      }

      if (ml === undefined) throw new Error("ml is required");
      if (action === "set") {
        // Clear existing events for the day and insert a single set event so timestamped table stays consistent.
        await env.DB.prepare(`UPDATE water_events SET deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND date = ?`)
          .bind(userId, d)
          .run();
        const key = `mcp:water-set:${d}:${Date.now()}`;
        if (ml > 0) {
          await env.DB.prepare(
            `INSERT INTO water_events (user_id, event_key, date, logged_at, ml, source, deleted, updated_at)
             VALUES (?, ?, ?, ?, ?, 'claude_mcp', 0, CURRENT_TIMESTAMP)`,
          )
            .bind(userId, key, d, logged_at ?? new Date().toISOString(), ml)
            .run();
        }
        await env.DB.prepare(
          `INSERT INTO daily_health (user_id, date, water_ml, updated_at)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, date) DO UPDATE SET water_ml = excluded.water_ml, updated_at = CURRENT_TIMESTAMP`,
        )
          .bind(userId, d, ml)
          .run();
        return jsonOut({ ok: true, action: "set", date: d, water_ml_total: ml, event_key: key });
      }

      const key = `mcp:water:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`;
      await env.DB.prepare(
        `INSERT INTO water_events (user_id, event_key, date, logged_at, ml, source, deleted, updated_at)
         VALUES (?, ?, ?, ?, ?, 'claude_mcp', 0, CURRENT_TIMESTAMP)`,
      )
        .bind(userId, key, d, logged_at ?? new Date().toISOString(), ml)
        .run();
      const total = await recalcDailyWaterTotal(env.DB, userId, d);
      return jsonOut({ ok: true, action: "add", event_key: key, date: d, added_ml: ml, water_ml_total: total });
    },
  );

  server.registerTool(
    "log_body_metric",
    {
      title: "Log Weight or Body Composition",
      description: "Save a weight reading (kg) and optional smart-scale body metrics (BMI, body fat %, visceral fat, muscle mass, BMR, body score) synced back to the phone.",
      inputSchema: {
        weight_kg: z.number().min(20).max(400).optional(),
        bmi: z.number().min(8).max(80).optional(),
        body_fat_pct: z.number().min(1).max(80).optional(),
        visceral_fat: z.number().min(0).max(59).optional(),
        muscle_mass_kg: z.number().min(5).max(150).optional(),
        body_water_pct: z.number().min(10).max(90).optional(),
        bmr_kcal: z.number().min(500).max(4500).optional(),
        body_score: z.number().min(0).max(100).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const userId = requireUserId();
      const d = args.date ?? todayDateKey();
      const hasScale = args.bmi !== undefined || args.body_fat_pct !== undefined || args.visceral_fat !== undefined || args.muscle_mass_kg !== undefined || args.body_water_pct !== undefined || args.bmr_kcal !== undefined || args.body_score !== undefined;

      if (args.weight_kg !== undefined) {
        await env.DB.prepare(
          `INSERT INTO daily_health (user_id, date, weight_kg, updated_at)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, date) DO UPDATE SET weight_kg = excluded.weight_kg, updated_at = CURRENT_TIMESTAMP`,
        )
          .bind(userId, d, round1(args.weight_kg))
          .run();
      }
      if (hasScale) {
        const scanKey = `mcp:scan:${d}:${Date.now()}`;
        await env.DB.prepare(
          `INSERT INTO body_scans (user_id, scan_key, date, at_ms, weight_kg, bmi, body_fat_pct, visceral_fat, muscle_mass_kg, body_water_pct, bmr_kcal, body_score, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        )
          .bind(
            userId, scanKey, d, Date.now(), args.weight_kg ?? null, args.bmi ?? null, args.body_fat_pct ?? null,
            args.visceral_fat ?? null, args.muscle_mass_kg ?? null, args.body_water_pct ?? null,
            args.bmr_kcal ?? null, args.body_score ?? null,
          )
          .run();
        return jsonOut({ ok: true, date: d, weight_kg: args.weight_kg ?? null, scan_key: scanKey });
      }
      return jsonOut({ ok: true, date: d, weight_kg: args.weight_kg ?? null });
    },
  );

  server.registerTool(
    "manage_medications",
    {
      title: "Add, Edit, End, or Delete Medications",
      description:
        "Manage prescriptions, medicines, supplements, or topicals (for example after reading a prescription photo uploaded in Claude). Changes sync back to the phone's Medications tab.",
      inputSchema: {
        action: z.enum(["add", "update", "end", "delete"]),
        med_key: z.string().optional().describe("Required for update/end/delete"),
        name: z.string().min(1).max(120).optional(),
        kind: z.enum(["medicine", "supplement"]).optional(),
        dose: z.string().max(120).optional(),
        times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).max(8).optional().describe("24h HH:MM schedule times"),
        notes: z.string().max(300).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const userId = requireUserId();
      if (args.action === "add") {
        if (!args.name?.trim()) throw new Error("name is required for action=add");
        const key = `mcp:med:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`;
        await env.DB.prepare(
          `INSERT INTO medications (user_id, med_key, name, kind, dose, times_json, notes, added_at_ms, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'claude_mcp', 0, CURRENT_TIMESTAMP)`,
        )
          .bind(
            userId, key, args.name.trim(), args.kind ?? "medicine", args.dose?.trim() ?? "",
            JSON.stringify(args.times ?? []), args.notes?.trim() ?? null, Date.now(),
          )
          .run();
        return jsonOut({ ok: true, action: "add", med_key: key, name: args.name.trim() });
      }

      if (!args.med_key) throw new Error("med_key is required for update/end/delete");
      const existing = await env.DB.prepare(`SELECT * FROM medications WHERE user_id = ? AND med_key = ?`)
        .bind(userId, args.med_key)
        .first<any>();
      if (!existing) throw new Error(`Medication not found: ${args.med_key}`);

      if (args.action === "delete") {
        await env.DB.prepare(`UPDATE medications SET deleted = 1, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND med_key = ?`)
          .bind(userId, args.med_key)
          .run();
        return jsonOut({ ok: true, action: "delete", med_key: args.med_key });
      }
      if (args.action === "end") {
        await env.DB.prepare(`UPDATE medications SET ended_at_ms = ?, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND med_key = ?`)
          .bind(Date.now(), userId, args.med_key)
          .run();
        return jsonOut({ ok: true, action: "end", med_key: args.med_key });
      }

      await env.DB.prepare(
        `UPDATE medications SET name = ?, kind = ?, dose = ?, times_json = ?, notes = ?, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND med_key = ?`,
      )
        .bind(
          args.name?.trim() ?? existing.name, args.kind ?? existing.kind, args.dose?.trim() ?? existing.dose,
          args.times ? JSON.stringify(args.times) : existing.times_json,
          args.notes !== undefined ? args.notes.trim() || null : existing.notes,
          userId, args.med_key,
        )
        .run();
      return jsonOut({ ok: true, action: "update", med_key: args.med_key });
    },
  );

  server.registerTool(
    "log_medication_intake",
    {
      title: "Log Medication Dose Taken or Skipped",
      description: "Record whether a medicine/supplement dose was taken or skipped. Syncs back to the phone.",
      inputSchema: {
        med_key: z.string().optional(),
        med_name: z.string().optional().describe("Used to match an active medication if med_key is omitted"),
        status: z.enum(["taken", "skipped"]).default("taken"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        scheduled_at_ms: z.number().int().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ med_key, med_name, status, date, scheduled_at_ms }) => {
      const userId = requireUserId();
      let med: any = null;
      if (med_key) {
        med = await env.DB.prepare(`SELECT med_key, name FROM medications WHERE user_id = ? AND med_key = ?`).bind(userId, med_key).first();
      } else if (med_name) {
        med = await env.DB.prepare(
          `SELECT med_key, name FROM medications WHERE user_id = ? AND COALESCE(deleted, 0) = 0 AND lower(name) LIKE ? LIMIT 1`,
        )
          .bind(userId, `%${med_name.trim().toLowerCase()}%`)
          .first();
      }
      if (!med) throw new Error("Medication not found. Call get_health_profile first or pass med_key.");
      const now = Date.now();
      const d = date ?? todayDateKey();
      const sched = scheduled_at_ms ?? now;
      const intakeKey = `mcp:intake:${med.med_key}:${sched}`;
      await env.DB.prepare(
        `INSERT INTO medication_intakes (user_id, intake_key, med_key, med_name, date, scheduled_at_ms, logged_at_ms, status, source, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'claude_mcp', CURRENT_TIMESTAMP)
         ON CONFLICT(user_id, intake_key) DO UPDATE SET status = excluded.status, logged_at_ms = excluded.logged_at_ms, updated_at = CURRENT_TIMESTAMP`,
      )
        .bind(userId, intakeKey, med.med_key, med.name, d, sched, now, status)
        .run();
      return jsonOut({ ok: true, intake_key: intakeKey, med_name: med.name, date: d, status });
    },
  );

  server.registerTool(
    "manage_conditions",
    {
      title: "Add, Edit, Resolve, or Delete Conditions",
      description:
        "Manage diagnosed conditions, injuries, or hospital stays (never save report interpretation footnotes as active conditions). Syncs back to the phone.",
      inputSchema: {
        action: z.enum(["add", "update", "resolve", "delete"]),
        cond_key: z.string().optional().describe("Required for update/resolve/delete"),
        title: z.string().min(1).max(120).optional(),
        kind: z.enum(["condition", "injury", "hospital"]).optional(),
        region: z.string().max(40).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        until_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        status: z.enum(["active", "resolved"]).optional(),
        notes: z.string().max(500).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const userId = requireUserId();
      if (args.action === "add") {
        if (!args.title?.trim()) throw new Error("title is required for action=add");
        const key = `mcp:cond:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`;
        await env.DB.prepare(
          `INSERT INTO conditions (user_id, cond_key, kind, region, title, date, until_date, status, notes, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'claude_mcp', 0, CURRENT_TIMESTAMP)`,
        )
          .bind(
            userId, key, args.kind ?? "condition", args.region ?? null, args.title.trim(),
            args.date ?? todayDateKey(), args.until_date ?? null, args.status ?? "active", args.notes?.trim() ?? null,
          )
          .run();
        return jsonOut({ ok: true, action: "add", cond_key: key, title: args.title.trim() });
      }

      if (!args.cond_key) throw new Error("cond_key is required for update/resolve/delete");
      const existing = await env.DB.prepare(`SELECT * FROM conditions WHERE user_id = ? AND cond_key = ?`)
        .bind(userId, args.cond_key)
        .first<any>();
      if (!existing) throw new Error(`Condition not found: ${args.cond_key}`);

      if (args.action === "delete") {
        await env.DB.prepare(`UPDATE conditions SET deleted = 1, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND cond_key = ?`)
          .bind(userId, args.cond_key)
          .run();
        return jsonOut({ ok: true, action: "delete", cond_key: args.cond_key });
      }
      if (args.action === "resolve") {
        await env.DB.prepare(
          `UPDATE conditions SET status = 'resolved', until_date = ?, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND cond_key = ?`,
        )
          .bind(args.until_date ?? todayDateKey(), userId, args.cond_key)
          .run();
        return jsonOut({ ok: true, action: "resolve", cond_key: args.cond_key });
      }

      await env.DB.prepare(
        `UPDATE conditions SET kind = ?, region = ?, title = ?, date = ?, until_date = ?, status = ?, notes = ?, source = 'claude_mcp', updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND cond_key = ?`,
      )
        .bind(
          args.kind ?? existing.kind, args.region ?? existing.region, args.title?.trim() ?? existing.title,
          args.date ?? existing.date, args.until_date ?? existing.until_date, args.status ?? existing.status,
          args.notes !== undefined ? args.notes.trim() || null : existing.notes, userId, args.cond_key,
        )
        .run();
      return jsonOut({ ok: true, action: "update", cond_key: args.cond_key });
    },
  );

  server.registerTool(
    "manage_goals_and_notes",
    {
      title: "Update Goals or Daily Health Note",
      description: "Update daily calorie/macro/step/water/weight goals and/or save a daily journal/symptom note. Syncs back to the phone.",
      inputSchema: {
        calorie_goal: z.number().int().min(800).max(6000).optional(),
        protein_goal_g: z.number().min(20).max(400).optional(),
        carbs_goal_g: z.number().min(0).max(800).optional(),
        fat_goal_g: z.number().min(10).max(250).optional(),
        step_goal: z.number().int().min(1000).max(50000).optional(),
        water_goal_ml: z.number().int().min(500).max(10000).optional(),
        weight_goal_kg: z.number().min(20).max(300).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        notes: z.string().max(1500).optional().describe("Daily symptom, energy, or reflection note"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const userId = requireUserId();
      const updated: Record<string, unknown> = {};

      const hasGoals =
        args.calorie_goal !== undefined || args.protein_goal_g !== undefined || args.carbs_goal_g !== undefined ||
        args.fat_goal_g !== undefined || args.step_goal !== undefined || args.water_goal_ml !== undefined ||
        args.weight_goal_kg !== undefined;

      if (hasGoals) {
        const cur = await env.DB.prepare(`SELECT goals_json FROM user_profile_context WHERE user_id = ?`)
          .bind(userId)
          .first<{ goals_json: string | null }>();
        const g = parseJsonSafe<Record<string, unknown>>(cur?.goals_json, {});
        if (args.calorie_goal !== undefined) g.calorieGoal = args.calorie_goal;
        if (args.protein_goal_g !== undefined) g.proteinGoalG = round1(args.protein_goal_g);
        if (args.carbs_goal_g !== undefined) g.carbsGoalG = round1(args.carbs_goal_g);
        if (args.fat_goal_g !== undefined) g.fatGoalG = round1(args.fat_goal_g);
        if (args.step_goal !== undefined) g.stepGoal = args.step_goal;
        if (args.water_goal_ml !== undefined) g.waterGoalMl = args.water_goal_ml;
        if (args.weight_goal_kg !== undefined) g.weightGoalKg = round1(args.weight_goal_kg);

        await env.DB.prepare(
          `INSERT INTO user_profile_context (user_id, goals_json, updated_at)
           VALUES (?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id) DO UPDATE SET goals_json = excluded.goals_json, updated_at = CURRENT_TIMESTAMP`,
        )
          .bind(userId, JSON.stringify(g))
          .run();
        updated.goals = g;
      }

      if (args.notes !== undefined) {
        const d = args.date ?? todayDateKey();
        await env.DB.prepare(
          `INSERT INTO daily_health (user_id, date, notes, updated_at)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, date) DO UPDATE SET notes = excluded.notes, updated_at = CURRENT_TIMESTAMP`,
        )
          .bind(userId, d, args.notes.trim())
          .run();
        updated.note = { date: d, notes: args.notes.trim() };
      }

      return jsonOut({ ok: true, ...updated });
    },
  );

  return server;
}

const defaultHandler = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return Response.json({ ok: true, service: "alifebook-health-mcp", version: "3.0.0" }, { headers: CORS_HEADERS });
    }

    // Issue a long-lived revocable device sync token from a one-time Google Sign-In ID token.
    if (url.pathname === "/api/sync/token" && request.method === "POST") {
      const authHeader = request.headers.get("Authorization") ?? "";
      const idToken = authHeader.replace(/^Bearer\s+/i, "").trim();
      const user = await verifyGoogleIdToken(idToken, env.GOOGLE_WEB_CLIENT_ID);
      if (!user) {
        return Response.json({ error: "Invalid Google token" }, { status: 401, headers: CORS_HEADERS });
      }
      const body = (await request.json().catch(() => ({}))) as { deviceLabel?: string };
      const syncToken = generateSyncToken();
      const hash = await sha256Hex(syncToken);
      const label = typeof body.deviceLabel === "string" ? body.deviceLabel.trim().slice(0, 80) : "Android";
      await env.DB.prepare(
        `INSERT INTO sync_tokens (token_hash, user_id, email, device_label, created_at, last_used_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      )
        .bind(hash, user.userId, user.email, label || "Android")
        .run();
      return Response.json({ ok: true, syncToken, email: user.email }, { headers: CORS_HEADERS });
    }

    // Revoke a device sync token when disconnecting from the Android app.
    if (url.pathname === "/api/sync/revoke" && request.method === "POST") {
      const authHeader = request.headers.get("Authorization") ?? "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (token.startsWith(SYNC_TOKEN_PREFIX)) {
        const hash = await sha256Hex(token);
        await env.DB.prepare(
          `UPDATE sync_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = ?`,
        )
          .bind(hash)
          .run();
        return Response.json({ ok: true, revoked: true }, { headers: CORS_HEADERS });
      }
      const user = await verifyGoogleIdToken(token, env.GOOGLE_WEB_CLIENT_ID);
      if (!user) {
        return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS_HEADERS });
      }
      await env.DB.prepare(
        `UPDATE sync_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL`,
      )
        .bind(user.userId)
        .run();
      return Response.json({ ok: true, revokedAll: true }, { headers: CORS_HEADERS });
    }

    // A) Pull endpoint: GET /api/pull?since=<ISO_OR_SQL_TIMESTAMP>
    // Returns ALL changes made by Claude/ChatGPT MCP (meals, water events, meds, intakes, conditions, daily totals, goals).
    if (url.pathname === "/api/pull" && request.method === "GET") {
      const user = await verifySyncAuth(request, env);
      if (!user) {
        return Response.json({ error: "Invalid or revoked sync token" }, { status: 401, headers: CORS_HEADERS });
      }

      const sinceParam = url.searchParams.get("since") ?? "1970-01-01 00:00:00";
      const normalizedSince = sinceParam.replace("T", " ").replace("Z", "").slice(0, 19);

      const [mealsRes, waterRes, medsRes, intakesRes, condsRes, dailyRes, profileRow] = await Promise.all([
        env.DB.prepare(
          `SELECT meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, added_sugar_g, ultra_processed, source, COALESCE(deleted, 0) AS deleted, updated_at
           FROM meals WHERE user_id = ? AND source = 'claude_mcp' AND updated_at > ? ORDER BY logged_at ASC LIMIT 200`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(
          `SELECT event_key, date, logged_at, ml, source, COALESCE(deleted, 0) AS deleted, updated_at
           FROM water_events WHERE user_id = ? AND source = 'claude_mcp' AND updated_at > ? ORDER BY logged_at ASC LIMIT 200`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(
          `SELECT med_key, name, kind, dose, times_json, notes, added_at_ms, ended_at_ms, source, COALESCE(deleted, 0) AS deleted, updated_at
           FROM medications WHERE user_id = ? AND source = 'claude_mcp' AND updated_at > ? LIMIT 100`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(
          `SELECT intake_key, med_key, med_name, date, scheduled_at_ms, logged_at_ms, status, source, updated_at
           FROM medication_intakes WHERE user_id = ? AND source = 'claude_mcp' AND updated_at > ? LIMIT 100`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(
          `SELECT cond_key, kind, region, title, date, until_date, status, notes, source, COALESCE(deleted, 0) AS deleted, updated_at
           FROM conditions WHERE user_id = ? AND source = 'claude_mcp' AND updated_at > ? LIMIT 100`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(
          `SELECT date, water_ml, weight_kg, notes, updated_at
           FROM daily_health WHERE user_id = ? AND updated_at > ? ORDER BY date DESC LIMIT 60`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(`SELECT goals_json, updated_at FROM user_profile_context WHERE user_id = ? AND updated_at > ?`)
          .bind(user.userId, normalizedSince)
          .first<{ goals_json: string | null; updated_at: string | null }>(),
      ]);

      return Response.json(
        {
          ok: true,
          pulledAt: new Date().toISOString().replace("T", " ").slice(0, 19),
          meals: mealsRes.results ?? [],
          waterEvents: waterRes.results ?? [],
          medications: medsRes.results ?? [],
          medicationIntakes: intakesRes.results ?? [],
          conditions: condsRes.results ?? [],
          daily: dailyRes.results ?? [],
          goals: profileRow?.goals_json ? parseJsonSafe(profileRow.goals_json, null) : null,
        },
        { headers: CORS_HEADERS },
      );
    }

    // B) Full push sync endpoint: POST /api/sync
    if (url.pathname === "/api/sync" && request.method === "POST") {
      const user = await verifySyncAuth(request, env);
      if (!user) {
        return Response.json({ error: "Invalid or revoked sync token" }, { status: 401, headers: CORS_HEADERS });
      }

      const body = (await request.json().catch(() => null)) as {
        records?: DailyRecordInput[];
        workouts?: WorkoutInput[];
        meals?: MealInput[];
        waterEvents?: WaterEventInput[];
        medications?: MedicationInput[];
        medicationIntakes?: MedicationIntakeInput[];
        conditions?: ConditionInput[];
        labs?: LabRecordInput[];
        bodyScans?: BodyScanInput[];
        profileContext?: ProfileContextInput;
      } | null;

      if (!body) {
        return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: CORS_HEADERS });
      }

      const records = (Array.isArray(body.records) ? body.records : []).filter((r) => isValidDateKey(r?.date)).slice(0, 90);
      const workouts = (Array.isArray(body.workouts) ? body.workouts : []).filter((w) => isValidDateKey(w?.date) && typeof w?.startAt === "string" && typeof w?.type === "string").slice(0, 200);
      const meals = (Array.isArray(body.meals) ? body.meals : []).filter((m) => isValidDateKey(m?.date) && typeof m?.loggedAt === "string" && typeof m?.name === "string").slice(0, 250);
      const waterEvents = (Array.isArray(body.waterEvents) ? body.waterEvents : []).filter((w) => typeof w?.eventKey === "string" && isValidDateKey(w?.date) && typeof w?.loggedAt === "string").slice(0, 250);
      const meds = (Array.isArray(body.medications) ? body.medications : []).filter((m) => typeof m?.medKey === "string" && typeof m?.name === "string").slice(0, 100);
      const intakes = (Array.isArray(body.medicationIntakes) ? body.medicationIntakes : []).filter((i) => typeof i?.intakeKey === "string" && typeof i?.medKey === "string" && isValidDateKey(i?.date)).slice(0, 200);
      const conds = (Array.isArray(body.conditions) ? body.conditions : []).filter((c) => typeof c?.condKey === "string" && typeof c?.title === "string").slice(0, 100);
      const labs = (Array.isArray(body.labs) ? body.labs : []).filter((l) => typeof l?.recordKey === "string" && typeof l?.markerName === "string" && l?.value !== undefined).slice(0, 300);
      const bodyScans = (Array.isArray(body.bodyScans) ? body.bodyScans : []).filter((s) => typeof s?.scanKey === "string" && isValidDateKey(s?.date)).slice(0, 50);

      const statements: D1PreparedStatement[] = [];

      if (records.length > 0) {
        const stmt = env.DB.prepare(
          `INSERT INTO daily_health (
            user_id, date, steps, sleep_minutes, sleep_deep_minutes, sleep_rem_minutes, sleep_light_minutes,
            sleep_awake_minutes, sleep_start_at, sleep_end_at, sleep_efficiency_pct, sleep_consistency_pct,
            sleep_score, recovery_score, strain_score, rhr_bpm, hrv_ms, avg_heart_rate, resp_rate_rpm,
            spo2_avg, stress_score, calories_burned, food_kcal, protein_g, carbs_g, fat_g, water_ml,
            weight_kg, notes, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id, date) DO UPDATE SET
            steps = excluded.steps,
            sleep_minutes = excluded.sleep_minutes,
            sleep_deep_minutes = excluded.sleep_deep_minutes,
            sleep_rem_minutes = excluded.sleep_rem_minutes,
            sleep_light_minutes = excluded.sleep_light_minutes,
            sleep_awake_minutes = COALESCE(excluded.sleep_awake_minutes, daily_health.sleep_awake_minutes),
            sleep_start_at = COALESCE(excluded.sleep_start_at, daily_health.sleep_start_at),
            sleep_end_at = COALESCE(excluded.sleep_end_at, daily_health.sleep_end_at),
            sleep_efficiency_pct = COALESCE(excluded.sleep_efficiency_pct, daily_health.sleep_efficiency_pct),
            sleep_consistency_pct = COALESCE(excluded.sleep_consistency_pct, daily_health.sleep_consistency_pct),
            sleep_score = COALESCE(excluded.sleep_score, daily_health.sleep_score),
            recovery_score = COALESCE(excluded.recovery_score, daily_health.recovery_score),
            strain_score = COALESCE(excluded.strain_score, daily_health.strain_score),
            rhr_bpm = COALESCE(excluded.rhr_bpm, daily_health.rhr_bpm),
            hrv_ms = COALESCE(excluded.hrv_ms, daily_health.hrv_ms),
            avg_heart_rate = COALESCE(excluded.avg_heart_rate, daily_health.avg_heart_rate),
            resp_rate_rpm = COALESCE(excluded.resp_rate_rpm, daily_health.resp_rate_rpm),
            spo2_avg = COALESCE(excluded.spo2_avg, daily_health.spo2_avg),
            stress_score = COALESCE(excluded.stress_score, daily_health.stress_score),
            calories_burned = excluded.calories_burned,
            food_kcal = COALESCE(excluded.food_kcal, daily_health.food_kcal),
            protein_g = COALESCE(excluded.protein_g, daily_health.protein_g),
            carbs_g = COALESCE(excluded.carbs_g, daily_health.carbs_g),
            fat_g = COALESCE(excluded.fat_g, daily_health.fat_g),
            water_ml = COALESCE(excluded.water_ml, daily_health.water_ml),
            weight_kg = COALESCE(excluded.weight_kg, daily_health.weight_kg),
            notes = COALESCE(excluded.notes, daily_health.notes),
            updated_at = CURRENT_TIMESTAMP`,
        );
        for (const r of records) {
          statements.push(
            stmt.bind(
              user.userId, r.date, r.steps ?? 0, r.sleepMinutes ?? 0, r.sleepDeepMinutes ?? 0, r.sleepRemMinutes ?? 0, r.sleepLightMinutes ?? 0,
              r.sleepAwakeMinutes ?? null, r.sleepStartAt ?? null, r.sleepEndAt ?? null, r.sleepEfficiencyPct ?? null, r.sleepConsistencyPct ?? null,
              r.sleepScore ?? null, r.recoveryScore ?? null, r.strainScore ?? null, r.rhrBpm ?? null, r.hrvMs ?? null, r.avgHeartRate ?? null,
              r.respRateRpm ?? null, r.spo2Avg ?? null, r.stressScore ?? null, r.calories ?? 0, r.foodKcal ?? null, r.proteinG ?? null,
              r.carbsG ?? null, r.fatG ?? null, r.waterMl ?? null, r.weightKg ?? null, r.notes ?? null,
            ),
          );
        }
      }

      if (workouts.length > 0) {
        const wStmt = env.DB.prepare(
          `INSERT INTO workouts (user_id, workout_key, date, start_at, type, duration_minutes, calories, avg_bpm, max_bpm, distance_m, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, workout_key) DO UPDATE SET
             duration_minutes=excluded.duration_minutes, calories=excluded.calories, avg_bpm=excluded.avg_bpm,
             max_bpm=excluded.max_bpm, distance_m=excluded.distance_m, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const w of workouts) {
          statements.push(wStmt.bind(user.userId, w.workoutKey ?? `${w.startAt}|${w.type}`, w.date, w.startAt, w.type, w.durationMinutes ?? 0, w.calories ?? null, w.avgBpm ?? null, w.maxBpm ?? null, w.distanceM ?? null));
        }
      }

      if (meals.length > 0) {
        const mStmt = env.DB.prepare(
          `INSERT INTO meals (user_id, meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, added_sugar_g, ultra_processed, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, meal_key) DO UPDATE SET
             name=excluded.name, kcal=excluded.kcal, protein_g=excluded.protein_g, carbs_g=excluded.carbs_g, fat_g=excluded.fat_g,
             fiber_g=COALESCE(excluded.fiber_g, meals.fiber_g), added_sugar_g=COALESCE(excluded.added_sugar_g, meals.added_sugar_g),
             ultra_processed=COALESCE(excluded.ultra_processed, meals.ultra_processed),
             source=excluded.source, deleted=excluded.deleted, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const m of meals) {
          statements.push(mStmt.bind(user.userId, m.mealKey ?? `${m.loggedAt}|${m.name.slice(0, 32)}`, m.date, m.loggedAt, m.name, m.kcal ?? 0, m.proteinG ?? 0, m.carbsG ?? 0, m.fatG ?? 0, m.fiberG ?? null, m.addedSugarG ?? null, m.ultraProcessed == null ? null : m.ultraProcessed ? 1 : 0, m.source ?? null, m.deleted ? 1 : 0));
        }
      }

      if (waterEvents.length > 0) {
        const weStmt = env.DB.prepare(
          `INSERT INTO water_events (user_id, event_key, date, logged_at, ml, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, event_key) DO UPDATE SET ml=excluded.ml, deleted=excluded.deleted, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const w of waterEvents) {
          statements.push(weStmt.bind(user.userId, w.eventKey, w.date, w.loggedAt, Math.round(w.ml), w.source ?? "phone", w.deleted ? 1 : 0));
        }
      }

      if (meds.length > 0) {
        const medStmt = env.DB.prepare(
          `INSERT INTO medications (user_id, med_key, name, kind, dose, times_json, notes, added_at_ms, ended_at_ms, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, med_key) DO UPDATE SET
             name=excluded.name, kind=excluded.kind, dose=excluded.dose, times_json=excluded.times_json,
             notes=excluded.notes, ended_at_ms=excluded.ended_at_ms, source=excluded.source, deleted=excluded.deleted, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const m of meds) {
          statements.push(medStmt.bind(user.userId, m.medKey, m.name, m.kind ?? "medicine", m.dose ?? "", JSON.stringify(m.times ?? []), m.notes ?? null, m.addedAtMs ?? null, m.endedAtMs ?? null, m.source ?? "phone", m.deleted ? 1 : 0));
        }
      }

      if (intakes.length > 0) {
        const inStmt = env.DB.prepare(
          `INSERT INTO medication_intakes (user_id, intake_key, med_key, med_name, date, scheduled_at_ms, logged_at_ms, status, source, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, intake_key) DO UPDATE SET status=excluded.status, logged_at_ms=excluded.logged_at_ms, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const i of intakes) {
          statements.push(inStmt.bind(user.userId, i.intakeKey, i.medKey, i.medName ?? null, i.date, i.scheduledAtMs, i.loggedAtMs, i.status, i.source ?? "phone"));
        }
      }

      if (conds.length > 0) {
        const cStmt = env.DB.prepare(
          `INSERT INTO conditions (user_id, cond_key, kind, region, title, date, until_date, status, notes, source, deleted, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, cond_key) DO UPDATE SET
             kind=excluded.kind, region=excluded.region, title=excluded.title, date=excluded.date,
             until_date=excluded.until_date, status=excluded.status, notes=excluded.notes, source=excluded.source, deleted=excluded.deleted, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const c of conds) {
          statements.push(cStmt.bind(user.userId, c.condKey, c.kind ?? "condition", c.region ?? null, c.title, c.date ?? null, c.untilDate ?? null, c.status ?? "active", c.notes ?? null, c.source ?? "phone", c.deleted ? 1 : 0));
        }
      }

      if (labs.length > 0) {
        const lStmt = env.DB.prepare(
          `INSERT INTO lab_records (user_id, record_key, panel_code, panel_name, date, marker_name, value, unit, ref_lo, ref_hi, ref_range, status, source, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, record_key) DO UPDATE SET
             panel_code=excluded.panel_code, panel_name=excluded.panel_name, date=excluded.date, marker_name=excluded.marker_name,
             value=excluded.value, unit=excluded.unit, ref_lo=excluded.ref_lo, ref_hi=excluded.ref_hi,
             ref_range=excluded.ref_range, status=excluded.status, source=excluded.source, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const l of labs) {
          statements.push(lStmt.bind(user.userId, l.recordKey, l.panelCode ?? null, l.panelName ?? null, l.date ?? null, l.markerName, String(l.value), l.unit ?? null, l.refLo ?? null, l.refHi ?? null, l.refRange ?? null, l.status ?? null, l.source ?? null));
        }
      }

      if (bodyScans.length > 0) {
        const sStmt = env.DB.prepare(
          `INSERT INTO body_scans (
            user_id, scan_key, date, at_ms, weight_kg, bmi, body_fat_pct, muscle_rate_pct, body_water_pct,
            bone_mass_kg, bmr_kcal, metabolic_age, visceral_fat, subcutaneous_fat_pct, protein_mass_kg,
            muscle_mass_kg, fat_free_weight_kg, skeletal_muscle_mass_kg, ideal_weight_kg, water_weight_kg,
            fat_mass_kg, body_score, obesity_level, obesity_grade, labels_json, about_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id, scan_key) DO UPDATE SET
            weight_kg=excluded.weight_kg, bmi=excluded.bmi, body_fat_pct=excluded.body_fat_pct, muscle_rate_pct=excluded.muscle_rate_pct,
            body_water_pct=excluded.body_water_pct, bone_mass_kg=excluded.bone_mass_kg, bmr_kcal=excluded.bmr_kcal,
            metabolic_age=excluded.metabolic_age, visceral_fat=excluded.visceral_fat, subcutaneous_fat_pct=excluded.subcutaneous_fat_pct,
            protein_mass_kg=excluded.protein_mass_kg, muscle_mass_kg=excluded.muscle_mass_kg, fat_free_weight_kg=excluded.fat_free_weight_kg,
            skeletal_muscle_mass_kg=excluded.skeletal_muscle_mass_kg, ideal_weight_kg=excluded.ideal_weight_kg,
            water_weight_kg=excluded.water_weight_kg, fat_mass_kg=excluded.fat_mass_kg, body_score=excluded.body_score,
            obesity_level=excluded.obesity_level, obesity_grade=excluded.obesity_grade, labels_json=excluded.labels_json,
            about_json=excluded.about_json, updated_at=CURRENT_TIMESTAMP`,
        );
        for (const s of bodyScans) {
          statements.push(sStmt.bind(user.userId, s.scanKey, s.date, s.atMs ?? null, s.weightKg ?? null, s.bmi ?? null, s.bodyFatPct ?? null, s.muscleRatePct ?? null, s.bodyWaterPct ?? null, s.boneMassKg ?? null, s.bmrKcal ?? null, s.metabolicAge ?? null, s.visceralFat ?? null, s.subcutaneousFatPct ?? null, s.proteinMassKg ?? null, s.muscleMassKg ?? null, s.fatFreeWeightKg ?? null, s.skeletalMuscleMassKg ?? null, s.idealWeightKg ?? null, s.waterWeightKg ?? null, s.fatMassKg ?? null, s.bodyScore ?? null, s.obesityLevel ?? null, s.obesityGrade ?? null, s.labelsJson ?? null, s.aboutJson ?? null));
        }
      }

      if (body.profileContext) {
        statements.push(
          env.DB.prepare(
            `INSERT INTO user_profile_context (user_id, goals_json, medications_json, notes_json, updated_at)
             VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(user_id) DO UPDATE SET
               goals_json = COALESCE(excluded.goals_json, user_profile_context.goals_json),
               medications_json = COALESCE(excluded.medications_json, user_profile_context.medications_json),
               notes_json = COALESCE(excluded.notes_json, user_profile_context.notes_json),
               updated_at = CURRENT_TIMESTAMP`,
          ).bind(
            user.userId,
            body.profileContext.goals ? JSON.stringify(body.profileContext.goals) : null,
            body.profileContext.medications ? JSON.stringify(body.profileContext.medications) : null,
            body.profileContext.notes ? JSON.stringify(body.profileContext.notes) : null,
          ),
        );
      }

      for (let i = 0; i < statements.length; i += 80) {
        await env.DB.batch(statements.slice(i, i + 80));
      }

      return Response.json(
        {
          ok: true,
          synced: records.length,
          workouts: workouts.length,
          meals: meals.length,
          waterEvents: waterEvents.length,
          medications: meds.length,
          conditions: conds.length,
          labs: labs.length,
          bodyScans: bodyScans.length,
          email: user.email,
        },
        { headers: CORS_HEADERS },
      );
    }

    // C) OAuth consent screen (GET /authorize)
    if (url.pathname === "/authorize" && request.method === "GET") {
      const oauthReq = await env.OAUTH_PROVIDER.parseAuthRequest(request);
      const stateKey = crypto.randomUUID();
      await env.OAUTH_KV.put(`auth_req:${stateKey}`, JSON.stringify(oauthReq), { expirationTtl: 600 });
      const clientId = escapeHtmlAttr(env.GOOGLE_WEB_CLIENT_ID);
      const loginUri = escapeHtmlAttr(`${url.origin}/authorize/callback`);
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <script src="https://accounts.google.com/gsi/client" async defer></script>
  <title>Connect Alifebook Health</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #fafafa; display: grid; place-items: center; min-height: 100vh; padding: 20px; }
    .card { max-width: 420px; width: 100%; background: #18181b; border: 1px solid rgba(255,255,255,0.1); border-radius: 24px; padding: 28px; text-align: center; box-sizing: border-box; }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; line-height: 1.5; color: #a1a1aa; margin: 0 0 22px; }
    .btn-wrap { display: flex; justify-content: center; }
    .note { font-size: 12px; color: #71717a; margin-top: 18px; margin-bottom: 0; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Share Health Data with AI</h1>
    <p>Sign in with the <strong>same Google account</strong> you use in Alifebook Android to grant read and write access to your synced vitals, sleep, meals, water, prescriptions, labs, and body composition.</p>
    <div id="g_id_onload"
         data-client_id="${clientId}"
         data-ux_mode="redirect"
         data-login_uri="${loginUri}"
         data-auto_prompt="false"></div>
    <div class="btn-wrap">
      <div class="g_id_signin" data-type="standard" data-size="large" data-theme="filled_black" data-shape="pill"></div>
    </div>
    <p class="note">Scopes: health:read, health:write. You can revoke access anytime.</p>
  </main>
</body>
</html>`;
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Set-Cookie": `health_oauth_state=${stateKey}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=None`,
        },
      });
    }

    // D) Complete OAuth approval (POST /authorize or POST /authorize/callback)
    if ((url.pathname === "/authorize" || url.pathname === "/authorize/callback") && request.method === "POST") {
      const form = await request.formData();
      const credential = String(form.get("credential") ?? "");
      let rawReq = String(form.get("oauthReq") ?? "");

      if (!rawReq) {
        const cookieHeader = request.headers.get("Cookie") ?? "";
        const match = /(?:^|;\s*)health_oauth_state=([^;]+)/.exec(cookieHeader);
        const stateKey = match ? match[1] : "";
        if (stateKey) {
          rawReq = (await env.OAUTH_KV.get(`auth_req:${stateKey}`)) ?? "";
          if (rawReq) await env.OAUTH_KV.delete(`auth_req:${stateKey}`);
        }
      }

      let oauthReq: Parameters<OAuthHelpers["completeAuthorization"]>[0]["request"];
      try {
        oauthReq = JSON.parse(rawReq);
      } catch {
        return new Response("OAuth session expired. Please close this tab and try connecting again.", { status: 400 });
      }
      const user = await verifyGoogleIdToken(credential, env.GOOGLE_WEB_CLIENT_ID);
      if (!user) {
        return new Response("Google verification failed", { status: 401 });
      }
      const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
        request: oauthReq,
        userId: user.userId,
        metadata: { email: user.email },
        scope: oauthReq.scope,
        props: { userId: user.userId, email: user.email } satisfies AuthProps,
      });
      return new Response(null, {
        status: 302,
        headers: {
          Location: redirectTo,
          "Set-Cookie": "health_oauth_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None",
        },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const origin = new URL(request.url).origin;
    const mcpHandler = createMcpHandler(() => createHealthMcpServer(env));
    const provider = new OAuthProvider({
      apiRoute: "/mcp",
      apiHandler: {
        fetch(req: Request, _e: unknown, c: ExecutionContext) {
          return mcpHandler(req, env, c);
        },
      },
      defaultHandler: {
        fetch(req: Request) {
          return defaultHandler.fetch(req, env);
        },
      },
      authorizeEndpoint: "/authorize",
      tokenEndpoint: "/oauth/token",
      clientRegistrationEndpoint: "/oauth/register",
      scopesSupported: ["health:read", "health:write"],
      resourceMetadata: {
        resource: `${origin}/mcp`,
        authorization_servers: [origin],
      },
      requiredScopes: ["health:read"],
    });
    return provider.fetch(request, env as never, ctx);
  },
} satisfies ExportedHandler<Env>;
