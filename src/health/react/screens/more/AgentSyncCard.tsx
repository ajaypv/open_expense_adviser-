import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { errText } from '../../../core/util';
import { toast } from '../../../core/notify';
import {
  disconnectMcpSync,
  loadMcpSyncSettings,
  normalizeWorkerUrl,
  saveMcpSyncSettings,
  signInAndSyncMcp,
  syncMcpNow,
  type McpSyncSettings,
} from '../../../data/mcpSync';
import { useHealth } from '../../HealthProvider';
import { HButton, HCard, HCardHead } from '../../ui';
import { Field, Small } from './common';
import { inputClass } from './formUtil';

/**
 * Opt-in cloud sync card for linking Alifebook Health to Claude & ChatGPT via a user's
 * self-hosted Cloudflare Worker (`health-mcp`) using Google Sign-In directly (no Clerk).
 */
export function AgentSyncCard() {
  const { data } = useHealth();
  const [settings, setSettings] = useState<McpSyncSettings>(() => loadMcpSyncSettings());
  const [editing, setEditing] = useState(false);
  const [workerUrl, setWorkerUrl] = useState(settings.workerUrl);
  const [clientId, setClientId] = useState(settings.webClientId);
  const [busy, setBusy] = useState(false);

  const cleanUrl = normalizeWorkerUrl(settings.workerUrl);
  const mcpUrl = cleanUrl ? `${cleanUrl}/mcp` : '';
  const isNative = Capacitor.isNativePlatform();

  function saveConfig() {
    const next: McpSyncSettings = {
      ...settings,
      workerUrl: normalizeWorkerUrl(workerUrl),
      webClientId: clientId.trim(),
    };
    saveMcpSyncSettings(next);
    setSettings(next);
    setEditing(false);
    toast('Saved sync settings');
  }

  async function onConnect() {
    setBusy(true);
    try {
      const res = await signInAndSyncMcp(data, settings.workerUrl, settings.webClientId);
      setSettings(res.settings);
      const extras: string[] = [];
      if (res.labsSynced > 0) extras.push(`${res.labsSynced} labs`);
      if (res.bodyScansSynced > 0) extras.push(`${res.bodyScansSynced} scans`);
      if (res.pulledMeals > 0) extras.push(`${res.pulledMeals} meals imported`);
      toast(extras.length ? `Synced (${extras.join(', ')}) · auto-sync on` : 'Connected (one-time Google Sign-In) · auto-sync on');
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function onSyncNow() {
    setBusy(true);
    try {
      const res = await syncMcpNow(data, settings);
      setSettings(res.settings);
      const extras: string[] = [];
      if (res.labsSynced > 0) extras.push(`${res.labsSynced} labs`);
      if (res.bodyScansSynced > 0) extras.push(`${res.bodyScansSynced} scans`);
      if (res.pulledMeals > 0) extras.push(`${res.pulledMeals} meals imported`);
      if (res.pulledWater > 0) extras.push(`${res.pulledWater} water logs`);
      if (res.pulledMeds > 0) extras.push(`${res.pulledMeds} meds`);
      if (res.pulledConds > 0) extras.push(`${res.pulledConds} conditions`);
      if (res.updatedDays > 0) extras.push(`${res.updatedDays} days updated`);
      toast(extras.length ? `Synced: ${extras.join(', ')}` : 'Health data synced');
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function onDisconnect() {
    setBusy(true);
    try {
      const next = await disconnectMcpSync(settings);
      setSettings(next);
      toast('Disconnected AI Cloud Sync');
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function copyMcpLink() {
    if (!mcpUrl) {
      toast('Add your Worker URL first');
      return;
    }
    try {
      await navigator.clipboard.writeText(mcpUrl);
      toast('Copied Claude MCP link');
    } catch {
      toast(mcpUrl);
    }
  }

  const lastSyncText = settings.lastSyncAt
    ? new Date(settings.lastSyncAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Never synced';

  return (
    <HCard>
      <HCardHead icon="assistant" label="AI Cloud Sync (Claude & ChatGPT)" />
      <p className="mt-1.5 font-semibold text-ink">
        {settings.enabled && settings.email ? `Connected as ${settings.email}` : 'Not connected'}
      </p>
      <div className="mt-1">
        <Small>
          {settings.enabled
            ? `One-time Google Sign-In active. Auto-syncs silently on open, after logs & hourly (even locked): vitals, sleep, meals, water timing, labs, body scans, prescriptions & conditions. Last sync: ${lastSyncText}.`
            : 'Optional: sign in with Google once (no Clerk) to link your Cloudflare health-mcp Worker for popup-free auto-sync and full Claude/ChatGPT read & edit access.'}
        </Small>
      </div>

      {editing ? (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveConfig();
          }}
        >
          <Field id="mcp-worker-url" label="Cloudflare Worker URL">
            <input
              id="mcp-worker-url"
              type="url"
              autoComplete="off"
              value={workerUrl}
              onChange={(e) => setWorkerUrl(e.target.value)}
              placeholder="https://health-mcp.your-subdomain.workers.dev"
              className={inputClass}
            />
          </Field>
          <Field id="mcp-web-client-id" label="Google Web Client ID">
            <input
              id="mcp-web-client-id"
              type="text"
              autoComplete="off"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="123456-abc.apps.googleusercontent.com"
              className={inputClass}
            />
          </Field>
          <div className="flex gap-2">
            <HButton type="submit" className="flex-1">
              Save
            </HButton>
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                setEditing(false);
                setWorkerUrl(settings.workerUrl);
                setClientId(settings.webClientId);
              }}
            >
              Cancel
            </HButton>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex gap-2">
            <HButton tone="soft" className="flex-1" onClick={() => setEditing(true)} disabled={busy}>
              {cleanUrl && settings.webClientId ? 'Edit setup' : 'Configure Worker'}
            </HButton>
            {mcpUrl && (
              <HButton tone="soft" className="flex-1" onClick={() => void copyMcpLink()} disabled={busy}>
                Copy MCP link
              </HButton>
            )}
          </div>
          {cleanUrl && settings.webClientId && (
            <div className="flex gap-2">
              {settings.enabled ? (
                <>
                  <HButton className="flex-1" onClick={() => void onSyncNow()} disabled={busy || !isNative}>
                    {busy ? 'Syncing…' : 'Sync now'}
                  </HButton>
                  <HButton tone="soft" className="flex-1" onClick={() => void onDisconnect()} disabled={busy}>
                    Disconnect
                  </HButton>
                </>
              ) : (
                <HButton className="flex-1" onClick={() => void onConnect()} disabled={busy}>
                  {busy ? 'Connecting…' : isNative ? 'Sign in with Google & Sync' : 'Android only (Sign in)'}
                </HButton>
              )}
            </div>
          )}
        </div>
      )}
    </HCard>
  );
}
