/**
 * Everything the coach is told, in one place:
 * - Saved memories (`memoryLines`)
 * - Computed averages & trends (`coachDigest`)
 * - De-identified structured Lab Panels & latest CBC report (`labDigestLines`)
 * - Today's circadian meal timing window (`mealTimingDigestLines`)
 * - Opt-in Android screen time & bedtime apps (`screenTimeDigestLines`)
 * - Watch/log summary (`summaryContext`)
 *
 * Privacy-first: runs `scrubPii()` locally on-device BEFORE returning outbound context,
 * dropping hard IDs (Aadhaar, ABHA, PAN, phone, email, MRN) and tokenizing names.
 */
import { ctxOn } from './aiContext';
import { getLatestCbcReport } from './cbcParser';
import { coachDigest } from './coachDigest';
import { memoryLines } from './coachMemory';
import { inRange } from './food';
import type { AppData } from './health';
import { summarizeDailyTiming } from './mealTiming';
import { scrubPii } from './piiScrubber';
import { screenTimeDigestLines } from './screenTimeContext';
import { summaryContext } from './summary';
import { startOfDay } from '../core/util';

const LAB_PANELS_KEY = 'h2ai.vitals.labPanels.v3';

interface StoredPanel {
  code: string;
  name: string;
  status: string;
  date?: string;
  markers: { name: string; value: number; unit: string; lo: number; hi: number; status: string }[];
}

/** Compact, de-identified summary of Vitals lab panels + latest local CBC report. */
function labDigestLines(): string[] {
  if (!ctxOn('records')) return [];
  const L: string[] = [];

  try {
    const raw = localStorage.getItem(LAB_PANELS_KEY);
    if (raw) {
      const panels = JSON.parse(raw) as StoredPanel[];
      if (Array.isArray(panels)) {
        const completed = panels.filter((p) => p.status === 'completed' && p.markers?.length);
        const flagged = completed.flatMap((p) =>
          p.markers
            .filter((m) => m.status !== 'optimal')
            .map((m) => `${m.name} ${m.value} ${m.unit} (ref ${m.lo}-${m.hi}, ${m.status})`),
        );
        if (completed.length) {
          L.push(`- Completed lab panels: ${completed.map((p) => `${p.code}${p.date ? ` (${p.date})` : ''}`).join(', ')}.`);
        }
        if (flagged.length) {
          L.push(`- Flagged lab markers (de-identified): ${flagged.slice(0, 14).join('; ')}.`);
        }
      }
    }
  } catch {
    /* ignore storage errors */
  }

  const cbc = getLatestCbcReport();
  if (cbc && cbc.markerCount > 0) {
    const entries = Object.entries(cbc.markers)
      .slice(0, 13)
      .map(([id, m]) => `${id.toUpperCase()} ${m.value}${m.unit ? ` ${m.unit}` : ''}${m.lo !== undefined && m.hi !== undefined ? ` (ref ${m.lo}-${m.hi})` : ''}`);
    if (entries.length) {
      const dateText = new Date(cbc.parsedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
      L.push(`- Latest structured CBC (${dateText}, ${cbc.markerCount} markers): ${entries.join(', ')}.`);
    }
  }

  return L.length ? ['', '## Structured lab panels (de-identified; numbers & lab reference ranges only)', ...L] : [];
}

/** Today's circadian meal-timing window & overnight fast summary. */
function mealTimingDigestLines(): string[] {
  if (!ctxOn('food')) return [];
  try {
    const todayMeals = inRange(startOfDay(new Date()).getTime());
    if (!todayMeals.length) return [];
    const t = summarizeDailyTiming(todayMeals);
    const L: string[] = [];
    if (t.eatingWindowHrs !== null && t.overnightFastHrs !== null) {
      L.push(`- Eating window today: ${t.eatingWindowHrs} h (overnight fast ~${t.overnightFastHrs} h).`);
    }
    const logged = t.slots.filter((s) => s.actual).map((s) => `${s.label} at ${s.actual!.timeLabel} (${s.actual!.statusLabel})`);
    if (logged.length) L.push(`- Meal timing slots: ${logged.join(', ')}.`);
    return L.length ? ['', '## Meal timing today', ...L] : [];
  } catch {
    return [];
  }
}

export function coachContext(d: AppData): string {
  // What the coach remembers and the app's own figures come first: they are short and matter most, so a long export after them is what gets cut.
  const raw = [
    ...memoryLines(),
    ...coachDigest(d),
    ...labDigestLines(),
    ...mealTimingDigestLines(),
    ...screenTimeDigestLines(),
    summaryContext(d),
  ].join('\n');

  // Scrub PII locally on-device and wrap inside explicit untrusted-data delimiters.
  const clean = scrubPii(raw).text;
  return `<patient_data>\n${clean}\n</patient_data>`;
}
