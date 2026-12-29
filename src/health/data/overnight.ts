import { Capacitor } from '@capacitor/core'
import { Overnight } from '../../native/overnight'
import { app } from '../core/store'
import { dayKey } from '../core/util'
import type { AppData } from './health'
import { summaryContext } from './summary'

/**
 * Overnight insights (beta). While the phone charges at night, an AI model that lives on the phone (MedGemma, run by the Android app) reads what
 * the app has, and in the morning the Coach page shows what it wrote. Nothing here is sent anywhere. The web side only builds the question, hands it
 * to Android, and shows the answer; the existing AI Gateway summary is untouched and keeps working as before.
 */
export const overnightAvailable = () => Capacitor.getPlatform() === 'android'

export interface MorningFeed {
  headline: string
  items: { title: string; text: string }[]
  tip: string
}
export interface StoredFeed { at: number; day: string; feed: MorningFeed }

const KEY = 'h2ai.morning.v1'
const SENT = 'h2ai.morning.sent.v1'

const RULES = `Write this person's morning note from their own health data below. It is made overnight, on their phone, for when they wake.
Rules:
- Use only the data given. If something is missing, leave it out. Never invent numbers.
- Compare with their own recent days where the data allows (sleep, steps, resting heart rate, food, water, medicines taken, notes they added).
- You are not a doctor: no diagnosis, no advice about medicines (never say to start, stop or change one). If something looks worrying, say calmly that it is worth asking a doctor.
- Plain, kind, specific words. No emojis, no scare words.
- "headline" is one sentence under 90 characters. "items" are exactly 3 short findings: title 2 to 4 words, text one sentence under 120 characters that names the number. "tip" is one small thing to try today, under 110 characters.
Reply with ONLY JSON: {"headline":string,"items":[{"title":string,"text":string}],"tip":string}`

const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)

/** The model's answer as a feed. The small model may wrap the JSON in words, so the braces are found first. */
export function parseFeed(text: string): MorningFeed | null {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    const o = JSON.parse(text.slice(a, b + 1))
    const items = (Array.isArray(o.items) ? o.items : [])
      .map((x: { title?: unknown; text?: unknown }) => ({ title: clip(x?.title, 40), text: clip(x?.text, 160) }))
      .filter((x: { title: string; text: string }) => x.title && x.text)
      .slice(0, 3)
    const feed = { headline: clip(o.headline, 110), items, tip: clip(o.tip, 140) }
    return feed.headline && feed.items.length ? feed : null
  } catch {
    return null
  }
}

export function morningFeed(): StoredFeed | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as StoredFeed | null
    // a note is for the morning it was made for and the next day; after that it is stale
    if (o?.feed?.headline && Date.now() - o.at < 36 * 3_600_000) return o
  } catch { /* nothing kept */ }
  return null
}

export function clearMorningFeed() {
  try { localStorage.removeItem(KEY) } catch { /* blocked */ }
  if (overnightAvailable()) void Overnight.clearResult().catch(() => {})
}

/** The question the phone is asked tonight, from the same data the daily summary reads (and the same data switches). */
export function overnightPrompt(d: AppData): string {
  const now = new Date()
  return `${RULES}\n\nToday is ${now.toDateString()}. This note is for tomorrow morning.\n\n${summaryContext(d, app.exportData)}`.slice(0, 14_000)
}

/** Gives Android the newest question (at most once an hour). Does nothing when the feature is off. */
export async function syncOvernight(d: AppData | null, force = false): Promise<void> {
  if (!overnightAvailable() || !d) return
  try {
    const last = Number(localStorage.getItem(SENT) ?? 0)
    if (!force && Date.now() - last < 3_600_000) return
    const s = await Overnight.status()
    if (!s.enabled && !force) return
    await Overnight.setPrompt({ prompt: overnightPrompt(d) })
    localStorage.setItem(SENT, String(Date.now()))
  } catch { /* the plugin is missing or refused; the feature stays quiet */ }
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
