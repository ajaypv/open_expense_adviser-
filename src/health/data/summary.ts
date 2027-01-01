/**
 * The AI summary of the day. It sends the same text that "Copy for AI" builds (today's numbers from the watch, food, sleep,
 * stress, blood oxygen), plus the week of walking, today's medicines and the body's part scores, and asks Gemini for a short
 * read: how the day is going, what is working, what to watch and what to do next, with a few body parts called out.
 *
 * It coaches, it does not diagnose, and it never touches medicines. One summary is kept for the day so a new one only costs
 * tokens when the user asks for it.
 */
import { findingStatus, statusWords } from './findingFlags';
import { app } from '../core/store';
import { DEMO, dayKey } from '../core/util';
import { assess } from './gaps';
import { buildExport } from './export';
import { ctxOn, scopeExport } from './aiContext';
import { askParsed, GeminiError } from './gemini';
import type { AppData } from './health';
import { computeScores } from './layers';
import { REGIONS } from './nutrients';
import type { RegionId } from './nutrients';
import { activeMedications, documents, dosesOn, healthNotes, intakeFor } from './records';
import { currentWalking, stepGoal } from './walking';
import { dietBalanceOn } from './dietBalance';
import { myAge, myHeight } from './profile';
import { calorieGoal, macroTargets } from './goals';
import { WATER_GOAL, waterOn } from './water';
import { weightEntries, weightGoal } from './weight';
import { HABITS, answersOn } from './checkin';
import { bodyAge, vitality } from './vitality';
import { fieldOf, fmt, latestScan } from './bodyScan';
import { journalActivityExport } from './journal/journalExport';
import type { ExportData } from './types';

export interface AreaTag { region: RegionId; level: 'good' | 'watch'; note: string; tip: string; /** 2 to 4 words, shown beside the part on the body. */ short: string }
/** One food or one kind of movement from today: what the body uses it for and how it is affecting you now. */
export interface Insight { name: string; uses: string; effect: string }
export interface Summary {
  food: Insight[];
  exercise: Insight[];
  /** 0 to 100: how the day is going overall, from all the activity and data there is. */
  score: number | null;
  /** How each area did (movement, sleep, food, water, heart and stress, medicines), with a few words on why. */
  scoreParts?: { name: string; score: number; note: string }[];
  /** The AI's estimate of the body's age, from the watch readings, for the age the person gave (`age`); what moved it, each in years (negative is younger). */
  bodyAge?: { years: number; age: number; factors: { name: string; years: number; note: string }[] } | null;
  headline: string;
  today: string;
  wins: string[];
  watch: string[];
  todo: string[];
  areas: AreaTag[];
}
export interface Stored { day: string; at: number; summary: Summary }

const KEY = 'h2ai.summary';
const REGION_IDS = REGIONS.map((r) => r.id);

/** The body parts the latest summary pointed at. The body paints these on the overview and the full view lists the note. */
export const aiTags = new Map<RegionId, AreaTag>();

function paintTags(s: Summary | null) {
  aiTags.clear();
  for (const a of s?.areas ?? []) aiTags.set(a.region, a);
}

export function cachedSummary(): Stored | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (o && o.day === dayKey(new Date()) && o.summary?.headline) { paintTags(o.summary); return o; }
  } catch { /* nothing kept */ }
  paintTags(null);
  return null;
}

