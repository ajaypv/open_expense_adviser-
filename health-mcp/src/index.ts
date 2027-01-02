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

/** Verify a Google ID token (from Android Credential Manager or Web GSI button). */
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

function createHealthMcpServer(env: Env): McpServer {
  const server = new McpServer({
    name: "Alifebook Health",
    version: "1.0.0",
  });

  server.registerTool(
    "get_health_metrics",
    {
      title: "Get Daily Health Metrics",
      description:
        "Fetch synced daily health summaries including steps, sleep duration and stages, recovery, strain, RHR, HRV, SpO2, stress, nutrition, water, and weight.",
      inputSchema: {
        days: z.number().int().min(1).max(90).default(7).describe("Number of recent days to return"),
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
        content: [{ type: "text", text: JSON.stringify(results ?? [], null, 2) }],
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
            type: "text",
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
        content: [{ type: "text", text: JSON.stringify(results ?? [], null, 2) }],
      };
    },
  );

  server.registerTool(
    "get_nutrition_log",
    {
      title: "Get Nutrition Log",
      description: "Fetch logged meals and daily macro totals (calories, protein, carbs, fat).",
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
          `SELECT date, logged_at, name, kcal, protein_g, carbs_g, fat_g, source
           FROM meals
           WHERE user_id = ? AND date >= ?
           ORDER BY logged_at DESC
           LIMIT 100`,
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
            type: "text",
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

  return server;
}

const defaultHandler = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // A) Health check / quick status
    if (url.pathname === "/api/health" && request.method === "GET") {
      return Response.json({ ok: true, service: "alifebook-health-mcp" }, { headers: CORS_HEADERS });
    }

    // B) Android sync endpoint: POST /api/sync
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
      } | null;

      if (!body) {
        return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: CORS_HEADERS });
      }

      const records = (Array.isArray(body.records) ? body.records : [])
        .filter((r) => isValidDateKey(r?.date))
        .slice(0, 90);
      const workouts = (Array.isArray(body.workouts) ? body.workouts : [])
        .filter((w) => isValidDateKey(w?.date) && typeof w?.startAt === "string" && typeof w?.type === "string")
        .slice(0, 200);
      const meals = (Array.isArray(body.meals) ? body.meals : [])
        .filter((m) => isValidDateKey(m?.date) && typeof m?.loggedAt === "string" && typeof m?.name === "string")
        .slice(0, 200);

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
            sleep_score = excluded.sleep_score,
            recovery_score = excluded.recovery_score,
            strain_score = excluded.strain_score,
            rhr_bpm = excluded.rhr_bpm,
            hrv_ms = excluded.hrv_ms,
            avg_heart_rate = excluded.avg_heart_rate,
            resp_rate_rpm = excluded.resp_rate_rpm,
            spo2_avg = excluded.spo2_avg,
            stress_score = excluded.stress_score,
            calories_burned = excluded.calories_burned,
            food_kcal = excluded.food_kcal,
            protein_g = excluded.protein_g,
            carbs_g = excluded.carbs_g,
            fat_g = excluded.fat_g,
            water_ml = excluded.water_ml,
            weight_kg = excluded.weight_kg,
            notes = excluded.notes,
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
          const key = w.workoutKey ?? `${w.startAt}|${w.type}`;
          statements.push(
            wStmt.bind(
              user.userId,
              key,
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
          const key = m.mealKey ?? `${m.loggedAt}|${m.name.slice(0, 32)}`;
          statements.push(
            mStmt.bind(
              user.userId,
              key,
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

      if (statements.length > 0) {
        await env.DB.batch(statements);
      }

      console.log(
        JSON.stringify({
          event: "health_sync",
          userId: user.userId,
          records: records.length,
          workouts: workouts.length,
          meals: meals.length,
        }),
      );

      return Response.json(
        {
          ok: true,
          synced: records.length,
          workouts: workouts.length,
          meals: meals.length,
          email: user.email,
        },
        { headers: CORS_HEADERS },
      );
    }

    // C) OAuth consent screen (GET /authorize)
    // Uses redirect mode (data-ux_mode="redirect" + cookie) instead of popup mode
    // so it works cleanly inside Android Chrome Custom Tabs without getting stuck on /gsi/transform.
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
    <p>Sign in with the <strong>same Google account</strong> you use in Alifebook Android to grant read-only access to your synced health summaries.</p>
    <div id="g_id_onload"
         data-client_id="${clientId}"
         data-ux_mode="redirect"
         data-login_uri="${loginUri}"
         data-auto_prompt="false"></div>
    <div class="btn-wrap">
      <div class="g_id_signin" data-type="standard" data-size="large" data-theme="filled_black" data-shape="pill"></div>
    </div>
    <p class="note">Read-only scope: health:read. You can revoke access anytime.</p>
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

    // D) Complete OAuth approval (POST /authorize or POST /authorize/callback from Google redirect mode)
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
      scopesSupported: ["health:read"],
      resourceMetadata: {
        resource: `${origin}/mcp`,
        authorization_servers: [origin],
      },
      requiredScopes: ["health:read"],
    });
    return provider.fetch(request, env as never, ctx);
  },
} satisfies ExportedHandler<Env>;
