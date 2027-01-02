/**
 * Calories from Google Gemini: from a photo of food, or from a web search ("grounded" in Google Search).
 * The API key is the user's own, saved only in this phone's local storage. Photos and text go to Google.
 */
import { askChatGptStream, chatgptCoachOn } from './chatgptAuth';
import { scrubPii } from './piiScrubber';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
/**
 * Cheapest first, because the free tier has the most room on Flash-Lite and a benchmark found it nearly as accurate as Flash
 * for food photos. The first one the key can use is picked; "Model" in the food settings overrides it.
 */
export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite',
  'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-2.5-flash',
];

const KEY_KEY = 'h2ai.gemini.key';
const MODEL_KEY = 'h2ai.gemini.model';
const read = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const write = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* blocked */ } };

export const apiKey = { get: () => read(KEY_KEY), set: (v: string) => write(KEY_KEY, v.trim()), clear: () => { write(KEY_KEY, ''); write(MODEL_KEY, ''); } };
export const modelOverride = { get: () => read(MODEL_KEY), set: (v: string) => write(MODEL_KEY, v.trim()) };

// ---------- Vercel AI Gateway: an optional second way to reach a model, used by the chat ----------
const GATEWAY_KEY = 'h2ai.gateway.key';
const GATEWAY_MODEL = 'h2ai.gateway.model';
export const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1';
/** Models worth offering in the chat's picker, as the gateway names them (provider/model). The first is the one used until another is picked. */
export const GATEWAY_MODELS = ['google/gemini-2.5-flash', 'google/gemini-2.5-flash-lite', 'google/gemini-3-flash', 'openai/gpt-5-mini', 'openai/gpt-5-nano', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'anthropic/claude-haiku-4.5'];
/**
 * Free test models on the gateway (priced at zero, all of them reasoning models, some in early "alpha"). They are in the picker only: they are
 * never one of the models tried automatically when another one fails, so a question is only sent to one of them when the person picks it.
 */
export const FREE_MODELS = ['stealth/tinsel-alpha', 'recursive/flint-v1.1', 'reflection/beam-contributor', 'nvidia/nemotron-3.5-lightning-free', 'stealth/glyph-cluster'];
/** Everything the chat's picker offers: the usual models, then the free test ones. */
export const GATEWAY_PICKER = [...GATEWAY_MODELS, ...FREE_MODELS];
/** Models that read text only (open-weights GPT-OSS and most of the free ones): they are left out whenever a photo or a document is part of the question. */
export const TEXT_ONLY = new Set(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'recursive/flint-v1.1', 'reflection/beam-contributor', 'nvidia/nemotron-3.5-lightning-free', 'stealth/glyph-cluster']);
export const readsImages = (model: string) => !TEXT_ONLY.has(model);
/** The person's own AI Gateway key (they start with vck_). Kept only on this phone, like the Gemini one. */
export const gatewayKey = { get: () => read(GATEWAY_KEY), set: (v: string) => write(GATEWAY_KEY, v.trim()), clear: () => write(GATEWAY_KEY, '') };
export const gatewayModel = { get: () => read(GATEWAY_MODEL) || GATEWAY_MODELS[0], set: (v: string) => write(GATEWAY_MODEL, v.trim()) };
/** The key the chat uses: the Gateway one when there is one, else the Gemini one. */
export const chatKey = () => gatewayKey.get() || apiKey.get();

