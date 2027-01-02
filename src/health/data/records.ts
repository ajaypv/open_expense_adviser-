/**
 * Things the user tells the app about themselves: medicines and supplements, doses taken, injuries and conditions, and the
 * documents they came from. Kept on this phone only.
 *
 * Small records live in localStorage as JSON, like the food log. Documents (photos and PDFs) are files, so they go in
 * IndexedDB. Neither is encrypted by the app (the phone's own storage protection applies); that is a known gap in the plan.
 */
import type { RegionId } from './nutrients';

export type Source = 'manual' | 'chat' | 'document';

export interface Medication {
  id: string;
  name: string;
  kind: 'medicine' | 'supplement';
  /** As the user or the document wrote it, for example "500 mg". */
  dose: string;
  /** Times of day, "HH:MM". Empty means no reminder. */
  times: string[];
  addedAt: number;
  endedAt?: number;
  notes?: string;
  source: Source;
  docId?: string;
}

export interface Intake {
  id: string;
  medId: string;
  /** The scheduled moment, in ms. */
  at: number;
  status: 'taken' | 'skipped';
  loggedAt: number;
}

export interface Note {
  id: string;
  kind: 'injury' | 'condition' | 'hospital';
  region: RegionId | null;
  title: string;
  /** When it started, in ms. */
  date: number;
  /** When it ended (a hospital stay, a fever that passed), in ms. */
  until?: number;
  status: 'active' | 'resolved';
  notes?: string;
  source: Source;
  docId?: string;
}

/** One result copied from a lab report, as printed: the name, the value and unit, the reference range, and a flag only when the report printed one. */
export interface Finding {
  name: string;
  value: string;
  unit?: string;
  range?: string;
  /** "marked" is a result the report singles out (an asterisk, bold) without saying low or high. */
  flag?: 'low' | 'high' | 'marked';
}

export type RecordKind = 'lab' | 'prescription' | 'visit' | 'discharge' | 'other';
export const RECORD_KINDS: [RecordKind, string][] = [['lab', 'Lab report'], ['prescription', 'Prescription'], ['visit', 'Doctor visit'], ['discharge', 'Hospital discharge'], ['other', 'Other']];

export interface Doc {
  id: string;
  name: string;
  mime: string;
  addedAt: number;
  /** One or two sentences, written by the AI and checked by the user. */
  summary: string;
  /** What the document is called, what kind it is, and its own date ("YYYY-MM-DD"): the record the coach keeps in place of the file. */
  title?: string;
  kind?: RecordKind;
  date?: string;
  /** Lab results and other numbers the document printed, as the user checked them. */
  findings?: Finding[];
}

export interface LabTrend {
  label: string;
  unit: string;
  points: { date: string; value: number }[];
}

const LAB_NAMES: Record<string, string> = {
  'crp': 'CRP', 'c reactive protein': 'CRP',
  'hs crp': 'hs-CRP', 'high sensitivity crp': 'hs-CRP', 'high sensitivity c reactive protein': 'hs-CRP',
  'hba1c': 'HbA1c', 'hemoglobin a1c': 'HbA1c', 'glycated hemoglobin': 'HbA1c',
  'glucose': 'Glucose', 'blood glucose': 'Glucose', 'fasting glucose': 'Fasting glucose', 'fasting blood glucose': 'Fasting glucose',
  'total cholesterol': 'Total cholesterol', 'cholesterol': 'Total cholesterol',
  'ldl': 'LDL cholesterol', 'ldl cholesterol': 'LDL cholesterol',
  'hdl': 'HDL cholesterol', 'hdl cholesterol': 'HDL cholesterol',
  'triglycerides': 'Triglycerides', 'triglyceride': 'Triglycerides',
  'vitamin d': 'Vitamin D', '25 hydroxy vitamin d': 'Vitamin D', '25 oh vitamin d': 'Vitamin D',
  'ferritin': 'Ferritin',
};

/** Comparable numeric results only: no inferred dates, conversions or inequalities. */
export function labTrends(docs: Doc[]): LabTrend[] {
  const groups = new Map<string, LabTrend>();
  for (const doc of docs) {
    if (doc.kind !== 'lab' || !doc.date || !/^\d{4}-\d{2}-\d{2}$/.test(doc.date)) continue;
    const parsedDate = new Date(`${doc.date}T00:00:00Z`);
    if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== doc.date) continue;
    for (const finding of doc.findings ?? []) {
      const name = finding.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const label = LAB_NAMES[name];
      const unit = finding.unit?.trim();
      const raw = finding.value.trim();
      if (!label || !unit || !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) continue;
      const key = `${label}|${unit.toLowerCase()}`;
      const group = groups.get(key) ?? { label, unit, points: [] };
      group.points.push({ date: doc.date, value });
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .map((group) => ({ ...group, points: group.points.sort((a, b) => a.date.localeCompare(b.date)) }))
    .filter((group) => new Set(group.points.map((point) => point.date)).size >= 2)
    .sort((a, b) => a.label.localeCompare(b.label) || a.unit.localeCompare(b.unit));
}

/** The findings as lines the person can read and fix: "Hemoglobin: 13.2 g/dL (13.0-17.0) low". */
export const findingsToText = (list: Finding[] = []) => list.map((f) => `${f.name}: ${f.value}${f.unit ? ` ${f.unit}` : ''}${f.range ? ` (${f.range})` : ''}${f.flag ? ` ${f.flag}` : ''}`).join('\n');
export function parseFindings(text: string): Finding[] {
  const out: Finding[] = [];
  for (const line of text.split('\n')) {
    const m = /^\s*([^:]+?)\s*:\s*(\S+)\s*([^()]*?)\s*(?:\(([^)]*)\))?\s*(low|high|marked)?\s*$/i.exec(line);
    if (!m) continue;
    out.push({ name: m[1].slice(0, 60), value: m[2].slice(0, 20), ...(m[3].trim() ? { unit: m[3].trim().slice(0, 20) } : {}), ...(m[4]?.trim() ? { range: m[4].trim().slice(0, 30) } : {}), ...(m[5] ? { flag: m[5].toLowerCase() as 'low' | 'high' | 'marked' } : {}) });
  }
  return out.slice(0, 80);
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function load<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}
function save(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
}