export function clearSummary() {
  try { localStorage.removeItem(KEY); } catch { /* blocked */ }
  paintTags(null);
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * What the person has told the app, and the app's own figures: age, goals, water, the check-in, the overall score and the body age. Each part
 * follows the same switches as the rest (body, food, records), so nothing is added that was switched off. Without these the model only has
 * the watch's numbers and cannot say whether 1,700 steps or 800 kcal is a lot for this person.
 */
export function aboutMe(d: AppData): string[] {
  const lines: string[] = [];
  const body = ctxOn('body');
  const age = body ? myAge() : null;
  if (age !== null) lines.push(`- Age: ${age} years (I told the app; the watch does not know it).`);
  const heightCm = body ? myHeight() : null;
  if (heightCm !== null) {
    const totalIn = heightCm / 2.54;
    const ft = Math.floor(totalIn / 12);
    const inches = Math.round(totalIn % 12);
    lines.push(`- Height: ${Math.round(heightCm * 10) / 10} cm (${ft} ft ${inches} in).`);
  }
  const scan = body ? latestScan() : null;
  const prefSex = (() => {
    try {
      const p = JSON.parse(localStorage.getItem('h2ai.bodycomp.prefs.v1') ?? 'null') as { sex?: string } | null;
      return p?.sex === 'male' || p?.sex === 'female' ? p.sex : null;
    } catch {
      return null;
    }
  })();
  const sex = body ? (prefSex ?? (scan?.about?.gender?.toLowerCase().includes('f') ? 'female' : scan?.about?.gender?.toLowerCase().includes('m') ? 'male' : null)) : null;
  if (sex) lines.push(`- Biological sex: ${sex}.`);
  const goal = body ? weightGoal() : null;
  if (goal !== null) lines.push(`- Weight goal: ${goal} kg.`);
  const logged = body ? weightEntries().slice(-5) : [];
  if (logged.length) lines.push(`- Weights I typed in: ${logged.map((e) => `${e.day} ${e.kg} kg`).join(', ')}.`);
  if (scan) {
    const keys = ['bmi', 'bodyFat', 'muscleRate', 'visceralFat', 'metabolicAge', 'bodyScore'] as const;
    const said = keys.flatMap((k) => (scan.values[k] === undefined ? [] : [`${fieldOf(k).label.toLowerCase()} ${fmt(k, scan.values[k] as number)}${fieldOf(k).unit ? ` ${fieldOf(k).unit}` : ''}`]));
    if (said.length) lines.push(`- Latest smart-scale body scan (${scan.day}, the scale's own estimates): ${said.join(', ')}.`);
  }
  if (ctxOn('heart')) {
    const temp = d.byId.get('bodyTemperature');
    const latestTemp = temp?.latest?.value;
    if (typeof latestTemp === 'number' && Number.isFinite(latestTemp) && typeof temp?.avg === 'number' && Number.isFinite(temp.avg)) {
      const delta = Math.round((latestTemp - temp.avg) * 10) / 10;
      lines.push(`- Skin temperature delta from baseline: ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} °C.`);
    }
  }
  if (ctxOn('food')) {
    const kcal = calorieGoal();
    const m = macroTargets(kcal);
    lines.push(`- Daily food goal: ${kcal} kcal (about ${m.protein} g protein, ${m.carbs} g carbs, ${m.fat} g fat).`);
    lines.push(`- Water logged in the app today: ${waterOn(new Date())} ml (goal ${WATER_GOAL} ml).`);
    const bal = dietBalanceOn(d.now);
    if (bal.score !== null) {
      lines.push(`- Diet quality score today: ${(bal.score / 10).toFixed(1)}/10 (${bal.status}) — ${bal.reason}`);
    }
  }
  if (ctxOn('records')) {
    const today = answersOn(d.now);
    const said = HABITS.flatMap((h) => (today[h.key] === undefined ? [] : [`${h.ask} ${today[h.key] ? 'yes' : 'no'}`]));
    if (said.length) lines.push(`- Check-in today: ${said.join('; ')}.`);
  }
  if (ctxOn('sleep') && ctxOn('heart') && ctxOn('activity')) {
    const v = vitality(d);
    if (v.score !== null) lines.push(`- The app's overall score for today: ${v.score}/100 (${v.word}), from ${v.parts.map((p) => `${p.name.toLowerCase()} ${p.text}`).join(', ')}.`);
    const ba = age !== null ? bodyAge(d, age) : null;
    if (ba) lines.push(`- The app's body-age estimate: ${ba.years} (${ba.younger >= 0 ? `${ba.younger} years younger` : `${-ba.younger} years older`} than my age), moved by ${ba.factors.map((f) => `${f.name.toLowerCase()} ${f.text}`).join(', ')}. It is a rough estimate, not a medical result.`);
  }
  const unknown = [
    ...(!sex ? ['my sex'] : []),
    'diet (vegetarian or not)',
    'medical history',
    'allergies',
  ];
  lines.push(`- Not known to the app: ${unknown.join(', ')}. Do not guess them.`);
  return ['', '## About me and my goals (what I told the app, and the app\'s own figures)', ...lines];
}

/** Everything the model is shown, as plain text. No name and no coordinates. Place names and times are included when place tracking is on and the Places switch is on. */
export function summaryContext(d: AppData, exportData: ExportData | null = app.exportData): string {
  const out: string[] = [];
  if (exportData) out.push(buildExport(scopeExport(exportData), 'text', { ask: false, places: true }));

  const w = ctxOn('activity') ? currentWalking() : null;
  if (w) {
    const days = w.days.slice(-7);
    out.push('', '## Walking, last 7 days', `- Step goal ${stepGoal().toLocaleString()} a day. ${days.map((x) => `${x.date.toLocaleDateString([], { weekday: 'short' })} ${x.steps === null ? 'no data' : x.steps.toLocaleString()}`).join(', ')}`);
    const hours = w.hourly.map((v, h) => (v ? `${pad(h)}h ${v}` : '')).filter(Boolean);
    if (hours.length) out.push(`- Steps by hour today: ${hours.join(', ')}`);
  }

  const now = Date.now();
  const records = ctxOn('records');
  const doses = records ? dosesOn(new Date()) : [];
  if (doses.length) {
    const taken = doses.filter((x) => intakeFor(x.med.id, x.at)?.status === 'taken').length;
    const missed = doses.filter((x) => !intakeFor(x.med.id, x.at) && x.at < now - 3_600_000).length;
    out.push('', '## Medicines and supplements (names only)', `- Tracked: ${activeMedications().map((m) => m.name).join(', ')}. Doses due today ${doses.length}, taken ${taken}, past due and not marked ${missed}.`);
  }
  // an ended illness or hospital stay still belongs in the history for two years
  const notes = records ? healthNotes().filter((n) => n.status === 'active' || Date.now() - (n.until ?? n.date) < 730 * 86_400_000) : [];
  if (notes.length) out.push('', '## Health notes the user added', ...notes.map((n) => `- ${n.kind}: ${n.title}${n.region ? ` (body part: ${n.region})` : ''}${n.date ? `, since ${new Date(n.date).toISOString().slice(0, 10)}` : ''}${n.until ? `, until ${new Date(n.until).toISOString().slice(0, 10)}` : n.status === 'resolved' ? ', resolved' : ', ongoing'}${n.notes ? `, ${n.notes}` : ''}`));

  const saved = records ? documents().filter((x) => x.title || x.findings?.length).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.addedAt - a.addedAt).slice(0, 8) : [];
  if (saved.length) {
    out.push('', '## Medical records the user saved (copied from their documents; do not interpret beyond what they say)');
    for (const x of saved) {
      out.push(`- ${x.date ?? new Date(x.addedAt).toISOString().slice(0, 10)} ${x.kind ?? 'record'}: ${x.title ?? x.name}${x.summary ? `. ${x.summary}` : ''}`);
      if (x.findings?.length) out.push(`  Results: ${x.findings.slice(0, 40).map((f) => `${f.name} ${f.value}${f.unit ? ` ${f.unit}` : ''}${f.range ? ` (range ${f.range})` : ''}${statusWords(findingStatus(f)) ? ` (${statusWords(findingStatus(f))})` : ''}`).join('; ')}`);
    }
  }

  out.push(...aboutMe(d));

  const sc = computeScores(d, assess(d));
  const allOn = ctxOn('food') && ctxOn('sleep') && ctxOn('activity');
  const parts = !allOn ? [] : REGIONS.flatMap((r) => (sc.overview[r.id] === undefined ? [] : [`${r.id} ${Math.round((sc.overview[r.id] as number) * 100)}%`]));
  if (parts.length) out.push('', '## Body part support scores (how well logged food, steps/workouts and sleep cover each part; low means thin data or low coverage, not illness)', `- ${parts.join(', ')}`);
  return out.join('\n');
}