export interface FoodItem { name: string; portion: string; calories: number; protein: number; carbs: number; fat: number }
export interface FoodEstimate {
  name: string;
  items: FoodItem[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  addedSugar?: number;
  ultraProcessed?: boolean;
  confidence: string;
  notes: string;
  sources: { title: string; uri: string }[];
}

const SHAPE =
  'Reply with ONLY a JSON object, no markdown and no extra words, with these keys: ' +
  'name (short meal name), items (array of {name, portion, calories, protein_g, carbs_g, fat_g}), ' +
  'calories (total kcal), protein_g, carbs_g, fat_g (totals for the whole meal), fiber_g and added_sugar_g (whole-meal grams or null if unknown), ultra_processed (true, false, or null if uncertain), ' +
  'confidence ("low", "medium" or "high") and notes (one short sentence, mention any guessed portion size). ' +
  'Numbers only, no units.';

const PHOTO_PROMPT = (note: string) =>
  'You are a careful nutrition assistant. Identify the food in this photo and estimate its calories and macros for the portion shown. ' +
  'Judge portion size from the plate, bowl or packaging; if unsure, assume a typical single serving. ' +
  (note ? `The user says: "${note}". ` : '') + SHAPE;

const SEARCH_PROMPT = (query: string) =>
  `You are a careful nutrition assistant. Search the web for reliable calorie and nutrition data (nutrition labels, official brand or restaurant pages, USDA) for: "${query}". ` +
  'Use the figures you find for the quantity the user gave, or a typical single serving if none was given. ' + SHAPE;

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

/** How long one model gets to answer before the next one is tried. A photo or a document takes longer to read. */
export const ANSWER_MS = 40_000;

/** fetch that gives up after `ms`, as a plain "took too long" error (408) a different model can be tried after. */
async function fetchT(url: string, init: RequestInit, ms = ANSWER_MS): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } catch (e) {
    if (ctl.signal.aborted) throw new GeminiError('The model took too long to answer.', 408);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function http(path: string, key: string, body?: unknown, extra: Record<string, string> = {}) {
  const res = await fetchT(`${BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) throw geminiError(res.status, text);
  return json;
}

/** What to tell the person when Google refused a request. */
function geminiError(status: number, raw: string): GeminiError {
  let json: any = null;
  try { json = JSON.parse(raw); } catch { /* not JSON */ }
  const msg: string = json?.error?.message ?? raw.slice(0, 200);
  if (status === 429) return new GeminiError('Free limit reached. Wait a minute, or try again tomorrow (the daily limit resets at midnight Pacific time).', 429);
  if (status === 400 && /api key/i.test(msg)) return new GeminiError('That API key was not accepted. Check it and try again.', 400);
  if (status === 403) return new GeminiError('This key is not allowed to use Gemini. Create a new key at aistudio.google.com/apikey.', 403);
  return new GeminiError(msg || `Request failed (${status})`, status);
}

/** What to tell the person when the AI Gateway refused a request. */
function gatewayError(status: number, raw: string): GeminiError {
  let json: any = null;
  try { json = JSON.parse(raw); } catch { /* not JSON */ }
  const msg: string = json?.error?.message ?? raw.slice(0, 200);
  if (status === 401 || status === 403) return new GeminiError('That AI Gateway key was not accepted. Check it, or paste a new one.', 403);
  if (status === 402) return new GeminiError('The AI Gateway account is out of credits. Add credits in the Vercel dashboard.', 402);
  if (status === 429) return new GeminiError('Too many requests to the AI Gateway. Wait a minute and try again.', 429);
  // A plain-text or HTML error page is no use to read out; say what happened instead.
  return new GeminiError(json?.error?.message ? msg : status >= 500 ? `The model is not available right now (${status}).` : msg || `Request failed (${status})`, status);
}

export class GeminiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// ---------- Trying another model when one fails ----------
/** At most this many different models are tried for one question. */
export const MAX_TRIES = 3;
/** A model that just failed is tried last for this long, so "Try again" does not go straight back to it. */
const COOL_MS = 60_000;
const cooling = new Map<string, number>();
const isCooling = (m: string) => (cooling.get(m) ?? 0) > Date.now();
const coolestLast = (list: string[]) => [...list.filter((m) => !isCooling(m)), ...list.filter(isCooling)];
/** Forget which models failed, and the list of models a key can use (used by tests). */
export const forgetFailures = () => { cooling.clear(); listed.clear(); };

/**
 * Does it make sense to try another model after this error? A key that is refused or an account out of credits will fail the same way on
 * any model, and so will being offline. A busy or missing model, a slow one, a server error, an empty or unreadable answer will not.
 */
export function worthSwitching(e: unknown, gateway: boolean): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (e instanceof GeminiError) {
    const st = e.status;
    if (st === 401 || st === 402 || st === 403) return false;
    // At the gateway a 400 is often "this model cannot take that input"; at Google it means the key.
    if (st === 400) return gateway;
    return st === 0 || st === 404 || st === 408 || st === 429 || st >= 500;
  }
  return e instanceof TypeError;
}

export interface Answer {
  text: string;
  sources: { title: string; uri: string }[];
  /** The model that gave this answer. */
  model: string;
  /** Models that were tried first and did not work (empty when the first one answered). */
  tried: string[];
}

/** Run `go` for each model in turn until one works; say which ones failed when none does. */
async function inTurn<T>(models: string[], gateway: boolean, go: (model: string) => Promise<T>): Promise<{ value: T; model: string; tried: string[] }> {
  const tried: string[] = [];
  let last: unknown;
  for (const model of models) {
    try {
      return { value: await go(model), model, tried };
    } catch (e) {
      last = e;
      if (!worthSwitching(e, gateway)) throw e;
      cooling.set(model, Date.now() + COOL_MS);
      tried.push(model);
    }
  }
  if (last instanceof GeminiError && tried.length > 1) throw new GeminiError(`${last.message.replace(/[.\s]+$/, '')}. Tried ${tried.join(', ')}.`, last.status);
  throw last;
}

/** The gateway models to try, in order: the one picked, then ones from other companies (an outage is usually one company's), then the rest. */
export function gatewayOrder(withImage = false): string[] {
  const picked = gatewayModel.get();
  const company = (m: string) => m.split('/')[0];
  const others = GATEWAY_MODELS.filter((m) => m !== picked);
  const list = [picked, ...others.filter((m) => company(m) !== company(picked)), ...others.filter((m) => company(m) === company(picked))];
  // A model that cannot see is no use when there is a photo or a file in the question.
  return coolestLast(withImage ? list.filter(readsImages) : list).slice(0, MAX_TRIES);
}

const listed = new Map<string, { at: number; names: string[] }>();
/** The models this key can use. Kept for ten minutes so a retry does not ask Google for the list again. */
async function available(key: string): Promise<string[]> {
  const hit = listed.get(key);
  if (hit && Date.now() - hit.at < 600_000) return hit.names;
  const json = await http('/models?pageSize=200', key);
  const names: string[] = (json?.models ?? [])
    .filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m: any) => String(m.name).replace(/^models\//, ''));
  listed.set(key, { at: Date.now(), names });
  return names;
}

/** The Gemini models to try, in order: the one chosen (if any), then the cheapest this key can use, then the newest plain "flash". */
export async function geminiOrder(key: string): Promise<string[]> {
  const chosen = modelOverride.get();
  let names: string[] = [];
  try {
    names = await available(key);
  } catch (e) {
    // A chosen model can still be tried when only the list is unavailable; a refused key cannot.
    if (!chosen || (e instanceof GeminiError && (e.status === 400 || e.status === 403))) throw e;
  }
  const known = GEMINI_MODELS.filter((m) => names.includes(m));
  const flash = names.filter((x) => /^gemini-[\d.]+-flash(-lite)?$/.test(x) && !known.includes(x)).sort((x, y) => y.localeCompare(x, undefined, { numeric: true }));
  const pool = [...known, ...flash];
  const list = chosen ? [chosen, ...pool.filter((m) => m !== chosen)] : pool;
  if (!list.length) throw new GeminiError('No Gemini model is available for this key.', 404);
  return coolestLast(list).slice(0, MAX_TRIES);
}

/** One answer from the AI Gateway (OpenAI-style chat completions): the same parts, as text, images and files. */
const gatewayContent = (parts: Part[]) =>
  parts.map((p) =>
    'text' in p
      ? { type: 'text', text: p.text }
      : p.inlineData.mimeType === 'application/pdf'
        ? { type: 'file', file: { filename: 'document.pdf', file_data: `data:application/pdf;base64,${p.inlineData.data}` } }
        : { type: 'image_url', image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` } },
  );

