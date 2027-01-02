/**
 * Client-side wrapper for OpenAI's Sign in with ChatGPT (Open-Source Plan Usage) flow.
 * Runs 100% on the Android phone (no server, no Cloudflare, no client secret) using
 * `ChatGptAuthPlugin.kt` (Chrome Custom Tabs + 127.0.0.1 loopback + PKCE).
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

const ENABLED_KEY = 'health.chatgpt.enabled';
const MODEL_KEY = 'health.chatgpt.model';
const EMAIL_KEY = 'health.chatgpt.email';
const CONNECTED_KEY = 'health.chatgpt.connected';

const DEFAULT_MODEL = 'gpt-4o-mini';

interface NativeChatGptAuth {
  getStatus(): Promise<{ connected: boolean; email: string; expiresAt: number; clientId: string }>;
  signIn(): Promise<{ connected: boolean; accessToken: string; expiresAt: number; clientId: string; email: string }>;
  getAccessToken(): Promise<{ accessToken: string; expiresAt: number }>;
  signOut(): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'statusChanged',
    listenerFunc: (info: { connected: boolean; email: string; expiresAt: number; clientId: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const NativeChatGpt = registerPlugin<NativeChatGptAuth>('ChatGptAuth');

export interface ChatGptSnapshot {
  connected: boolean;
  enabled: boolean;
  email: string;
  model: string;
  native: boolean;
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function subscribeChatGpt(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readBool(key: string, fallback = false): boolean {
  try {
    const v = localStorage.getItem(key);
    if (v === null) return fallback;
    return v === '1';
  } catch {
    return fallback;
  }
}

function readStr(key: string, fallback = ''): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStr(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

let cachedSnapshot: ChatGptSnapshot | null = null;
function buildSnapshot(): ChatGptSnapshot {
  return {
    connected: readBool(CONNECTED_KEY, false),
    enabled: readBool(ENABLED_KEY, false),
    email: readStr(EMAIL_KEY, ''),
    model: readStr(MODEL_KEY, DEFAULT_MODEL) || DEFAULT_MODEL,
    native: Capacitor.isNativePlatform(),
  };
}

export function getChatGptSnapshot(): ChatGptSnapshot {
  if (!cachedSnapshot) cachedSnapshot = buildSnapshot();
  return cachedSnapshot;
}

function refreshSnapshot() {
  cachedSnapshot = buildSnapshot();
  notify();
}

export function chatgptCoachOn(): boolean {
  const s = getChatGptSnapshot();
  return s.native && s.connected && s.enabled;
}

export function setChatGptEnabled(enabled: boolean): void {
  writeStr(ENABLED_KEY, enabled ? '1' : '0');
  refreshSnapshot();
}

export function setChatGptModel(model: string): void {
  writeStr(MODEL_KEY, model.trim() || DEFAULT_MODEL);
  refreshSnapshot();
}

let listenerWired = false;
function wireNativeListener() {
  if (listenerWired || !Capacitor.isNativePlatform()) return;
  listenerWired = true;
  void NativeChatGpt.addListener('statusChanged', (info) => {
    writeStr(CONNECTED_KEY, info.connected ? '1' : '0');
    if (info.connected) writeStr(ENABLED_KEY, '1');
    if (info.email) writeStr(EMAIL_KEY, info.email);
    refreshSnapshot();
  }).catch(() => undefined);
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', () => void syncChatGptStatus());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void syncChatGptStatus();
    });
  }
}

export async function syncChatGptStatus(): Promise<ChatGptSnapshot> {
  wireNativeListener();
  if (!Capacitor.isNativePlatform()) return getChatGptSnapshot();
  try {
    const wasConnected = readBool(CONNECTED_KEY, false);
    const st = await NativeChatGpt.getStatus();
    writeStr(CONNECTED_KEY, st.connected ? '1' : '0');
    if (st.connected && !wasConnected) {
      // Freshly connected on the native side — turn Coach routing on automatically.
      writeStr(ENABLED_KEY, '1');
    }
    if (st.email) writeStr(EMAIL_KEY, st.email);
    if (!st.connected) writeStr(ENABLED_KEY, '0');
    refreshSnapshot();
  } catch {
    /* plugin unavailable or web build */
  }
  return getChatGptSnapshot();
}

