/**
 * Reading a screenshot of a smart scale's body composition report with the AI: every number printed on it, and the word under each (for
 * example "EXCELLENT"). The AI only copies what is printed; it is told not to work anything out. The person checks the numbers before the scan
 * is saved. Sent with the person's own key, like the food photos.
 */
import { OnDeviceOcr, onDeviceOcrSupported } from '../../native/onDeviceOcr';
import { DEMO } from '../core/util';
import { SCAN_FIELDS, SCAN_KEYS, cleanValues } from './bodyScan';
import type { BodyScan, ScanKey, ScanValues } from './bodyScan';
import { parseBodyScanOcr } from './bodyScanOcr';
import { GeminiError, askParsed, chatKey } from './gemini';
import type { Part } from './gemini';

export interface ScanReading {
  values: ScanValues;
  labels: BodyScan['labels'];
  obesityLevel?: string;
  obesityGrade?: string;
  about?: BodyScan['about'];
  /** "YYYY-MM-DD" when the screenshot shows a date. */
  day?: string;
}

const PROMPT = `This should be a screenshot from a smart scale's app showing a body composition report. Copy the numbers printed on it. Never guess, invent, calculate, estimate or correct anything, and leave out any number that is not clearly readable. If the image is not a body composition report (a blank picture, a photo of something else, another kind of screen), set "isReport" to false and leave "values" empty. Never use example numbers.
Reply with ONLY a JSON object, no markdown:
{"isReport": boolean, "values": {${SCAN_KEYS.map((k) => `"${k}": number`).join(', ')}}, "labels": {"<key>": "the word printed under that number, for example EXCELLENT, HIGH, OBESE, NORMAL, LOW, ALERT, AVERAGE"}, "obesityLevel": string, "obesityGrade": string, "about": {"age": number, "height": string, "gender": string}, "date": "YYYY-MM-DD" or ""}
The keys are: ${SCAN_FIELDS.map((f) => `${f.key} = ${f.label}${f.unit ? ` (${f.unit})` : ''}`).join('; ')}.
Numbers are plain numbers without units. "height" is written as shown (for example 5.4). Leave out any key that is not on the screenshot. "date" is the date of the measurement only if the screenshot shows one.`;

const text = (v: unknown, max = 40) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export function parseScan(raw: string): ScanReading {
  const a = raw.indexOf('{');
  const b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) throw new GeminiError('Could not read the answer. Try again.', 0);
  let o: Record<string, any>;
  try {
    o = JSON.parse(raw.slice(a, b + 1));
  } catch {
    throw new GeminiError('Could not read the answer. Try again.', 0);
  }
  if (o.isReport === false) throw new GeminiError('That does not look like a body composition report. Choose a screenshot of the whole report from your scale’s app.', 0);
  const values = cleanValues(o.values ?? o);
  if (Object.keys(values).length < 3) throw new GeminiError('No body measurements found. Try a clearer screenshot of the whole report.', 0);
  const labels: NonNullable<BodyScan['labels']> = {};
  for (const k of SCAN_KEYS) {
    const w = text(o.labels?.[k], 24);
    if (w) labels[k as ScanKey] = w.toUpperCase();
  }
  const age = Number(o.about?.age);
  const day = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && new Date(o.date).getTime() <= Date.now() ? o.date : undefined;
  return {
    values,
    labels,
    obesityLevel: text(o.obesityLevel),
    obesityGrade: text(o.obesityGrade),
    about: { ...(Number.isFinite(age) && age > 0 && age < 120 ? { age: Math.round(age) } : {}), ...(text(o.about?.height, 12) ? { height: text(o.about?.height, 12) } : {}), ...(text(o.about?.gender, 12) ? { gender: text(o.about?.gender, 12) } : {}) },
    day,
  };
}

/**
 * Reads a smart-scale body composition screenshot (JPEG/PNG as base64).
 * - On Android: runs 100% offline Google ML Kit Text Recognition v2 FIRST (zero network, no API key needed).
 * - Falls back to Gemini vision only when on-device OCR finds < 3 fields and a key is configured.
 */
export async function readBodyScan(base64: string): Promise<ScanReading> {
  if (onDeviceOcrSupported() && !DEMO) {
    try {
      const ocr = await OnDeviceOcr.recognizeBase64({ base64 });
      const parsed = parseBodyScanOcr(ocr);
      if (parsed && Object.keys(parsed.values).length >= 3) return parsed;
    } catch {
      // Fall through to Gemini fallback (if a key is set) or report error
    }
  }
  const key = chatKey();
  if (DEMO && !key) {
    await new Promise((r) => setTimeout(r, 900));
    return {
      values: { weight: 73.8, bmi: 25.7, bodyFat: 22.0, muscleRate: 73.4, bodyWater: 55.9, boneMass: 3.1, bmr: 1620, metabolicAge: 33, visceralFat: 9.5, subcutaneousFat: 18.6, proteinMass: 17.7, muscleMass: 55.5, fatFreeWeight: 57.6, skeletalMuscleMass: 33.5, idealWeight: 66.3, waterWeight: 41.3, fatMass: 16.2, bodyScore: 82 },
      labels: { weight: 'OVER WEIGHT', bodyFat: 'HIGH', bodyWater: 'EXCELLENT', bmr: 'EXCELLENT' },
      obesityLevel: 'OWT',
      obesityGrade: 'Pre-obesity',
      about: { age: 38, height: '5.7', gender: 'male' },
    };
  }
  if (!key) {
    throw new GeminiError('On-device OCR could not find enough body measurements. Try a clearer, straight-on screenshot.', 0);
  }
  const parts: Part[] = [{ text: PROMPT }, { inlineData: { mimeType: 'image/jpeg', data: base64 } }];
  const r = await askParsed(key, parts, true, parseScan);
  return r.value;
}
