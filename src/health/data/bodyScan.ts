import { DAY, DEMO, EMPTY, dayKey } from '../core/util';
import { logWeight, validKg } from './weight';

/**
 * Body composition scans: what a smart scale's app shows after a weigh-in (weight, BMI, body fat, muscle, water, bone, BMR, metabolic age,
 * visceral fat and so on), kept on this phone with the date. A scan can come from a screenshot of that app (read by the AI, then checked) or be
 * typed in. Every number is the one the scale gave; nothing here is worked out by this app. The weight of a scan is also logged as that day's
 * weight, so the weight chart has it. The screenshot itself can be kept too (see foodPhotos.ts, which stores pictures by id).
 */
export interface ScanField {
  key: ScanKey;
  label: string;
  unit: string;
  /** Decimals to show. */
  dp: number;
  /** The smallest and largest value that is believable; anything else is dropped. */
  min: number;
  max: number;
}

export const SCAN_KEYS = [
  'weight', 'bmi', 'bodyFat', 'muscleRate', 'bodyWater', 'boneMass', 'bmr', 'metabolicAge', 'visceralFat', 'subcutaneousFat',
  'proteinMass', 'muscleMass', 'fatFreeWeight', 'skeletalMuscleMass', 'idealWeight', 'waterWeight', 'fatMass', 'bodyScore',
] as const;
export type ScanKey = (typeof SCAN_KEYS)[number];

export const SCAN_FIELDS: ScanField[] = [
  { key: 'weight', label: 'Body weight', unit: 'kg', dp: 2, min: 20, max: 400 },
  { key: 'bmi', label: 'BMI', unit: '', dp: 2, min: 8, max: 80 },
  { key: 'bodyFat', label: 'Body fat', unit: '%', dp: 2, min: 1, max: 80 },
  { key: 'muscleRate', label: 'Muscle rate', unit: '%', dp: 2, min: 5, max: 100 },
  { key: 'bodyWater', label: 'Body water', unit: '%', dp: 2, min: 10, max: 90 },
  { key: 'boneMass', label: 'Bone mass', unit: 'kg', dp: 2, min: 0.5, max: 8 },
  { key: 'bmr', label: 'BMR', unit: 'kcal', dp: 0, min: 500, max: 4500 },
  { key: 'metabolicAge', label: 'Metabolic age', unit: 'years', dp: 0, min: 5, max: 110 },
  { key: 'visceralFat', label: 'Visceral fat', unit: '%', dp: 2, min: 0, max: 80 },
  { key: 'subcutaneousFat', label: 'Subcutaneous fat', unit: '%', dp: 2, min: 0, max: 80 },
  { key: 'proteinMass', label: 'Protein mass', unit: 'kg', dp: 2, min: 1, max: 60 },
  { key: 'muscleMass', label: 'Muscle mass', unit: 'kg', dp: 2, min: 5, max: 150 },
  { key: 'fatFreeWeight', label: 'Weight without fat', unit: 'kg', dp: 2, min: 10, max: 250 },
  { key: 'skeletalMuscleMass', label: 'Skeletal muscle mass', unit: 'kg', dp: 2, min: 5, max: 120 },
  { key: 'idealWeight', label: 'Ideal body weight', unit: 'kg', dp: 2, min: 20, max: 200 },
  { key: 'waterWeight', label: 'Water weight', unit: 'kg', dp: 2, min: 5, max: 200 },
  { key: 'fatMass', label: 'Fat mass', unit: 'kg', dp: 2, min: 1, max: 200 },
  { key: 'bodyScore', label: 'Body score', unit: '', dp: 1, min: 0, max: 100 },
];

export const fieldOf = (key: ScanKey): ScanField => SCAN_FIELDS.find((f) => f.key === key) as ScanField;

export type ScanValues = Partial<Record<ScanKey, number>>;

export interface BodyScan {
  id: string;
  /** "YYYY-MM-DD", the day of the weigh-in. */
  day: string;
  /** When it was saved, in ms. */
  at: number;
  values: ScanValues;
  /** The word the scale's app put under a number (for example "EXCELLENT" or "HIGH"), as it was shown. */
  labels?: Partial<Record<ScanKey, string>>;
  obesityLevel?: string;
  obesityGrade?: string;
  /** What the report says about the person: age in years, height as written (for example 5.4), gender as written. */
  about?: { age?: number; height?: string; gender?: string };
  /** The id of the saved screenshot (see foodPhotos.ts). */
  photo?: string;
  source: 'screenshot' | 'typed';
}

const KEY = 'h2ai.bodyscan.v1';
let list: BodyScan[] = [];
let persist = true;
let ready = false;
const subs = new Set<() => void>();
let version = 0;

const num = (v: unknown): number | undefined => {
  const x = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : (v as number);
  return typeof x === 'number' && Number.isFinite(x) ? x : undefined;
};

/** Keeps only the numbers that are believable for their field, rounded to what the field shows. */
export function cleanValues(raw: Record<string, unknown> | undefined): ScanValues {
  const out: ScanValues = {};
  for (const f of SCAN_FIELDS) {
    const v = num(raw?.[f.key]);
    if (v === undefined || v < f.min || v > f.max) continue;
    const p = 10 ** f.dp;
    out[f.key] = Math.round(v * p) / p;
  }
  return out;
}