export async function signInWithChatGpt(): Promise<ChatGptSnapshot> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Continue with ChatGPT runs in the Android app using Chrome Custom Tabs.');
  }
  const res = await NativeChatGpt.signIn();
  writeStr(CONNECTED_KEY, res.connected ? '1' : '0');
  writeStr(ENABLED_KEY, res.connected ? '1' : '0');
  if (res.email) writeStr(EMAIL_KEY, res.email);
  refreshSnapshot();
  return getChatGptSnapshot();
}

export async function signOutChatGpt(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await NativeChatGpt.signOut().catch(() => undefined);
  }
  writeStr(CONNECTED_KEY, '0');
  writeStr(ENABLED_KEY, '0');
  writeStr(EMAIL_KEY, '');
  refreshSnapshot();
}

/** Fetch the models available on the user's connected ChatGPT plan (`GET /v1/models`). */
export async function fetchChatGptModels(): Promise<string[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const { accessToken } = await NativeChatGpt.getAccessToken();
  const res = await fetch('https://api.openai.com/v1/models', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Could not load ChatGPT models (HTTP ${res.status})`);
  const json = (await res.json()) as { data?: { id?: string }[] };
  return (json.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
    .sort();
}

export type ResponsesContentPart =
  | { type: 'input_text'; text: string }
  | { type: 'input_image'; image_url: string }
  | { type: 'input_file'; filename: string; file_data: string };

export interface ResponsesMessage {
  role: 'developer' | 'user' | 'assistant';
  content: string | ResponsesContentPart[];
}

export interface ChatGptStreamRequest {
  /** Top-level instructions (never use role: "system" on Sign in with ChatGPT plan tokens). */
  instructions?: string;
  input: string | ResponsesMessage[];
}

/**
 * Stream a response from OpenAI's Responses API (`POST /v1/responses`) using the user's ChatGPT plan token.
 * Strictly obeys OpenAI's SIWC plan-sharing payload rules: `stream: true`, `store: false`,
 * no `role: "system"`, and no tuning params (`temperature`, `max_output_tokens`, `top_p`, `metadata`, `user`).
 */
export async function askChatGptStream(
  req: string | ChatGptStreamRequest,
  onText?: (soFar: string) => void,
): Promise<{ text: string; model: string }> {
  const { accessToken } = await NativeChatGpt.getAccessToken();
  const model = getChatGptSnapshot().model || DEFAULT_MODEL;
  const payload = typeof req === 'string' ? { input: req } : req;

  const body: Record<string, unknown> = {
    model,
    input: payload.input,
    stream: true,
    store: false,
  };
  if (payload.instructions) {
    body.instructions = payload.instructions;
  }

  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ChatGPT request failed (HTTP ${res.status})${errText ? `: ${errText.slice(0, 200)}` : ''}`);
  }

  const ct = res.headers.get('content-type') ?? '';
  if (!ct.includes('text/event-stream') || !res.body) {
    const json = (await res.json()) as { output_text?: string; output?: { content?: { type?: string; text?: string }[] }[] };
    const text =
      json.output_text ??
      json.output?.flatMap((o) => o.content ?? []).map((c) => c.text ?? '').join('') ??
      '';
    onText?.(text);
    return { text, model };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() ?? '';
    for (const block of events) {
      const dataLines = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim());
      for (const raw of dataLines) {
        if (!raw || raw === '[DONE]') continue;
        try {
          const ev = JSON.parse(raw) as { type?: string; delta?: string; text?: string };
          if (ev.type === 'response.output_text.delta' && typeof ev.delta === 'string') {
            fullText += ev.delta;
            onText?.(fullText);
          } else if (ev.type === 'response.output_text.done' && typeof ev.text === 'string' && !fullText) {
            fullText = ev.text;
            onText?.(fullText);
          }
        } catch {
          /* ignore non-JSON keepalive frames */
        }
      }
    }
  }

  return { text: fullText, model };
}
