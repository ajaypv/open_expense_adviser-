import { Capacitor } from '@capacitor/core'
import { Overnight } from '../../native/overnight'
import { app } from '../core/store'
import { dayKey } from '../core/util'
import { fetchAll, type AppData } from './health'
import { makeExport } from './makeExport'
import { summaryContext } from './summary'

/**
 * Overnight insights (beta). While the phone charges at night, an AI model that lives on the phone (MedGemma, run by the Android app) reads what
 * the app has, and in the morning the Coach page shows what it wrote. Nothing here is sent anywhere. The web side only builds the question, hands it
 * to Android, and shows the answer; the existing AI Gateway summary is untouched and keeps working as before.
 */
export const overnightAvailable = () => Capacitor.getPlatform() === 'android'

export interface MorningFeed {
  headline: string
  /** Two or three sentences on how yesterday went and how the last two weeks look. */
  summary: string
  items: { title: string; text: string; tone: 'good' | 'ok' | 'watch' }[]
  /** Three things to do today. */
  plan: string[]
  tip: string
}
export interface StoredFeed { at: number; day: string; feed: MorningFeed }

const KEY = 'h2ai.morning.v1'
const SENT = 'h2ai.morning.sent.v1'
const LOCAL = 'h2ai.coach.local.v1'
/** How many days of history the night run reads (the screens show one day unless the person widened it). */
const HISTORY_DAYS = 14

const RULES = `Write this person's morning note from their own health data below. It is made overnight, on their phone, to read when they wake. The data runs over the last two weeks, up to when the app was last opened, so today has only just begun: write about yesterday and the days before it, and about what is worth doing today.
Rules:
- Use only the data given. If something is missing, leave it out. Never invent numbers or dates.
- Compare yesterday with this person's own average over the other days (sleep length and score, steps against their goal, resting heart rate, stress, workouts, food and calories, water, medicines taken, weight and body scan, notes and records they saved). Say the change in numbers ("7h 10m against your 6h 30m average").
- Notice patterns across days (a streak, a drop, a better week) and connect things the data supports (late meal then short sleep, a hard workout then a high heart rate). Say "may" when it is a guess.
- You are not a doctor: no diagnosis, no advice about medicines (never say to start, stop or change one). If something looks worrying, say calmly it is worth asking a doctor.
- Plain, kind, specific words. No emojis, no scare words, no filler.
- "headline": one sentence under 90 characters.
- "summary": two or three sentences on how yesterday went and what the last two weeks show.
- "items": 4 to 6 findings, each from a different area that has data (sleep, activity, heart and stress, food and water, body, medicines and notes). "title" is 2 to 4 words. "text" is one or two sentences under 200 characters with the numbers and the comparison. "tone" is "good", "ok" or "watch".
- "plan": exactly 3 concrete things for today, each under 100 characters, based on the data above.
- "tip": one small thing to try, under 110 characters.
Reply with ONLY JSON: {"headline":string,"summary":string,"items":[{"title":string,"text":string,"tone":"good"|"ok"|"watch"}],"plan":[string,string,string],"tip":string}`

const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)

/** The model's answer as a feed. The small model may wrap the JSON in words, so the braces are found first. */
export function parseFeed(text: string): MorningFeed | null {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    const o = JSON.parse(text.slice(a, b + 1))
    const items = (Array.isArray(o.items) ? o.items : [])
      .map((x: { title?: unknown; text?: unknown; tone?: unknown }) => ({ title: clip(x?.title, 40), text: clip(x?.text, 260), tone: x?.tone === 'good' || x?.tone === 'watch' ? x.tone : 'ok' }))
      .filter((x: { title: string; text: string }) => x.title && x.text)
      .slice(0, 6) as MorningFeed['items']
    const plan = (Array.isArray(o.plan) ? o.plan : []).map((x: unknown) => clip(x, 130)).filter(Boolean).slice(0, 3)
    const feed: MorningFeed = { headline: clip(o.headline, 110), summary: clip(o.summary, 520), items, plan, tip: clip(o.tip, 140) }
    return feed.headline && (feed.items.length || feed.summary) ? feed : null
  } catch {
    return null
  }
}

/**
 * A note kept by an older version has fewer fields (no summary, no plan, no tone), so what is read back is made whole before anything draws it:
 * a stored note must never be able to stop a screen.
 */