async function viaGateway(key: string, parts: Part[], model: string) {
  const content = gatewayContent(parts);
  // OpenAI's reasoning models only accept their default temperature.
  const sampling = /^openai\/(gpt-5|o\d)/.test(model) ? {} : { temperature: 0.2 };
  const res = await fetchT(`${GATEWAY_URL}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: [{ role: 'user', content }], ...sampling }),
  });
  const raw = await res.text();
  let json: any = null;
  try { json = JSON.parse(raw); } catch { /* not JSON */ }
  if (!res.ok) throw gatewayError(res.status, raw);
  // A 200 can still carry an error object, or an answer that is only a refusal or empty.
  if (json?.error) throw new GeminiError(String(json.error.message ?? 'The AI Gateway returned an error.'), Number(json.error.code) >= 400 ? Number(json.error.code) : 502);
  const message = json?.choices?.[0]?.message;
  const text: string = typeof message?.content === 'string' ? message.content : Array.isArray(message?.content) ? message.content.map((c: any) => c?.text ?? '').join('') : '';
  if (!text.trim()) throw new GeminiError('The AI Gateway returned no answer. Try again.', 0);
  return { text, sources: [] as { title: string; uri: string }[] };
}

/** One answer from Gemini itself with this model. */
async function viaGemini(key: string, parts: Part[], search: boolean, model: string) {
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.2, ...(search ? {} : { responseMimeType: 'application/json' }) },
    ...(search ? { tools: [{ google_search: {} }] } : {}),
  };
  try {
    const json = await http(`/models/${model}:generateContent`, key, body);
    const cand = json?.candidates?.[0];
    const text: string = (cand?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
    const sources = (cand?.groundingMetadata?.groundingChunks ?? [])
      .map((c: any) => c.web)
      .filter((w: any) => w?.uri)
      .map((w: any) => ({ title: String(w.title ?? w.uri), uri: String(w.uri) }));
    if (!text) throw new GeminiError('Gemini returned no answer. Try again with a clearer photo or description.', 0);
    return { text, sources };
  } catch (e) {
    // Newer Gemini versions document the "interactions" endpoint. Use it if generateContent is gone.
    if (!(e instanceof GeminiError) || e.status !== 404) throw e;
    const input = parts.map((p) => ('text' in p ? { type: 'text', text: p.text } : { type: 'image', data: p.inlineData.data, mime_type: p.inlineData.mimeType }));
    const json = await http('/interactions', key, { model, input, ...(search ? { tools: [{ type: 'google_search' }] } : {}) }, { 'Api-Revision': '2026-05-20' });
    const text: string = json?.output_text ?? (json?.outputs ?? []).map((o: any) => o.text ?? '').join('');
    if (!text) throw new GeminiError('Gemini returned no answer.', 0);
    return { text, sources: [] as { title: string; uri: string }[] };
  }
}

/**
 * One answer. When a model is busy, missing, slow or gives an answer that `parse` cannot read, the next model is tried (up to MAX_TRIES),
 * so the person is not left to pick another one by hand. `parse` runs inside the loop for that reason.
 */
async function generate<T = undefined>(key: string, parts: Part[], search: boolean, chat = false, parse?: (text: string, sources: Answer['sources']) => T): Promise<Answer & { value: T }> {
  // The chat goes through the AI Gateway when it has a key. A web search for nutrition needs Google's own search, so it never does.
  const gateway = chat && !search && !!gatewayKey.get();
  const models = gateway ? gatewayOrder(parts.some((p) => 'inlineData' in p)) : await geminiOrder(key);
  const r = await inTurn(models, gateway, async (model) => {
    const a = gateway ? await viaGateway(gatewayKey.get(), parts, model) : await viaGemini(key, parts, search, model);
    return { ...a, value: parse ? parse(a.text, a.sources) : (undefined as T) };
  });
  return { ...r.value, model: r.model, tried: r.tried };
}

/** One answer as JSON text, for the chat and document reading. Same key, model choice and error messages as the food estimates. */
export async function askJson(key: string, parts: Part[], chat = false): Promise<string> {
  return (await generate(key, parts, false, chat)).text;
}

/** Like askJson, but the answer is read by `parse` (an unreadable one tries the next model) and the model that answered is returned too. */
export async function askParsed<T>(key: string, parts: Part[], chat: boolean, parse: (text: string) => T): Promise<{ value: T; model: string; tried: string[] }> {
  const a = await generate(key, parts, false, chat, (t) => parse(t));
  return { value: a.value, model: a.model, tried: a.tried };
}

// ---------- Streaming: the answer is shown as it is written ----------
/**
 * Sends a request and calls `emit` with each piece of text as it arrives (server-sent events), from `pick`, which finds the text in one
 * event. A server that answers with plain JSON instead is read whole. It gives up when nothing has arrived for `idleMs` (the first byte
 * included), so a model that goes quiet is replaced by the next one.
 */
async function streamFrom(url: string, init: RequestInit, pick: (event: any) => string, emit: (piece: string) => void, fail: (status: number, raw: string) => GeminiError, idleMs = ANSWER_MS) {
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(), idleMs);
  const bump = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), idleMs); };
  const one = (event: any) => {
    if (event?.error) throw new GeminiError(String(event.error.message ?? 'The model returned an error.'), Number(event.error.code) >= 400 ? Number(event.error.code) : 502);
    const piece = pick(event);
    if (piece) emit(piece);
  };
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    if (!res.ok) throw fail(res.status, await res.text());
    if (!(res.headers.get('content-type') ?? '').includes('text/event-stream') || !res.body) {
      let whole: any = null;
      try { whole = JSON.parse(await res.text()); } catch { /* not JSON */ }
      for (const event of Array.isArray(whole) ? whole : [whole]) if (event) one(event);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const line = (raw: string) => {
      const t = raw.trim();
      if (!t.startsWith('data:')) return;
      const data = t.slice(5).trim();
      if (!data || data === '[DONE]') return;
      let event: any;
      try { event = JSON.parse(data); } catch { return; }
      one(event);
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bump();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      lines.forEach(line);
    }
    line(buffer);
  } catch (e) {
    if (ctl.signal.aborted) throw new GeminiError('The model took too long to answer.', 408);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const gatewayPiece = (e: any): string => {
  const c = e?.choices?.[0];
  const v = c?.delta?.content ?? c?.message?.content;
  return typeof v === 'string' ? v : Array.isArray(v) ? v.map((x: any) => x?.text ?? '').join('') : '';
};
const geminiPiece = (e: any): string => (e?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');

/**
 * Like askParsed, but `onText` is called with everything written so far while the answer is on its way. The same models are tried in turn:
 * when one fails after it had begun, the next starts again from nothing (`onText` then gets the shorter text of the new one).
 */
export async function askStream<T>(key: string, parts: Part[], chat: boolean, onText: (soFar: string) => void, parse: (text: string) => T): Promise<{ value: T; model: string; tried: string[] }> {
  const gateway = chat && !!gatewayKey.get();
  const models = gateway ? gatewayOrder(parts.some((p) => 'inlineData' in p)) : await geminiOrder(key);
  const r = await inTurn(models, gateway, async (model) => {
    let soFar = '';
    const emit = (piece: string) => { soFar += piece; onText(soFar); };
    if (gateway) {
      const sampling = /^openai\/(gpt-5|o\d)/.test(model) ? {} : { temperature: 0.2 };
      await streamFrom(
        `${GATEWAY_URL}/chat/completions`,
        { method: 'POST', headers: { Authorization: `Bearer ${gatewayKey.get()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, stream: true, messages: [{ role: 'user', content: gatewayContent(parts) }], ...sampling }) },
        gatewayPiece,
        emit,
        gatewayError,
      );
    } else {
      try {
        await streamFrom(
          `${BASE}/models/${model}:streamGenerateContent?alt=sse`,
          { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2 } }) },
          geminiPiece,
          emit,
          geminiError,
        );
      } catch (e) {
        // A model that cannot stream (or is not found on this endpoint) still answers in one piece.
        if (soFar || !(e instanceof GeminiError) || e.status !== 404) throw e;
        emit((await viaGemini(key, parts, false, model)).text);
      }
    }
    if (!soFar.trim()) throw new GeminiError('The model returned no answer. Try again.', 0);
    return parse(soFar);
  });
  return { value: r.value, model: r.model, tried: r.tried };
}