const RULES = `You are the daily coach inside a personal health tracker. Read the user's data for today and write a short, useful summary in plain words, addressed to "you".
Rules:
- Use only the data given. If something is missing, say so in one short phrase instead of guessing. Never invent numbers.
- Compare today with the user's own recent days where the data allows (steps against the goal and the week, sleep against 7h 30m, resting heart rate and stress against the baseline).
- You are not a doctor. No diagnosis, no medical advice, no medicine or dose advice (never tell the user to start, stop, skip or change a medicine). If blood oxygen, heart rate or anything else looks worrying, say it is worth asking a doctor, calmly.
- Be specific and practical: name the number and what to do about it. No filler, no scare words, no emojis.
- Keep it short: "headline" one sentence (under 90 characters), "today" two or three sentences, each list item under 110 characters.
- "areas" are 1 to 4 body parts the data points to (food gaps, a lot or little activity, short sleep, high stress, a health note the user added). region must be one of [${REGION_IDS.join(', ')}]. level is "watch" or "good". short is 2 to 4 words saying why, to label the part on a body picture (for example "short sleep", "low protein", "steady and calm"). note says why in one sentence from the data; tip is one small thing to try (for example a food, a walk, an earlier bedtime).
- "food" has one entry for each meal or food logged TODAY (at most 5; merge small ones): name is the food, uses is what the body uses it for (for example "protein repairs muscle", "fibre feeds gut bacteria"), effect is how it is likely affecting the user today given the rest of their day (energy, fullness, recovery, sleep later). Empty array if nothing was logged today.
- "exercise" has one entry for each workout or main movement TODAY (walking counts, at most 4): name is the activity with its size (for example "Walk, 3,511 steps"), uses is what it works or trains (muscles, heart, joints), effect is how it is affecting the user now (heart rate, calorie burn, mood, recovery). Empty array if nothing happened yet.
- Keep each uses and effect under 90 characters, general and educational, never a diagnosis.
- "score" is a whole number 0 to 100 for how the day is going overall, from ALL the activity and data there is, not one part: movement (steps against goal, workouts, time sitting at one place), sleep against 7h 30m, food logged against the calorie goal and protein, water against the goal, calm heart and stress, medicines taken as planned, the check-in habits, and the weight or body-scan trend. Give each part with data a fair share and leave out a part with no data instead of guessing it. 80+ is a good day, 50 to 79 is mixed, under 50 needs care. Base it only on data that exists.
- "scoreParts" lists the parts that made the score, 3 to 6 of them, only those with data: name is one or two words (Movement, Sleep, Food, Water, Heart, Medicines, Body), score is 0 to 100 for that part, note is under 50 characters saying why (for example "5,100 of 8,000 steps").
- "bodyAge" is your estimate of the age of my body, in whole years, only when my age is given above and there is enough to go on (resting heart rate, fitness or VO2 max, steps and workouts, sleep, weight, the body scan); otherwise null. Start from my real age and move it by what the data shows, never more than 12 years either way. "factors" lists 2 to 4 things that moved it: name is one or two words (Heart, Fitness, Activity, Sleep, Weight), years is a whole number of years it moved the estimate (negative is younger, positive is older), note is under 50 characters saying why. It is a rough estimate, not a medical result.
Reply with ONLY JSON, no markdown: {"score":number,"scoreParts":[{"name":string,"score":number,"note":string}],"bodyAge":{"years":number,"factors":[{"name":string,"years":number,"note":string}]}|null,"food":[{"name":string,"uses":string,"effect":string}],"exercise":[{"name":string,"uses":string,"effect":string}],"headline":string,"today":string,"wins":string[] (0 to 3),"watch":string[] (0 to 3),"todo":string[] (exactly 3 concrete things for the rest of today or tomorrow),"areas":[{"region":string,"level":"watch"|"good","note":string,"tip":string}]}`;

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const list = (v: unknown, n: number, max = 130) => (Array.isArray(v) ? v : []).map((x) => str(x, max)).filter(Boolean).slice(0, n);