const K = { meds: 'h2ai.meds.v1', intakes: 'h2ai.intakes.v1', notes: 'h2ai.notes.v1', docs: 'h2ai.docs.v1' };
export const RECORDS_CHANGED = 'health-records-changed';
const emitRecordsChanged = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(RECORDS_CHANGED));
};
let meds = load<Medication>(K.meds);
let intakes = load<Intake>(K.intakes);
let notes = load<Note>(K.notes);
let docs = load<Doc>(K.docs);

export const medications = () => meds;
export const activeMedications = () => meds.filter((m) => !m.endedAt);
export const intakeLog = () => intakes;
export const healthNotes = () => notes;
export const activeNotes = () => notes.filter((n) => n.status === 'active');
export const documents = () => docs;

export function addMedication(m: Omit<Medication, 'id' | 'addedAt'> & { id?: string; addedAt?: number }): Medication {
  const med: Medication = { ...m, id: m.id ?? uid(), addedAt: m.addedAt ?? Date.now() };
  meds = [...meds.filter((x) => x.id !== med.id), med];
  save(K.meds, meds);
  emitRecordsChanged();
  return med;
}
export function updateMedication(id: string, patch: Partial<Medication>) {
  meds = meds.map((m) => (m.id === id ? { ...m, ...patch } : m));
  save(K.meds, meds);
  emitRecordsChanged();
}
export function removeMedication(id: string) {
  meds = meds.filter((m) => m.id !== id);
  intakes = intakes.filter((i) => i.medId !== id);
  save(K.meds, meds);
  save(K.intakes, intakes);
  emitRecordsChanged();
}

/** Record a dose as taken or skipped. Recording the same scheduled dose again replaces the earlier answer. */
export function logIntake(medId: string, at: number, status: Intake['status']) {
  intakes = [...intakes.filter((i) => !(i.medId === medId && i.at === at)), { id: uid(), medId, at, status, loggedAt: Date.now() }];
  save(K.intakes, intakes);
  emitRecordsChanged();
}
export const intakeFor = (medId: string, at: number) => intakes.find((i) => i.medId === medId && i.at === at);

export function addNote(n: Omit<Note, 'id'> & { id?: string }): Note {
  const note: Note = { ...n, id: n.id ?? uid() };
  notes = [...notes.filter((x) => x.id !== note.id), note];
  save(K.notes, notes);
  emitRecordsChanged();
  return note;
}
export function updateNote(id: string, patch: Partial<Note>) {
  notes = notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
  save(K.notes, notes);
  emitRecordsChanged();
}
export function removeNote(id: string) {
  notes = notes.filter((n) => n.id !== id);
  save(K.notes, notes);
  emitRecordsChanged();
}

// ---------- documents (files in IndexedDB, details in localStorage) ----------
const DB = 'h2ai-docs';
const open = () =>
  new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });

export function updateDocument(id: string, patch: Partial<Doc>) {
  docs = docs.map((d) => (d.id === id ? { ...d, ...patch } : d));
  save(K.docs, docs);
}
export async function removeDocument(id: string) {
  docs = docs.filter((d) => d.id !== id);
  save(K.docs, docs);
  try {
    const db = await open();
    db.transaction('files', 'readwrite').objectStore('files').delete(id);
  } catch { /* the details are gone; a stray file is harmless */ }
}

export async function addDocument(file: File, summary: string): Promise<Doc> {
  const doc: Doc = { id: uid(), name: file.name || 'Document', mime: file.type, addedAt: Date.now(), summary };
  try {
    const db = await open();
    await new Promise<void>((ok, bad) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(file, doc.id);
      tx.oncomplete = () => ok();
      tx.onerror = () => bad(tx.error);
    });
  } catch { /* the details are still kept; the original just is not */ }
  docs = [...docs, doc];
  save(K.docs, docs);
  return doc;
}

export async function documentFile(id: string): Promise<Blob | null> {
  try {
    const db = await open();
    return await new Promise((ok) => {
      const r = db.transaction('files').objectStore('files').get(id);
      r.onsuccess = () => ok((r.result as Blob) ?? null);
      r.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

// ---------- schedule helpers ----------
const at = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0).getTime();
};

/** Every scheduled dose of every active medicine on the given day, in time order. */
export function dosesOn(day: Date) {
  const out: { med: Medication; at: number }[] = [];
  for (const med of activeMedications()) {
    if (new Date(med.addedAt) > new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) continue;
    for (const t of med.times) out.push({ med, at: at(day, t) });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The next dose not yet answered, from the start of today, or null. Past unanswered doses come first (overdue). */
export function nextDose(now = Date.now()) {
  const today = new Date(now);
  const tomorrow = new Date(now + 24 * 3_600_000);
  const list = [...dosesOn(today), ...dosesOn(tomorrow)];
  return list.find((d) => !intakeFor(d.med.id, d.at) && d.at > now - 6 * 3_600_000) ?? null;
}

export function removeAllHealthRecords() {
  meds = [];
  intakes = [];
  notes = [];
  docs = [];
  for (const k of Object.values(K)) { try { localStorage.removeItem(k); } catch { /* blocked */ } }
  void open().then((db) => { db.transaction('files', 'readwrite').objectStore('files').clear(); }).catch(() => { /* none */ });
}