/**
 * A tiny question to see whether the saved key works, and which model answers. It sends no health data. Throws the same errors as the chat.
 */
export async function checkConnection(): Promise<{ model: string; tried: string[]; ms: number; gateway: boolean }> {
  const t0 = Date.now();
  const gateway = !!gatewayKey.get();
  const a = await generate(chatKey(), [{ text: 'Reply with a JSON object {"ok": true} and nothing else.' }], false, true);
  return { model: a.model, tried: a.tried, ms: Date.now() - t0, gateway };
}

const n = (v: unknown) => {
  const x = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(x) ? Math.max(0, Math.round(x * 10) / 10) : 0;
};

export function parseEstimate(text: string, sources: { title: string; uri: string }[]): FoodEstimate {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new GeminiError('Could not read the answer. Try again.', 0);
  let o: any;
  try { o = JSON.parse(text.slice(a, b + 1)); } catch { throw new GeminiError('Could not read the answer. Try again.', 0); }
  const items: FoodItem[] = (Array.isArray(o.items) ? o.items : []).map((i: any) => ({
    name: String(i.name ?? 'Item'), portion: String(i.portion ?? ''), calories: n(i.calories), protein: n(i.protein_g), carbs: n(i.carbs_g), fat: n(i.fat_g),
  }));
  const sum = (k: keyof FoodItem) => items.reduce((acc, i) => acc + (i[k] as number), 0);
  const calories = n(o.calories) || sum('calories');
  if (!calories) throw new GeminiError('No calories found. Try a clearer photo or a more specific description.', 0);
  const optionalAmount = (value: unknown) => {
    if (value === null || value === undefined || value === '') return undefined;
    const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
    return Number.isFinite(number) && number >= 0 ? number : undefined;
  };
  return {
    name: String(o.name ?? items[0]?.name ?? 'Meal').slice(0, 80),
    items,
    calories,
    protein: n(o.protein_g) || sum('protein'),
    carbs: n(o.carbs_g) || sum('carbs'),
    fat: n(o.fat_g) || sum('fat'),
    fiber: optionalAmount(o.fiber_g),
    addedSugar: optionalAmount(o.added_sugar_g),
    ultraProcessed: typeof o.ultra_processed === 'boolean' ? o.ultra_processed : undefined,
    confidence: ['low', 'medium', 'high'].includes(String(o.confidence)) ? String(o.confidence) : 'medium',
    notes: String(o.notes ?? '').slice(0, 200),
    sources,
  };
}

