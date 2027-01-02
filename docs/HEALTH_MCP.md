# Health MCP & AI Cloud Sync

Alifebook supports optional, read-only sharing of synced Health Connect & app health summaries with AI agents (Claude & ChatGPT) using **Google Sign-In + Cloudflare Workers + D1 + KV + `@cloudflare/workers-oauth-provider`** — with no Clerk or third-party auth service.

## Architecture
1. **Identity Link:** Both Android (`Credential Manager` with `setServerClientId`) and the Worker `/authorize` consent page use the same **Google Web Client ID**, so Google returns ID tokens with the same permanent `sub` user ID.
2. **Android → D1 (`POST /api/sync`):** `HealthSyncPlugin.kt` + `HealthSyncWorker.kt` (every 6 hours via WorkManager) push serialized health summaries from [mcpSync.ts](../src/health/data/mcpSync.ts) to `health_db`.
3. **Claude / ChatGPT → MCP (`/mcp`):** Users approve read-only `health:read` access on `/authorize`; `@cloudflare/workers-oauth-provider` issues OAuth 2.1 tokens stored in `OAUTH_KV`, and MCP tools query D1 scoped to `user_id`.

## Live Configuration
| Resource | Value |
| --- | --- |
| Worker URL | `https://health-mcp.opendots.workers.dev` |
| MCP Endpoint | `https://health-mcp.opendots.workers.dev/mcp` |
| Sync Endpoint | `https://health-mcp.opendots.workers.dev/api/sync` |
| Health Check | `https://health-mcp.opendots.workers.dev/api/health` |
| `OAUTH_KV` ID | `fb49dddf8e3f4402896a2fffa76d89b4` |
| `health_db` D1 ID | `b6c51beb-79e5-40fc-86e8-9f70762933b3` |
| Android Package | `com.opendots.lifebook` |
| Web Client ID | `899269278702-h7fo3atllq63amfe0b1b2p8ne23ofae7.apps.googleusercontent.com` |
| Android Client ID | `899269278702-153nbf8obnihvanest9celr0koh9bto9.apps.googleusercontent.com` |

> Never commit the Google OAuth Client Secret (`GOCSPX-...`). This ID-token flow does not use it.

## D1 Tables (`health-mcp/schema.sql`)
- `daily_health`: steps, sleep minutes & stages (deep/REM/light), sleep/recovery/strain scores, RHR, HRV, avg HR, respiratory rate, SpO2, stress, calories burned, food macros, water, weight, notes.
- `workouts`: start time, type, duration, calories, avg/max BPM, distance.
- `meals`: logged timestamp, name, calories, protein, carbs, fat, source.

## MCP Tools (`health:read`)
- `get_health_metrics`
- `get_sleep_summary`
- `get_workouts`
- `get_nutrition_log`
- `get_health_trends` (7-day vs 30-day delta comparison)

## Android & UI Files
- `android/app/src/main/java/com/expensetracker/app/HealthSyncPlugin.kt`
- `android/app/src/main/java/com/expensetracker/app/HealthSyncWorker.kt`
- `src/health/data/mcpSync.ts`
- `src/health/react/screens/more/AgentSyncCard.tsx`
- `health-mcp/` (Cloudflare Worker, schema, config, README)

## Testing
- Live health check: `curl https://health-mcp.opendots.workers.dev/api/health`
- MCP Inspector: `npx @modelcontextprotocol/inspector@latest` → connect to `https://health-mcp.opendots.workers.dev/mcp`
- Claude: **Customize → Connectors → Add custom connector** → paste `https://health-mcp.opendots.workers.dev/mcp`
