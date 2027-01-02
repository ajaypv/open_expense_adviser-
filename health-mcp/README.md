# Alifebook Health MCP Worker

Live, zero-Clerk Cloudflare Workers MCP server for sharing Alifebook Health summaries with Claude & ChatGPT using Google Sign-In directly.

## Live Deployment
- **Worker URL:** `https://health-mcp.opendots.workers.dev`
- **Health check:** `https://health-mcp.opendots.workers.dev/api/health`
- **Android Sync API:** `https://health-mcp.opendots.workers.dev/api/sync`
- **MCP Endpoint (Claude / ChatGPT):** `https://health-mcp.opendots.workers.dev/mcp`
- **OAuth 2.1 Discovery:** `https://health-mcp.opendots.workers.dev/.well-known/oauth-authorization-server`
- **Cloudflare Account Subdomain:** `opendots`
- **KV Namespace (`OAUTH_KV`):** `fb49dddf8e3f4402896a2fffa76d89b4`
- **D1 Database (`health_db`):** `b6c51beb-79e5-40fc-86e8-9f70762933b3`
- **Current Version ID:** `97d196bc-d510-4030-9f9c-566e8ad4c467`

## Google Cloud OAuth Client IDs
*(Client Secret is intentionally never stored in git — the Google ID-token + Credential Manager flow only requires the public Web Client ID.)*
- **Web Client ID** (used by both Worker `GOOGLE_WEB_CLIENT_ID` and Android `setServerClientId`):
  `899269278702-h7fo3atllq63amfe0b1b2p8ne23ofae7.apps.googleusercontent.com`
- **Android Client ID** (package `com.opendots.lifebook` + SHA-1; matched automatically by Google):
  `899269278702-153nbf8obnihvanest9celr0koh9bto9.apps.googleusercontent.com`
- **Authorized JavaScript origin (Web Client ID):** `https://health-mcp.opendots.workers.dev`

## Connect in Alifebook Android
1. Open **Health → More → AI → AI Cloud Sync (Claude & ChatGPT)**.
2. Worker URL and Google Web Client ID are already pre-filled.
3. Tap **Sign in with Google & Sync** (schedules 6-hour background sync via WorkManager + Credential Manager).
4. Tap **Copy MCP link** and paste `https://health-mcp.opendots.workers.dev/mcp` into Claude under **Customize → Connectors → Add custom connector**.

## Local Development & Redeploy
```powershell
cd health-mcp
npm install
npm run typecheck
npx wrangler login   # once per machine
npm run deploy
```

## MCP Tools Exposed (`health:read`)
- `get_health_metrics` — daily steps, sleep & stages, recovery, strain, RHR, HRV, SpO2, stress, nutrition, water, weight
- `get_sleep_summary` — recent nights and deep/REM/light averages
- `get_workouts` — synced workouts with HR, calories & distance
- `get_nutrition_log` — logged meals & macro totals
- `get_health_trends` — 7-day vs 30-day trend comparisons