export async function estimateFromPhoto(key: string, base64: string, note: string, chat = false): Promise<FoodEstimate> {
  if (chatgptCoachOn()) {
    const safeNote = note ? scrubPii(note).text.slice(0, 300) : '';
    const res = await askChatGptStream({
      instructions: PHOTO_PROMPT(safeNote),
      input: [{
        role: 'user',
        content: [
          { type: 'input_text', text: safeNote || 'Estimate the calories and macros for this meal.' },
          { type: 'input_image', image_url: `data:image/jpeg;base64,${base64}` },
        ],
      }],
    });
    return parseEstimate(res.text, []);
  }
  const a = await generate(key, [{ text: PHOTO_PROMPT(note) }, { inlineData: { mimeType: 'image/jpeg', data: base64 } }], false, chat, parseEstimate);
  return a.value;
}

export async function estimateFromSearch(key: string, query: string): Promise<FoodEstimate> {
  const a = await generate(key, [{ text: SEARCH_PROMPT(query) }], true, false, parseEstimate);
  return a.value;
}

/**
 * Shrink a photo before upload: phones take 4000 px pictures and a 4 MB file, Gemini reads about 768 px well. Gemini counts an
 * image of up to 768 x 768 as one 258-token tile, so the default size is also the cheapest one. Returns the sizes so the screen
 * can show what was saved.
 */
