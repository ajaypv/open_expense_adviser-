/**
 * The chat and document reader. Gemini turns what the user writes (or what a document says) into typed actions: a meal, a
 * medicine, a dose taken, an injury or condition. Nothing is saved from here: the screen shows each action for the user to
 * check and edit first.
 *
 * It does not give medical advice, and it never tells anyone to start, stop or change a medicine.
 */
import { DEMO } from '../core/util';
import { askParsed, askStream, GeminiError } from './gemini';
import type { Part } from './gemini';
import { REGIONS } from './nutrients';
import type { RegionId } from './nutrients';
import { ctxOn } from './aiContext';
import { activeMedications } from './records';

export type Action =
  | { type: 'log_meal'; name: string; calories: number; protein: number; carbs: number; fat: number; when: string }
  | { type: 'add_medication'; name: string; kind: 'medicine' | 'supplement'; dose: string; times: string[]; notes: string }
  | { type: 'mark_dose_taken'; name: string }
  | { type: 'add_note'; kind: 'injury' | 'condition'; title: string; region: RegionId | null; since: string; notes: string };

export interface Reply {
  reply: string;
  actions: Action[];
  /** The model that answered, and the ones tried before it that did not work (so the screen can say it switched). */
  model?: string;
  tried?: string[];
}

const REGION_IDS = REGIONS.map((r) => r.id);

/** The rules the model follows, whatever shape its answer takes. */
const BASE_RULES = `You are the logging assistant inside a personal health tracker. You help the user record things; you are not a doctor.
Rules:
- Never give medical advice, diagnoses, dosing guidance, or interaction warnings. Never tell the user to start, stop, skip or change a medicine. If asked, say you cannot advise on that and suggest a doctor or pharmacist.
- Only record what the user wrote or what the document clearly says. Never invent a dose, a time or a date. Leave a field empty ("") if unknown.
- When you only record something or answer a general question, the reply is one or two short, plain sentences.
- When the user asks about their own day, sleep, steps, heart or food, make the reply easy to scan: first one short sentence with the main takeaway, then a blank line, then 3 to 5 bullet lines, each "- **Topic:** the number in plain words". Topics, in this order and only those with data: Movement, Sleep, Food, Heart. Put the number that matters first and add a few words of meaning, for example "- **Movement:** 1,684 steps, about 21% of your 8,000 goal". Round (about 3.4 km, 7 h 13 min, 783 kcal), write words in full (heart rate, not HR), and leave out the minor figures. Keep it under about 90 words.
- When "The user's data" is given below, you may answer questions about the user's day from it, using the real numbers. Use only that data and never invent a number. Never say you have no records when data is given. If a kind of data is missing, leave it out, and mention at most one gap, in the last line ("Not logged yet: water."). For "tell me about my day", lead with what stands out, then the bullets; add one last line "Next:" with one small, ordinary suggestion only if the data points to it (more steps, a protein food, an earlier night), never about medicines.`;

const ACTION_TYPES = `Action is one of:
{"type":"log_meal","name":string,"calories":number,"protein_g":number,"carbs_g":number,"fat_g":number,"when":"HH:MM or empty"}  (estimate for the portion described)
{"type":"add_medication","name":string,"kind":"medicine"|"supplement","dose":string,"times":["HH:MM"],"notes":string}  (times only if the user gave them)
{"type":"mark_dose_taken","name":string}  (the user says they took a medicine or supplement they already have)
{"type":"add_note","kind":"injury"|"condition","title":string,"region":one of [${REGION_IDS.join(', ')}] or "","since":"YYYY-MM-DD or empty","notes":string}  (region: the closest body part group, for example an ankle sprain is "bones")`;

/** The chat's answer is written as markdown for the person, so it can be shown while it is still being written; what to record follows after this line. */
export const ACTIONS_MARK = '@@ACTIONS@@';

const CHAT_FORMAT = `Write the reply as markdown text for the user, with nothing before it. Only when there is something to record, finish with a line containing exactly ${ACTIONS_MARK} and, after it, a JSON array of actions, even for one action (for example [{"type":"log_meal",...}]), with no code fence and nothing after the array. With nothing to record, do not write that line at all. Nothing is saved until the user checks it, so never say a meal or medicine "has been logged"; say it is an estimate (or ready) for them to check and save.
${ACTION_TYPES}
Questions have no actions: answer them briefly from the user's data when it is given, or else from general knowledge, without advice.`;

const JSON_FORMAT = `Reply with ONLY a JSON object, no markdown: {"reply": string, "actions": Action[]}.
${ACTION_TYPES}
Use an empty actions array for questions, and answer them briefly in "reply" from the user's data when it is given, or else from general knowledge, without advice.`;

