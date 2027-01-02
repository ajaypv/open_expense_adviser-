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
  source?: string | null;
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

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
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
       WHERE user_id = ? AND date = ?`,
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
      Math.round((agg?.protein ?? 0) * 10) / 10,
      Math.round((agg?.carbs ?? 0) * 10) / 10,
      Math.round((agg?.fat ?? 0) * 10) / 10,
    )
    .run();
}

function createHealthMcpServer(env: Env): McpServer {
  const server = new McpServer({
    name: "Alifebook Health",
    version: "2.0.0",
  });

  server.registerTool(
    "get_full_health_snapshot",
    {
      title: "Get Full Health Snapshot",
      description:
        "One-call overview of everything synced from Alifebook: recent daily metrics, today's meals, latest body composition / BMI scan, flagged lab markers, medications, conditions, and daily goals.",
      inputSchema: {
        days: z.number().int().min(1).max(30).default(7).describe("Recent days of daily metrics to include"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days }) => {
      const userId = requireUserId();
      const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
      const [dailyRes, scansRes, flaggedLabsRes, mealsRes, profileRow] = await Promise.all([
        env.DB.prepare(
          `SELECT * FROM daily_health WHERE user_id = ? ORDER BY date DESC LIMIT ?`,
        )
          .bind(userId, days)
          .all(),
        env.DB.prepare(
          `SELECT * FROM body_scans WHERE user_id = ? ORDER BY date DESC, at_ms DESC LIMIT 2`,
        )
          .bind(userId)
          .all(),
        env.DB.prepare(
          `SELECT panel_code, panel_name, date, marker_name, value, unit, ref_range, status, source
           FROM lab_records
           WHERE user_id = ? AND status IS NOT NULL AND lower(status) NOT IN ('optimal', 'normal', '')
           ORDER BY date DESC LIMIT 40`,
        )
          .bind(userId)
          .all(),
        env.DB.prepare(
          `SELECT date, logged_at, name, kcal, protein_g, carbs_g, fat_g, source
           FROM meals WHERE user_id = ? AND date >= ? ORDER BY logged_at DESC LIMIT 60`,
        )
          .bind(userId, cutoff)
          .all(),
        env.DB.prepare(
          `SELECT goals_json, medications_json, notes_json, updated_at FROM user_profile_context WHERE user_id = ?`,
        )
          .bind(userId)
          .first<{ goals_json: string | null; medications_json: string | null; notes_json: string | null; updated_at: string | null }>(),
      ]);

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                dailyMetrics: dailyRes.results ?? [],
                recentMeals: mealsRes.results ?? [],
                latestBodyScans: scansRes.results ?? [],
                flaggedLabMarkers: flaggedLabsRes.results ?? [],
                goals: profileRow?.goals_json ? JSON.parse(profileRow.goals_json) : null,
                medications: profileRow?.medications_json ? JSON.parse(profileRow.medications_json) : [],
                conditionsAndInjuries: profileRow?.notes_json ? JSON.parse(profileRow.notes_json) : [],
                profileUpdatedAt: profileRow?.updated_at ?? null,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_health_metrics",
    {
      title: "Get Daily Health Metrics",
      description:
        "Fetch synced daily health summaries including steps, sleep duration and stages, recovery, strain, RHR, HRV, SpO2, stress, calories burned, food macros, water, weight, and notes.",
      inputSchema: {
        days: z.number().int().min(1).max(90).default(14).describe("Number of recent days to return"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days }) => {
      const userId = requireUserId();
      const { results } = await env.DB.prepare(
        `SELECT date, steps, sleep_minutes, sleep_deep_minutes, sleep_rem_minutes, sleep_light_minutes,
                sleep_score, recovery_score, strain_score, rhr_bpm, hrv_ms, avg_heart_rate,
                resp_rate_rpm, spo2_avg, stress_score, calories_burned, food_kcal, protein_g,
                carbs_g, fat_g, water_ml, weight_kg, notes, updated_at
         FROM daily_health
         WHERE user_id = ?
         ORDER BY date DESC
         LIMIT ?`,
      )
        .bind(userId, days)
        .all();
      return {
        content: [{ type: "text" as const, text: JSON.stringify(results ?? [], null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_lab_records",
    {
      title: "Get Lab Records & Blood Tests",
      description:
        "Fetch all synced blood test panels, CBC report markers, and medical document lab findings with values, units, reference ranges, and status flags.",
      inputSchema: {
        panel_code: z.string().optional().describe("Optional panel filter, e.g. CBC, LIPID, VITAMIN"),
        flagged_only: z.boolean().default(false).describe("Return only borderline/high/low/flagged markers"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ panel_code, flagged_only }) => {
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
      const { results } = await env.DB.prepare(
        `SELECT panel_code, panel_name, date, marker_name, value, unit, ref_lo, ref_hi, ref_range, status, source, updated_at
         FROM lab_records
         WHERE ${clauses.join(" AND ")}
         ORDER BY date DESC, panel_code ASC, marker_name ASC
         LIMIT 250`,
      )
        .bind(...binds)
        .all();
      return {
        content: [{ type: "text" as const, text: JSON.stringify(results ?? [], null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_body_composition",
    {
      title: "Get Body Composition & BMI Scans",
      description:
        "Fetch smart-scale body composition scans including weight, BMI, body fat %, muscle rate/mass, skeletal muscle mass, body water %, bone mass, BMR, metabolic age, visceral fat, subcutaneous fat, fat-free weight, protein mass, ideal weight, body score, and changes since previous scan.",
      inputSchema: {
        limit: z.number().int().min(1).max(30).default(10).describe("Number of recent scans to return"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ limit }) => {
      const userId = requireUserId();
      const { results } = await env.DB.prepare(
        `SELECT * FROM body_scans WHERE user_id = ? ORDER BY date DESC, at_ms DESC LIMIT ?`,
      )
        .bind(userId, limit)
        .all<Record<string, unknown>>();
      const scans = (results ?? []).map((r) => ({
        ...r,
        labels: typeof r.labels_json === "string" ? JSON.parse(r.labels_json) : null,
        about: typeof r.about_json === "string" ? JSON.parse(r.about_json) : null,
      }));
      return {
        content: [{ type: "text" as const, text: JSON.stringify(scans, null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_medications_and_goals",
    {
      title: "Get Medications, Conditions & Goals",
      description:
        "Fetch the user's daily health goals (calories, macros, steps, water, weight), active medications/supplements, and recorded injuries/conditions.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async () => {
      const userId = requireUserId();
      const row = await env.DB.prepare(
        `SELECT goals_json, medications_json, notes_json, updated_at FROM user_profile_context WHERE user_id = ?`,
      )
        .bind(userId)
        .first<{ goals_json: string | null; medications_json: string | null; notes_json: string | null; updated_at: string | null }>();
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                goals: row?.goals_json ? JSON.parse(row.goals_json) : null,
                medications: row?.medications_json ? JSON.parse(row.medications_json) : [],
                conditionsAndInjuries: row?.notes_json ? JSON.parse(row.notes_json) : [],
                updatedAt: row?.updated_at ?? null,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_sleep_summary",
    {
      title: "Get Sleep Summary",
      description: "Return recent sleep nights, stage breakdown (deep/REM/light), and average duration.",
      inputSchema: {
        days: z.number().int().min(1).max(90).default(14).describe("Number of recent nights"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days }) => {
      const userId = requireUserId();
      const { results } = await env.DB.prepare(
        `SELECT date, sleep_minutes, sleep_deep_minutes, sleep_rem_minutes, sleep_light_minutes,
                sleep_score, rhr_bpm, hrv_ms, resp_rate_rpm, spo2_avg
         FROM daily_health
         WHERE user_id = ? AND sleep_minutes > 0
         ORDER BY date DESC
         LIMIT ?`,
      )
        .bind(userId, days)
        .all<{
          date: string;
          sleep_minutes: number;
          sleep_deep_minutes: number;
          sleep_rem_minutes: number;
          sleep_light_minutes: number;
          sleep_score: number | null;
          rhr_bpm: number | null;
          hrv_ms: number | null;
          resp_rate_rpm: number | null;
          spo2_avg: number | null;
        }>();
      const nights = results ?? [];
      const avgSleepMinutes = nights.length
        ? Math.round(nights.reduce((sum, n) => sum + (n.sleep_minutes || 0), 0) / nights.length)
        : 0;
      const avgDeepMinutes = nights.length
        ? Math.round(nights.reduce((sum, n) => sum + (n.sleep_deep_minutes || 0), 0) / nights.length)
        : 0;
      const avgRemMinutes = nights.length
        ? Math.round(nights.reduce((sum, n) => sum + (n.sleep_rem_minutes || 0), 0) / nights.length)
        : 0;
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              { nightsCount: nights.length, avgSleepMinutes, avgDeepMinutes, avgRemMinutes, nights },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_workouts",
    {
      title: "Get Workouts",
      description: "Fetch synced workouts with duration, calories, heart rate, and distance.",
      inputSchema: {
        days: z.number().int().min(1).max(90).default(14).describe("Lookback window in days"),
        limit: z.number().int().min(1).max(100).default(30).describe("Maximum workout rows"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days, limit }) => {
      const userId = requireUserId();
      const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
      const { results } = await env.DB.prepare(
        `SELECT date, start_at, type, duration_minutes, calories, avg_bpm, max_bpm, distance_m
         FROM workouts
         WHERE user_id = ? AND date >= ?
         ORDER BY start_at DESC
         LIMIT ?`,
      )
        .bind(userId, cutoff, limit)
        .all();
      return {
        content: [{ type: "text" as const, text: JSON.stringify(results ?? [], null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_nutrition_log",
    {
      title: "Get Nutrition Log",
      description: "Fetch logged meals and daily macro totals (calories, protein, carbs, fat, water).",
      inputSchema: {
        days: z.number().int().min(1).max(30).default(7).describe("Number of recent days"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ days }) => {
      const userId = requireUserId();
      const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
      const [mealsRes, daysRes] = await Promise.all([
        env.DB.prepare(
          `SELECT meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, source
           FROM meals
           WHERE user_id = ? AND date >= ?
           ORDER BY logged_at DESC
           LIMIT 150`,
        )
          .bind(userId, cutoff)
          .all(),
        env.DB.prepare(
          `SELECT date, food_kcal, protein_g, carbs_g, fat_g, water_ml
           FROM daily_health
           WHERE user_id = ? AND date >= ? AND (food_kcal IS NOT NULL OR water_ml IS NOT NULL)
           ORDER BY date DESC`,
        )
          .bind(userId, cutoff)
          .all(),
      ]);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              { dailyTotals: daysRes.results ?? [], meals: mealsRes.results ?? [] },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_health_trends",
    {
      title: "Get 7-day vs 30-day Health Trends",
      description:
        "Compare the user's last 7 days against their 30-day baseline for steps, sleep, RHR, HRV, recovery, strain, and weight.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async () => {
      const userId = requireUserId();
      const { results } = await env.DB.prepare(
        `SELECT date, steps, sleep_minutes, rhr_bpm, hrv_ms, recovery_score, strain_score, weight_kg
         FROM daily_health
         WHERE user_id = ?
         ORDER BY date DESC
         LIMIT 30`,
      )
        .bind(userId)
        .all<Record<string, number | string | null>>();

      const rows = results ?? [];
      const last7 = rows.slice(0, 7);
      const avgOf = (list: Record<string, number | string | null>[], key: string) => {
        const vals = list.map((r) => r[key]).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
        if (!vals.length) return null;
        return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      };
      const metrics = ["steps", "sleep_minutes", "rhr_bpm", "hrv_ms", "recovery_score", "strain_score", "weight_kg"];
      const comparison = Object.fromEntries(
        metrics.map((k) => {
          const avg7 = avgOf(last7, k);
          const avg30 = avgOf(rows, k);
          const delta = avg7 !== null && avg30 !== null ? Math.round((avg7 - avg30) * 10) / 10 : null;
          return [k, { avg7, avg30, delta }];
        }),
      );

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ daysInBaseline: rows.length, daysInRecent: last7.length, comparison }, null, 2),
          },
        ],
      };
    },
  );

  // ---------- WRITE TOOLS (Claude / ChatGPT -> D1 -> synced back to Android phone) ----------
  server.registerTool(
    "log_meal",
    {
      title: "Log Meal & Estimated Calories",
      description:
        "Save a meal (for example after estimating calories & macros from a food photo or text description) to Alifebook D1 so it syncs back to the user's phone Food log.",
      inputSchema: {
        name: z.string().min(1).max(160).describe("Short descriptive name of the meal"),
        kcal: z.number().min(0).max(6000).describe("Estimated calories (kcal)"),
        protein_g: z.number().min(0).max(500).default(0).describe("Protein in grams"),
        carbs_g: z.number().min(0).max(800).default(0).describe("Carbohydrates in grams"),
        fat_g: z.number().min(0).max(400).default(0).describe("Fat in grams"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD (defaults to today)"),
        logged_at: z.string().optional().describe("ISO timestamp (defaults to now)"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ name, kcal, protein_g, carbs_g, fat_g, date, logged_at }) => {
      const userId = requireUserId();
      const d = date ?? todayIsoDate();
      const at = logged_at ?? new Date().toISOString();
      const mealKey = `mcp:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;

      await env.DB.prepare(
        `INSERT INTO meals (user_id, meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, source, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'claude_mcp', CURRENT_TIMESTAMP)`,
      )
        .bind(
          userId,
          mealKey,
          d,
          at,
          name.trim(),
          Math.round(kcal),
          Math.round(protein_g * 10) / 10,
          Math.round(carbs_g * 10) / 10,
          Math.round(fat_g * 10) / 10,
        )
        .run();

      await recalcDailyFoodTotals(env.DB, userId, d);

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              ok: true,
              mealKey,
              date: d,
              name: name.trim(),
              kcal: Math.round(kcal),
              protein_g: Math.round(protein_g * 10) / 10,
              carbs_g: Math.round(carbs_g * 10) / 10,
              fat_g: Math.round(fat_g * 10) / 10,
              note: "Saved to Alifebook cloud. It will appear in the phone's Food log on the next sync.",
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "log_water",
    {
      title: "Log Water Intake",
      description: "Add or set daily water intake (ml) in Alifebook D1 to sync back to the phone.",
      inputSchema: {
        ml: z.number().int().min(0).max(15000).describe("Water amount in millilitres"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD (defaults to today)"),
        mode: z.enum(["add", "set"]).default("add").describe("Add to today's total or replace it"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ ml, date, mode }) => {
      const userId = requireUserId();
      const d = date ?? todayIsoDate();
      const existing = await env.DB.prepare(
        `SELECT water_ml FROM daily_health WHERE user_id = ? AND date = ?`,
      )
        .bind(userId, d)
        .first<{ water_ml: number | null }>();
      const next = mode === "add" ? (existing?.water_ml ?? 0) + ml : ml;

      await env.DB.prepare(
        `INSERT INTO daily_health (user_id, date, water_ml, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id, date) DO UPDATE SET water_ml = excluded.water_ml, updated_at = CURRENT_TIMESTAMP`,
      )
        .bind(userId, d, next)
        .run();

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ ok: true, date: d, water_ml: next }) }],
      };
    },
  );

  server.registerTool(
    "log_weight",
    {
      title: "Log Weight",
      description: "Save a weight reading (kg) for a date in Alifebook D1 to sync back to the phone.",
      inputSchema: {
        weight_kg: z.number().min(20).max(400).describe("Weight in kilograms"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD (defaults to today)"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ weight_kg, date }) => {
      const userId = requireUserId();
      const d = date ?? todayIsoDate();
      const kg = Math.round(weight_kg * 10) / 10;

      await env.DB.prepare(
        `INSERT INTO daily_health (user_id, date, weight_kg, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id, date) DO UPDATE SET weight_kg = excluded.weight_kg, updated_at = CURRENT_TIMESTAMP`,
      )
        .bind(userId, d, kg)
        .run();

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ ok: true, date: d, weight_kg: kg }) }],
      };
    },
  );

  server.registerTool(
    "update_daily_note",
    {
      title: "Update Daily Health Note",
      description: "Save a short daily health note (symptoms, energy, workout reflection) in Alifebook D1.",
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD (defaults to today)"),
        notes: z.string().min(1).max(1000).describe("Note text to save for the date"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ date, notes }) => {
      const userId = requireUserId();
      const d = date ?? todayIsoDate();
      await env.DB.prepare(
        `INSERT INTO daily_health (user_id, date, notes, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id, date) DO UPDATE SET notes = excluded.notes, updated_at = CURRENT_TIMESTAMP`,
      )
        .bind(userId, d, notes.trim())
        .run();
      return {
        content: [{ type: "text" as const, text: JSON.stringify({ ok: true, date: d, notes: notes.trim() }) }],
      };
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
      return Response.json({ ok: true, service: "alifebook-health-mcp", version: "2.0.0" }, { headers: CORS_HEADERS });
    }

    // A) Pull endpoint: GET /api/pull?since=<ISO_OR_SQL_TIMESTAMP>
    // Returns meals logged via Claude/ChatGPT MCP + recent daily water/weight/notes updates for the Android app.
    if (url.pathname === "/api/pull" && request.method === "GET") {
      const authHeader = request.headers.get("Authorization") ?? "";
      const idToken = authHeader.replace(/^Bearer\s+/i, "").trim();
      const user = await verifyGoogleIdToken(idToken, env.GOOGLE_WEB_CLIENT_ID);
      if (!user) {
        return Response.json({ error: "Invalid Google token" }, { status: 401, headers: CORS_HEADERS });
      }

      const sinceParam = url.searchParams.get("since") ?? "1970-01-01 00:00:00";
      const normalizedSince = sinceParam.replace("T", " ").replace("Z", "").slice(0, 19);

      const [mealsRes, dailyRes] = await Promise.all([
        env.DB.prepare(
          `SELECT meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, source, updated_at
           FROM meals
           WHERE user_id = ? AND source = 'claude_mcp' AND updated_at > ?
           ORDER BY logged_at ASC
           LIMIT 200`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
        env.DB.prepare(
          `SELECT date, water_ml, weight_kg, notes, updated_at
           FROM daily_health
           WHERE user_id = ? AND updated_at > ?
           ORDER BY date DESC
           LIMIT 60`,
        )
          .bind(user.userId, normalizedSince)
          .all(),
      ]);

      return Response.json(
        {
          ok: true,
          pulledAt: new Date().toISOString().replace("T", " ").slice(0, 19),
          meals: mealsRes.results ?? [],
          daily: dailyRes.results ?? [],
        },
        { headers: CORS_HEADERS },
      );
    }

    // B) Android full push sync endpoint: POST /api/sync
    if (url.pathname === "/api/sync" && request.method === "POST") {
      const authHeader = request.headers.get("Authorization") ?? "";
      const idToken = authHeader.replace(/^Bearer\s+/i, "").trim();
      const user = await verifyGoogleIdToken(idToken, env.GOOGLE_WEB_CLIENT_ID);
      if (!user) {
        return Response.json({ error: "Invalid Google token" }, { status: 401, headers: CORS_HEADERS });
      }

      const body = (await request.json().catch(() => null)) as {
        records?: DailyRecordInput[];
        workouts?: WorkoutInput[];
        meals?: MealInput[];
        labs?: LabRecordInput[];
        bodyScans?: BodyScanInput[];
        profileContext?: ProfileContextInput;
      } | null;

      if (!body) {
        return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: CORS_HEADERS });
      }

      const records = (Array.isArray(body.records) ? body.records : []).filter((r) => isValidDateKey(r?.date)).slice(0, 90);
      const workouts = (Array.isArray(body.workouts) ? body.workouts : [])
        .filter((w) => isValidDateKey(w?.date) && typeof w?.startAt === "string" && typeof w?.type === "string")
        .slice(0, 200);
      const meals = (Array.isArray(body.meals) ? body.meals : [])
        .filter((m) => isValidDateKey(m?.date) && typeof m?.loggedAt === "string" && typeof m?.name === "string")
        .slice(0, 250);
      const labs = (Array.isArray(body.labs) ? body.labs : [])
        .filter((l) => typeof l?.recordKey === "string" && typeof l?.markerName === "string" && l?.value !== undefined)
        .slice(0, 300);
      const bodyScans = (Array.isArray(body.bodyScans) ? body.bodyScans : [])
        .filter((s) => typeof s?.scanKey === "string" && isValidDateKey(s?.date))
        .slice(0, 50);

      const statements: D1PreparedStatement[] = [];

      if (records.length > 0) {
        const stmt = env.DB.prepare(
          `INSERT INTO daily_health (
            user_id, date, steps, sleep_minutes, sleep_deep_minutes, sleep_rem_minutes, sleep_light_minutes,
            sleep_score, recovery_score, strain_score, rhr_bpm, hrv_ms, avg_heart_rate, resp_rate_rpm,
            spo2_avg, stress_score, calories_burned, food_kcal, protein_g, carbs_g, fat_g, water_ml,
            weight_kg, notes, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id, date) DO UPDATE SET
            steps = excluded.steps,
            sleep_minutes = excluded.sleep_minutes,
            sleep_deep_minutes = excluded.sleep_deep_minutes,
            sleep_rem_minutes = excluded.sleep_rem_minutes,
            sleep_light_minutes = excluded.sleep_light_minutes,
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
              user.userId,
              r.date,
              r.steps ?? 0,
              r.sleepMinutes ?? 0,
              r.sleepDeepMinutes ?? 0,
              r.sleepRemMinutes ?? 0,
              r.sleepLightMinutes ?? 0,
              r.sleepScore ?? null,
              r.recoveryScore ?? null,
              r.strainScore ?? null,
              r.rhrBpm ?? null,
              r.hrvMs ?? null,
              r.avgHeartRate ?? null,
              r.respRateRpm ?? null,
              r.spo2Avg ?? null,
              r.stressScore ?? null,
              r.calories ?? 0,
              r.foodKcal ?? null,
              r.proteinG ?? null,
              r.carbsG ?? null,
              r.fatG ?? null,
              r.waterMl ?? null,
              r.weightKg ?? null,
              r.notes ?? null,
            ),
          );
        }
      }

      if (workouts.length > 0) {
        const wStmt = env.DB.prepare(
          `INSERT INTO workouts (
            user_id, workout_key, date, start_at, type, duration_minutes, calories, avg_bpm, max_bpm, distance_m, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id, workout_key) DO UPDATE SET
            duration_minutes = excluded.duration_minutes,
            calories = excluded.calories,
            avg_bpm = excluded.avg_bpm,
            max_bpm = excluded.max_bpm,
            distance_m = excluded.distance_m,
            updated_at = CURRENT_TIMESTAMP`,
        );
        for (const w of workouts) {
          statements.push(
            wStmt.bind(
              user.userId,
              w.workoutKey ?? `${w.startAt}|${w.type}`,
              w.date,
              w.startAt,
              w.type,
              w.durationMinutes ?? 0,
              w.calories ?? null,
              w.avgBpm ?? null,
              w.maxBpm ?? null,
              w.distanceM ?? null,
            ),
          );
        }
      }

      if (meals.length > 0) {
        const mStmt = env.DB.prepare(
          `INSERT INTO meals (
            user_id, meal_key, date, logged_at, name, kcal, protein_g, carbs_g, fat_g, source, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id, meal_key) DO UPDATE SET
            name = excluded.name,
            kcal = excluded.kcal,
            protein_g = excluded.protein_g,
            carbs_g = excluded.carbs_g,
            fat_g = excluded.fat_g,
            source = excluded.source,
            updated_at = CURRENT_TIMESTAMP`,
        );
        for (const m of meals) {
          statements.push(
            mStmt.bind(
              user.userId,
              m.mealKey ?? `${m.loggedAt}|${m.name.slice(0, 32)}`,
              m.date,
              m.loggedAt,
              m.name,
              m.kcal ?? 0,
              m.proteinG ?? 0,
              m.carbsG ?? 0,
              m.fatG ?? 0,
              m.source ?? null,
            ),
          );
        }
      }

      if (labs.length > 0) {
        const lStmt = env.DB.prepare(
          `INSERT INTO lab_records (
            user_id, record_key, panel_code, panel_name, date, marker_name, value, unit, ref_lo, ref_hi, ref_range, status, source, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id, record_key) DO UPDATE SET
            panel_code = excluded.panel_code,
            panel_name = excluded.panel_name,
            date = excluded.date,
            marker_name = excluded.marker_name,
            value = excluded.value,
            unit = excluded.unit,
            ref_lo = excluded.ref_lo,
            ref_hi = excluded.ref_hi,
            ref_range = excluded.ref_range,
            status = excluded.status,
            source = excluded.source,
            updated_at = CURRENT_TIMESTAMP`,
        );
        for (const l of labs) {
          statements.push(
            lStmt.bind(
              user.userId,
              l.recordKey,
              l.panelCode ?? null,
              l.panelName ?? null,
              l.date ?? null,
              l.markerName,
              String(l.value),
              l.unit ?? null,
              l.refLo ?? null,
              l.refHi ?? null,
              l.refRange ?? null,
              l.status ?? null,
              l.source ?? null,
            ),
          );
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
            weight_kg = excluded.weight_kg,
            bmi = excluded.bmi,
            body_fat_pct = excluded.body_fat_pct,
            muscle_rate_pct = excluded.muscle_rate_pct,
            body_water_pct = excluded.body_water_pct,
            bone_mass_kg = excluded.bone_mass_kg,
            bmr_kcal = excluded.bmr_kcal,
            metabolic_age = excluded.metabolic_age,
            visceral_fat = excluded.visceral_fat,
            subcutaneous_fat_pct = excluded.subcutaneous_fat_pct,
            protein_mass_kg = excluded.protein_mass_kg,
            muscle_mass_kg = excluded.muscle_mass_kg,
            fat_free_weight_kg = excluded.fat_free_weight_kg,
            skeletal_muscle_mass_kg = excluded.skeletal_muscle_mass_kg,
            ideal_weight_kg = excluded.ideal_weight_kg,
            water_weight_kg = excluded.water_weight_kg,
            fat_mass_kg = excluded.fat_mass_kg,
            body_score = excluded.body_score,
            obesity_level = excluded.obesity_level,
            obesity_grade = excluded.obesity_grade,
            labels_json = excluded.labels_json,
            about_json = excluded.about_json,
            updated_at = CURRENT_TIMESTAMP`,
        );
        for (const s of bodyScans) {
          statements.push(
            sStmt.bind(
              user.userId,
              s.scanKey,
              s.date,
              s.atMs ?? null,
              s.weightKg ?? null,
              s.bmi ?? null,
              s.bodyFatPct ?? null,
              s.muscleRatePct ?? null,
              s.bodyWaterPct ?? null,
              s.boneMassKg ?? null,
              s.bmrKcal ?? null,
              s.metabolicAge ?? null,
              s.visceralFat ?? null,
              s.subcutaneousFatPct ?? null,
              s.proteinMassKg ?? null,
              s.muscleMassKg ?? null,
              s.fatFreeWeightKg ?? null,
              s.skeletalMuscleMassKg ?? null,
              s.idealWeightKg ?? null,
              s.waterWeightKg ?? null,
              s.fatMassKg ?? null,
              s.bodyScore ?? null,
              s.obesityLevel ?? null,
              s.obesityGrade ?? null,
              s.labelsJson ?? null,
              s.aboutJson ?? null,
            ),
          );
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

      // D1 batch limit safety: run in chunks of 80 statements.
      for (let i = 0; i < statements.length; i += 80) {
        await env.DB.batch(statements.slice(i, i + 80));
      }

      console.log(
        JSON.stringify({
          event: "health_sync_v2",
          userId: user.userId,
          records: records.length,
          workouts: workouts.length,
          meals: meals.length,
          labs: labs.length,
          bodyScans: bodyScans.length,
          hasProfile: !!body.profileContext,
        }),
      );

      return Response.json(
        {
          ok: true,
          synced: records.length,
          workouts: workouts.length,
          meals: meals.length,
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
    <p>Sign in with the <strong>same Google account</strong> you use in Alifebook Android to grant access to your synced vitals, labs, body composition, and meal logging.</p>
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