export interface Packed { base64: string; dataUrl: string; bytes: number; originalBytes: number; width: number; height: number; tokens: number }

export async function photoToJpeg(file: File, maxSide = 768, quality = 0.72): Promise<Packed> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error('Could not open that photo. Try a JPEG or PNG.'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const tiles = c.width <= 384 && c.height <= 384 ? 1 : Math.ceil(c.width / 768) * Math.ceil(c.height / 768);
    return { base64, dataUrl, bytes: Math.round(base64.length * 0.75), originalBytes: file.size, width: c.width, height: c.height, tokens: tiles * 258 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Canned answer so the screen can be previewed on a computer with ?demo. */
export async function demoEstimate(search: boolean, text: string): Promise<FoodEstimate> {
  await new Promise((r) => setTimeout(r, 900));
  return {
    name: text.trim() ? text.trim().slice(0, 40) : 'Chicken biryani',
    items: [
      { name: 'Basmati rice', portion: '1.5 cups', calories: 310, protein: 6, carbs: 68, fat: 2 },
      { name: 'Chicken pieces', portion: '3 pieces', calories: 270, protein: 28, carbs: 2, fat: 16 },
      { name: 'Raita', portion: '1/2 cup', calories: 60, protein: 3, carbs: 5, fat: 3 },
    ],
    calories: 640, protein: 37, carbs: 75, fat: 21, confidence: 'medium',
    notes: 'Portion guessed as one restaurant serving.',
    sources: search ? [{ title: 'Example nutrition source', uri: 'https://example.com' }] : [],
  };
}