const DOC_RULES = `The attached file is a medical document (a prescription, a lab or doctor's report, or a medicine label). Read it and record only what it clearly states.
Return the same JSON shape: "reply" is a one or two sentence plain summary of what the document is, and "actions" lists every medicine or supplement (add_medication, with dose and times as written) and every condition or injury (add_note) it mentions. Do not interpret results or add advice.`;

const num = (v: unknown) => { const x = typeof v === 'string' ? parseFloat(v) : (v as number); return Number.isFinite(x) ? Math.max(0, Math.round(x * 10) / 10) : 0; };
const str = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);
const hhmm = (v: unknown) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim()); return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };

function cleanActions(list: unknown): Action[] {
  const actions: Action[] = [];
  for (const x of Array.isArray(list) ? list : []) {
    switch (x?.type) {
      case 'log_meal':
        if (str(x.name)) actions.push({ type: 'log_meal', name: str(x.name, 80), calories: num(x.calories), protein: num(x.protein_g ?? x.protein), carbs: num(x.carbs_g ?? x.carbs), fat: num(x.fat_g ?? x.fat), when: hhmm(x.when) });
        break;
      case 'add_medication':
        if (str(x.name)) actions.push({ type: 'add_medication', name: str(x.name, 80), kind: x.kind === 'supplement' ? 'supplement' : 'medicine', dose: str(x.dose, 60), times: (Array.isArray(x.times) ? x.times : []).map(hhmm).filter(Boolean), notes: str(x.notes, 160) });
        break;
      case 'mark_dose_taken':
        if (str(x.name)) actions.push({ type: 'mark_dose_taken', name: str(x.name, 80) });
        break;
      case 'add_note':
        if (str(x.title)) actions.push({ type: 'add_note', kind: x.kind === 'condition' ? 'condition' : 'injury', title: str(x.title, 80), region: REGION_IDS.includes(x.region) ? x.region : null, since: /^\d{4}-\d{2}-\d{2}$/.test(String(x.since)) ? String(x.since) : '', notes: str(x.notes, 200) });
        break;
    }
  }
  return actions;
}

export function parseReply(text: string): Reply {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new GeminiError('Could not read the answer. Try again.', 0);
  let o: any;
  try { o = JSON.parse(text.slice(a, b + 1)); } catch { throw new GeminiError('Could not read the answer. Try again.', 0); }
  const actions = cleanActions(o.actions);
  return { reply: str(o.reply, 1200) || (actions.length ? 'Here is what I found. Check it, then save.' : 'Done.'), actions };
}

/** The words of a streamed answer that can be shown so far: before the actions line (a half-written ${ACTIONS_MARK} is hidden), or the reply of an answer in the old JSON shape. */
export function liveReply(soFar: string): string {
  const t = soFar.trimStart();
  if (t.startsWith('{')) {
    const m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(t);
    if (!m) return '';
    try { return JSON.parse(`"${m[1].replace(/\\$/, '')}"`); } catch { return m[1]; }
  }
  const i = t.indexOf(ACTIONS_MARK);
  let out = i >= 0 ? t.slice(0, i) : t;
  for (let k = ACTIONS_MARK.length - 1; k > 0; k--) if (out.endsWith(ACTIONS_MARK.slice(0, k))) { out = out.slice(0, -k); break; }
  return out.trimEnd();
}

/** The finished streamed answer: the markdown reply, and the actions after the marker. An answer in the old JSON shape is still read. */
export function parseStreamed(text: string): Reply {
  const t = text.trim();
  if (t.startsWith('{')) return parseReply(t);
  const i = t.indexOf(ACTIONS_MARK);
  const reply = (i >= 0 ? t.slice(0, i) : t).trim();
  let actions: Action[] = [];
  if (i >= 0) {
    const raw = t.slice(i + ACTIONS_MARK.length).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    // Models do not always write an array: a lone object, or one object per line, is read as well.
    const read = (s: string): unknown[] => {
      const v = JSON.parse(s);
      return Array.isArray(v) ? v : v && typeof v === 'object' && 'type' in v ? [v] : v?.actions ?? [];
    };
    try {
      actions = cleanActions(read(raw));
    } catch {
      try {
        actions = cleanActions(raw.split('\n').map((l) => l.trim()).filter(Boolean).flatMap(read));
      } catch { actions = []; }
    }
  }
  if (!reply && !actions.length) throw new GeminiError('Could not read the answer. Try again.', 0);
  return { reply: str(reply, 1500) || 'Here is what I found. Check it, then save.', actions };
}

export interface Turn { who: 'you' | 'assistant'; text: string }

/**
 * `dayData` is what the person has allowed the AI to see (the same text the day summary uses, filtered by the switches on the AI page),
 * so a question about their day can be answered from it. Empty when there is nothing, or nothing allowed.
 */