function ensure() {
  if (ready) return;
  ready = true;
  if (DEMO) {
    persist = false;
    if (!EMPTY) seedDemo();
    return;
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) list = (JSON.parse(raw) as BodyScan[]).filter((s) => s && typeof s.day === 'string' && s.values && typeof s.values === 'object');
  } catch {
    list = [];
  }
  list.sort(byNewest);
}

const byNewest = (a: BodyScan, b: BodyScan) => (a.day === b.day ? b.at - a.at : a.day < b.day ? 1 : -1);

function save() {
  version++;
  subs.forEach((f) => f());
  if (!persist) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked */
  }
}

function seedDemo() {
  const mk = (back: number, v: ScanValues, labels: BodyScan['labels']): BodyScan => {
    const d = new Date(Date.now() - back * DAY);
    return { id: `demo-scan-${back}`, day: dayKey(d), at: d.getTime(), values: v, labels, obesityLevel: 'OWT', obesityGrade: 'Pre-obesity', about: { age: 38, height: '5.7', gender: 'male' }, source: 'typed' };
  };
  list = [
    mk(0, { weight: 74.2, bmi: 25.9, bodyFat: 22.4, muscleRate: 73.1, bodyWater: 55.6, boneMass: 3.1, bmr: 1612, metabolicAge: 34, visceralFat: 9.8, subcutaneousFat: 18.9, proteinMass: 17.6, muscleMass: 55.3, fatFreeWeight: 57.6, skeletalMuscleMass: 33.4, idealWeight: 66.3, waterWeight: 41.2, fatMass: 16.6, bodyScore: 81 }, { weight: 'OVER WEIGHT', bodyFat: 'HIGH', bodyWater: 'EXCELLENT', bmr: 'EXCELLENT' }),
    mk(21, { weight: 75.6, bmi: 26.4, bodyFat: 23.5, muscleRate: 72.4, bodyWater: 54.9, boneMass: 3.1, bmr: 1598, metabolicAge: 36, visceralFat: 10.4, subcutaneousFat: 19.8, proteinMass: 17.3, muscleMass: 54.8, fatFreeWeight: 57.8, skeletalMuscleMass: 33.0, idealWeight: 66.3, waterWeight: 41.5, fatMass: 17.8, bodyScore: 78 }, { weight: 'OVER WEIGHT', bodyFat: 'HIGH' }),
  ];
}

/** Every scan, newest first. */
export const scans = (): BodyScan[] => {
  ensure();
  return list;
};
export const latestScan = (): BodyScan | null => scans()[0] ?? null;
/** The scan just before this one, or null. */
export const scanBefore = (s: BodyScan): BodyScan | null => {
  const all = scans();
  const i = all.findIndex((x) => x.id === s.id);
  return i >= 0 ? (all[i + 1] ?? null) : null;
};
/** The ids of the screenshots that scans point at. */
export const scanPhotoIds = (): string[] => scans().flatMap((s) => (s.photo ? [s.photo] : []));

export type NewScan = Omit<BodyScan, 'id' | 'at'> & { at?: number };

/** Saves a scan and returns it. Its weight is logged as that day's weight. */
export function addScan(input: NewScan): BodyScan {
  ensure();
  const at = input.at ?? Date.now();
  const scan: BodyScan = { ...input, values: cleanValues(input.values as Record<string, unknown>), id: `s${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`, at };
  list = [scan, ...list].sort(byNewest);
  const kg = scan.values.weight;
  if (kg !== undefined && validKg(kg)) logWeight(scan.day, kg);
  save();
  return scan;
}

export function removeScan(id: string) {
  ensure();
  list = list.filter((s) => s.id !== id);
  save();
}

/** Puts a scan back as it was (Undo of a delete). Its weight reading stays as it was. */
export function restoreScan(s: BodyScan) {
  ensure();
  if (list.some((x) => x.id === s.id)) return;
  list = [s, ...list].sort(byNewest);
  save();
}

/** Changes whenever the scans do, for `useSyncExternalStore`. */
export const onScans = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const scanVersion = () => version;

/** How a value moved from the scan before: the signed change, or null when either scan lacks it. */
export function change(now: BodyScan, before: BodyScan | null, key: ScanKey): number | null {
  const a = now.values[key];
  const b = before?.values[key];
  if (a === undefined || b === undefined) return null;
  const f = fieldOf(key);
  const d = Math.round((a - b) * 10 ** f.dp) / 10 ** f.dp;
  return d;
}

/** The word under a number, sorted into a tone: green is good, amber needs a look, red needs attention, blue is a note. */
export type Tone = 'good' | 'watch' | 'bad' | 'note';
export function toneOfLabel(label: string | undefined): Tone | null {
  if (!label) return null;
  const w = label.trim().toLowerCase();
  if (/(excellent|normal|good|optimal|healthy|standard|great|fit)/.test(w)) return 'good';
  if (/(obese|very high|danger|severe|critical)/.test(w)) return 'bad';
  if (/(over|high|alert|average|moderate|warning|borderline|above)/.test(w)) return 'watch';
  if (/(low|under|thin|below)/.test(w)) return 'note';
  return 'note';
}

export const fmt = (key: ScanKey, v: number) => v.toLocaleString('en-US', { minimumFractionDigits: fieldOf(key).dp, maximumFractionDigits: fieldOf(key).dp });

/** For tests: start again with nothing kept. */
export function resetScansForTest() {
  list = [];
  ready = true;
  persist = false;
  version++;
}