export function parseSummary(text: string, age: number | null = null): Summary {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  let o: any;
  try { o = JSON.parse(text.slice(a, b + 1)); } catch { throw new GeminiError('Could not read the summary. Try again.', 0); }
  const seen = new Set<string>();
  const areas: AreaTag[] = [];
  for (const x of Array.isArray(o.areas) ? o.areas : []) {
    if (!REGION_IDS.includes(x?.region) || seen.has(x.region)) continue;
    seen.add(x.region);
    areas.push({ region: x.region, level: x.level === 'good' ? 'good' : 'watch', note: str(x.note, 160), tip: str(x.tip, 140), short: str(x.short, 28) || str(x.note, 160).split(/[.,;]/)[0].slice(0, 26) });
  }
  const ins = (v: unknown, n: number): Insight[] => (Array.isArray(v) ? v : []).map((x: any) => ({ name: str(x?.name, 60), uses: str(x?.uses, 110), effect: str(x?.effect, 120) })).filter((x) => x.name && (x.uses || x.effect)).slice(0, n);
  const sc = Number(o.score);
  const scoreParts = (Array.isArray(o.scoreParts) ? o.scoreParts : [])
    .map((x: any) => ({ name: str(x?.name, 24), score: Math.min(100, Math.max(0, Math.round(Number(x?.score)))), note: str(x?.note, 60) }))
    .filter((x: { name: string; score: number }) => x.name && Number.isFinite(x.score))
    .slice(0, 6);
  const by = Math.round(Number(o.bodyAge?.years));
  const bodyAge = age !== null && Number.isFinite(by) && by >= 10 && by <= 110
    ? { years: Math.min(age + 12, Math.max(age - 12, by)), age, factors: (Array.isArray(o.bodyAge?.factors) ? o.bodyAge.factors : []).map((x: any) => ({ name: str(x?.name, 24), years: Math.max(-12, Math.min(12, Math.round(Number(x?.years)))), note: str(x?.note, 60) })).filter((x: { name: string; years: number }) => x.name && Number.isFinite(x.years)).slice(0, 4) }
    : null;
  const s: Summary = { food: ins(o.food, 5), exercise: ins(o.exercise, 4), bodyAge, score: Number.isFinite(sc) ? Math.min(100, Math.max(0, Math.round(sc))) : null, scoreParts, headline: str(o.headline, 120), today: str(o.today, 420), wins: list(o.wins, 3), watch: list(o.watch, 3), todo: list(o.todo, 3), areas: areas.slice(0, 4) };
  if (!s.headline || !s.today) throw new GeminiError('Could not read the summary. Try again.', 0);
  return s;
}