export async function chat(key: string, history: Turn[], text: string, dayData = '', onText?: (soFar: string) => void): Promise<Reply> {
  if (DEMO && !key) return demoChat(text, onText);
  const meds = ctxOn('records') ? activeMedications().map((m) => m.name) : [];
  const past = history.slice(-6).map((t) => `${t.who === 'you' ? 'User' : 'Assistant'}: ${t.text}`).join('\n');
  const parts: Part[] = [{ text: `${BASE_RULES}\n\n${CHAT_FORMAT}\n\nNow: ${new Date().toLocaleString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })} (the phone's local time; "today" so far means up to now). Medicines the user already tracks: ${meds.length ? meds.join(', ') : 'none'}.\n${dayData.trim() ? `The user's data (only what they allowed; nothing else is known):\n${dayData.trim().slice(0, 12000)}\n\n` : ''}${past ? `Earlier in this chat:\n${past}\n\n` : ''}User: ${text}` }];
  const a = await askStream(key, parts, true, (soFar) => onText?.(liveReply(soFar)), parseStreamed);
  return { ...a.value, model: a.model, tried: a.tried };
}

export async function readDocument(key: string, base64: string, mime: string, note = ''): Promise<Reply> {
  if (DEMO && !key) return demoDocument();
  const parts: Part[] = [{ text: `${BASE_RULES}\n\n${JSON_FORMAT}\n\n${DOC_RULES}\nToday is ${new Date().toISOString().slice(0, 10)}.${note ? `\nThe user says about it: "${note.slice(0, 300)}"` : ''}` }, { inlineData: { mimeType: mime, data: base64 } }];
  const a = await askParsed(key, parts, true, parseReply);
  return { ...a.value, model: a.model, tried: a.tried };
}

// ---------- canned answers so the screens can be previewed on a computer with ?demo ----------
async function demoChat(text: string, onText?: (soFar: string) => void): Promise<Reply> {
  await new Promise((r) => setTimeout(r, 500));
  const r = demoAnswer(text);
  if (onText) {
    const words = r.reply.split(/(?<=\s)/);
    let soFar = '';
    for (const w of words) {
      soFar += w;
      onText(soFar);
      await new Promise((res) => setTimeout(res, 35));
    }
  }
  return r;
}

function demoAnswer(text: string): Reply {
  const t = text.toLowerCase();
  if (/\b(my day|today|so far|how am i|how( i)?s my)\b/.test(t) && !/\b(ate|had|took|take)\b/.test(t)) {
    return { reply: 'A quiet day so far, with good sleep behind it.\n\n- **Movement:** about 1,300 steps, around 15% of your 8,000 goal\n- **Sleep:** 7 h 13 min last night, score 94 out of 100\n- **Food:** two meals logged, about 780 kcal\n\nThis is sample data. With your key, the answer comes from your real data.', actions: [] };
  }
  if (/sprain|injur|hurt|pain|knee|ankle|shoulder|back/.test(t)) {
    return { reply: 'I can note that on your body.', actions: [{ type: 'add_note', kind: 'injury', title: text.slice(0, 60), region: 'bones', since: new Date().toISOString().slice(0, 10), notes: '' }] };
  }
  if (/took|taken|had my/.test(t) && activeMedications().length) return { reply: 'Marked as taken.', actions: [{ type: 'mark_dose_taken', name: activeMedications()[0].name }] };
  if (/mg|vitamin|tablet|take|supplement|medicine/.test(t)) {
    return { reply: 'I can add that to your medicines.', actions: [{ type: 'add_medication', name: /vitamin d/.test(t) ? 'Vitamin D' : 'Magnesium', kind: 'supplement', dose: /(\d+\s?(mg|iu|mcg))/.exec(t)?.[1] ?? '', times: ['08:00'], notes: '' }] };
  }
  if (/ate|had|breakfast|lunch|dinner|snack|meal|eat/.test(t)) {
    return { reply: 'A rough estimate for that meal.', actions: [{ type: 'log_meal', name: text.slice(0, 50), calories: 480, protein: 22, carbs: 55, fat: 18, when: '' }] };
  }
  return { reply: 'I can log meals, medicines and supplements, doses you took, and injuries or conditions. What would you like to add?', actions: [] };
}

async function demoDocument(): Promise<Reply> {
  await new Promise((r) => setTimeout(r, 1000));
  return {
    reply: 'A prescription with two medicines and one condition.',
    actions: [
      { type: 'add_medication', name: 'Metformin', kind: 'medicine', dose: '500 mg', times: ['08:00', '20:00'], notes: 'After meals' },
      { type: 'add_medication', name: 'Vitamin D3', kind: 'supplement', dose: '1000 IU', times: ['09:00'], notes: '' },
      { type: 'add_note', kind: 'condition', title: 'Type 2 diabetes', region: 'glands', since: '', notes: '' },
    ],
  };
}