export function mendFeed(f: Partial<MorningFeed> | null | undefined): MorningFeed | null {
  if (!f || typeof f.headline !== 'string' || !f.headline) return null
  const items = (Array.isArray(f.items) ? f.items : [])
    .filter((x) => x && typeof x.title === 'string' && typeof x.text === 'string')
    .map((x) => ({ title: x.title, text: x.text, tone: x.tone === 'good' || x.tone === 'watch' ? x.tone : ('ok' as const) }))
  return { headline: f.headline, summary: typeof f.summary === 'string' ? f.summary : '', items, plan: (Array.isArray(f.plan) ? f.plan : []).filter((p) => typeof p === 'string'), tip: typeof f.tip === 'string' ? f.tip : '' }
}

export function morningFeed(): StoredFeed | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as StoredFeed | null
    const feed = mendFeed(o?.feed)
    // a note is for the morning it was made for and the next day; after that it is stale
    if (o && feed && typeof o.at === 'number' && Date.now() - o.at < 36 * 3_600_000) return { ...o, feed }
  } catch { /* nothing kept */ }
  return null
}

export function clearMorningFeed() {
  try { localStorage.removeItem(KEY) } catch { /* blocked */ }
  if (overnightAvailable()) void Overnight.clearResult().catch(() => {})
}

/**
 * The question the phone is asked tonight. It reads two weeks, not the one day the screens show, so the note can compare yesterday with the person's
 * own usual. If the wider read fails the day already on screen is used.
 */
export async function overnightPrompt(d: AppData): Promise<string> {
  let data = d
  let exportData = app.exportData
  try {
    data = await fetchAll(app.allowed, HISTORY_DAYS)
    exportData = makeExport(data)
  } catch { /* the day on screen is still something */ }
  const now = new Date()
  return `${RULES}\n\nToday is ${now.toDateString()}; the data was read at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. This note is for tomorrow morning.\n\n${summaryContext(data, exportData)}`.slice(0, 18_000)
}

/** Gives Android the newest question (at most once an hour). Does nothing when the feature is off. */
export async function syncOvernight(d: AppData | null, force = false): Promise<void> {
  if (!overnightAvailable() || !d) return
  try {
    const last = Number(localStorage.getItem(SENT) ?? 0)
    if (!force && Date.now() - last < 3_600_000) return
    const s = await Overnight.status()
    if (!s.enabled && !force) return
    await Overnight.setPrompt({ prompt: await overnightPrompt(d) })
    localStorage.setItem(SENT, String(Date.now()))
  } catch { /* the plugin is missing or refused; the feature stays quiet */ }
}

// ---------- the Coach on this phone ----------

/** Whether the Coach chat answers with the model on this phone instead of the cloud. Off unless the person turns it on (and the model is there). */
export const localCoachOn = () => {
  try { return overnightAvailable() && localStorage.getItem(LOCAL) === '1' } catch { return false }
}
export function setLocalCoach(on: boolean) {
  try { if (on) localStorage.setItem(LOCAL, '1'); else localStorage.removeItem(LOCAL) } catch { /* blocked */ }
}

/** Reads a document with the on-phone model, a page at a time. Returns what it wrote for each page, and how many pages the file has. */
export async function askLocalDocument(prompt: string, mime: string, data: string, onPage?: (page: number, pages: number) => void): Promise<{ pages: string[]; pageCount: number }> {
  const id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const handle = await Overnight.addListener('doc', (e) => { if (e.id === id) onPage?.(e.page, e.pages) })
  try {
    return await Overnight.readDocument({ id, prompt, mime, data })
  } finally {
    void handle.remove()
  }
}

/** Asks the on-phone model. `onText` gets the words so far. Nothing is sent anywhere, and there is no fall back to the cloud. */
export async function askLocal(prompt: string, onText?: (soFar: string) => void): Promise<string> {
  const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const handle = await Overnight.addListener('token', (e) => { if (e.id === id) onText?.(e.text) })
  try {
    return (await Overnight.chat({ id, prompt })).text
  } finally {
    void handle.remove()
  }
}

/** Takes the newest answer Android has kept, if it is new. Returns the feed to show, or null. */
export async function collectOvernight(): Promise<StoredFeed | null> {
  if (!overnightAvailable()) return morningFeed()
  try {
    const r = await Overnight.result()
    const kept = morningFeed()
    if (r.text && r.at && (!kept || r.at > kept.at)) {
      const feed = parseFeed(r.text)
      if (feed) {
        const stored: StoredFeed = { at: r.at, day: dayKey(new Date(r.at)), feed }
        try { localStorage.setItem(KEY, JSON.stringify(stored)) } catch { /* not kept */ }
        return stored
      }
    }
  } catch { /* nothing yet */ }
  return morningFeed()
}