export async function makeSummary(key: string, d: AppData): Promise<Stored> {
  const journal = ctxOn('journal') ? await journalActivityExport(app.days) : undefined;
  const exportData = app.exportData ? { ...app.exportData, journal } : null;
  const summary = DEMO && !key ? await demoSummary() : (await askParsed(key, [{ text: `${RULES}\n\nToday is ${new Date().toDateString()}, ${pad(new Date().getHours())}:${pad(new Date().getMinutes())} now.\n\n${summaryContext(d, exportData)}` }], true, (text) => parseSummary(text, ctxOn('body') ? myAge() : null))).value;
  const stored: Stored = { day: dayKey(new Date()), at: Date.now(), summary };
  try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch { /* not kept */ }
  paintTags(summary);
  return stored;
}

async function demoSummary(): Promise<Summary> {
  await new Promise((r) => setTimeout(r, 900));
  return {
    score: 68,
    scoreParts: [
      { name: 'Movement', score: 74, note: '3,500 steps, 74% of goal' },
      { name: 'Sleep', score: 62, note: '5 h 40 m, under your 7 h 30 m' },
      { name: 'Food', score: 66, note: 'logged, protein a little low' },
      { name: 'Water', score: 55, note: '0.8 L of 2 L so far' },
      { name: 'Heart', score: 82, note: 'resting rate steady' },
    ],
    food: [
      { name: 'Eggs and toast', uses: 'Protein repairs muscle, carbs refill energy.', effect: 'Steady energy this morning and a good start on protein.' },
      { name: 'Rice and dal', uses: 'Carbs fuel the walk, lentils add protein and fibre.', effect: 'Filling, though protein is still under target for the day.' },
    ],
    exercise: [
      { name: 'Walk, about 3,500 steps', uses: 'Works legs and heart, loosens joints.', effect: 'Lifts mood and burns a little; short sleep makes it feel harder.' },
    ],
    headline: 'Active day, but sleep is the weak spot.',
    today: 'You are at 74% of your step goal with an afternoon peak, and your resting heart rate is in line with last week. Last night was short at 5 h 40 m, which usually shows up as higher stress by evening.',
    wins: ['Steps are ahead of your 7-day average.', 'Blood oxygen stayed at 96 to 98%.'],
    watch: ['Sleep was 1 h 50 m under your 7 h 30 m target.', 'Protein is low at about 38 g so far.'],
    todo: ['Walk 20 minutes after dinner to reach your goal.', 'Add a protein food at your next meal, like eggs, curd or dal.', 'Aim to be in bed 45 minutes earlier tonight.'],
    areas: [
      { region: 'brain', level: 'watch', note: 'Short sleep two nights in a row.', tip: 'A wind-down hour without screens can help.', short: 'short sleep' },
      { region: 'muscles', level: 'watch', note: 'Protein is low for the walking you did.', tip: 'Eggs, curd or lentils at the next meal.', short: 'low protein' },
      { region: 'heart', level: 'good', note: 'Resting heart rate is steady and oxygen is normal.', tip: 'Keep up the daily walk.', short: 'steady, oxygen fine' },
    ],
  };
}

