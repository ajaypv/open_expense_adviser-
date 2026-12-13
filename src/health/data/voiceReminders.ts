/**
 * Voice reminders: short reminders the AI writes from the person's own day and says aloud in the voice they chose, set ahead of time so they go off
 * on their own, even with the app closed and the phone locked.
 *
 * How it works: while the app is open, this plans the next day or so of reminders (every few hours, or at the moments of the person's usual day),
 * asks the AI for the words in one go, asks the speech service for the sound of each, and hands the lot to Android (VoiceRemindersPlugin.kt), which
 * sets an alarm for each. When an alarm goes off Android posts the notification with that sound as its own, with no network and no app running.
 * Every time the app is opened (and about every few hours while it stays open) the next day is planned again, so the words stay fresh and fit the day.
 * Without an AI key the words are plain ones from a small set; without the speech (Gateway) key the reminder has no voice, only a sound.
 */
import { VoiceReminders } from '../../native/voiceReminders'
import type { VoiceReminderItem } from '../../native/voiceReminders'
import { NATIVE, DEMO, errText } from '../core/util'
import { app } from '../core/store'
import { askParsed, chatKey, gatewayKey, GeminiError } from './gemini'
import type { AppData } from './health'
import { reminderMoments } from './dayPlan'
import { audioType, speakLine, speechVoice } from './lineAudio'
import { summaryContext } from './summary'

export type VoiceKind = 'water' | 'exercise' | 'food' | 'winddown' | 'coach'
export const KINDS: { id: VoiceKind; label: string; hint: string }[] = [
  { id: 'water', label: 'Drink water', hint: 'A nudge to have a glass' },
  { id: 'exercise', label: 'Move or exercise', hint: 'A walk, a stretch, a workout' },
  { id: 'food', label: 'Log a meal', hint: 'A reminder to log what you ate' },
  { id: 'winddown', label: 'Wind down', hint: 'Time to start getting ready for bed' },
  { id: 'coach', label: 'Coach check-in', hint: 'A short word from your coach' },
]
export type VoiceStyle = 'warm' | 'direct' | 'playful' | 'calm'
export const STYLES: { id: VoiceStyle; label: string; prompt: string }[] = [
  { id: 'warm', label: 'Warm', prompt: 'warm and encouraging, like a kind friend' },
  { id: 'direct', label: 'Direct', prompt: 'brief and to the point, no fluff' },
  { id: 'playful', label: 'Playful', prompt: 'light and a little funny, never sarcastic or pushy' },
  { id: 'calm', label: 'Calm', prompt: 'quiet and gentle, unhurried' },
]

export interface VoicePrefs {
  on: boolean
  /** `interval`: every so many hours inside the active hours. `day`: at the moments of the person's usual day (meals, water, the walk, bed). */
  mode: 'interval' | 'day'
  everyHours: 1 | 2 | 3 | 4
  /** The active hours, "HH:MM": no reminder outside them. */
  from: string
  to: string
  kinds: Record<VoiceKind, boolean>
  style: VoiceStyle
  /** Say it aloud (needs the AI Gateway key); off, a reminder is only the written notification with the phone's usual sound. */
  speak: boolean
}

const KEY = 'h2ai.voicereminders.v1'
const DEFAULT: VoicePrefs = {
  on: false,
  mode: 'interval',
  everyHours: 2,
  from: '08:00',
  to: '21:00',
  kinds: { water: true, exercise: true, food: true, winddown: true, coach: false },
  style: 'warm',
  speak: true,
}

export function voicePrefs(): VoicePrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<VoicePrefs> | null
    if (p) return { ...DEFAULT, ...p, kinds: { ...DEFAULT.kinds, ...(p.kinds ?? {}) } }
  } catch { /* defaults */ }
  return structuredClone(DEFAULT)
}
export function saveVoicePrefs(p: VoicePrefs) {
  try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* blocked */ }
}

// ---------- planning ----------

export interface Slot { id: number; at: number; kind: VoiceKind }
/** The most reminders set at once: about a day and a half of them, so a phone that is not opened for a day still has some. */
export const MAX_SLOTS = 12
const HORIZON = 36 * 3_600_000

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const idOf = (at: number) => Math.floor(at / 60_000)

/** What a moment of the day is about, for a reminder: a meal is a food one, the usual walk an exercise one, and so on. */
const KIND_OF: Record<string, VoiceKind | undefined> = { meal: 'food', water: 'water', walk: 'exercise', bed: 'winddown', checkin: 'coach' }

/** Which kind a slot at this time of day is: food near mealtimes, wind down late in the evening, the rest taking turns, water most often. */
function kindAt(at: number, enabled: VoiceKind[], turn: number): VoiceKind {
  const h = new Date(at).getHours() + new Date(at).getMinutes() / 60
  const near = (a: number, b: number) => h >= a && h <= b
  if (enabled.includes('winddown') && h >= 21) return 'winddown'
  if (enabled.includes('food') && (near(7.5, 9.5) || near(12, 14) || near(19, 21)) && turn % 2 === 0) return 'food'
  const rest: VoiceKind[] = enabled.filter((k) => k !== 'winddown')
  const order: VoiceKind[] = ['water', 'exercise', 'water', 'coach', 'food']
  const pool = order.filter((k) => rest.includes(k))
  return (pool.length ? pool : rest.length ? rest : enabled)[turn % Math.max(1, pool.length || rest.length || enabled.length)]
}

export function planSlots(p: VoicePrefs, now = Date.now(), d: AppData | null = null): Slot[] {
  const enabled = KINDS.map((k) => k.id).filter((k) => p.kinds[k])
  if (!p.on || !enabled.length) return []
  const out: Slot[] = []
  const add = (at: number, kind: VoiceKind) => {
    if (at <= now + 90_000 || at > now + HORIZON || out.some((s) => s.id === idOf(at))) return
    out.push({ id: idOf(at), at, kind })
  }
  if (p.mode === 'day') {
    for (const m of reminderMoments(d, now)) {
      const kind = KIND_OF[m.kind]
      if (kind && enabled.includes(kind)) add(m.at, kind)
    }
  } else {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    let turn = 0
    for (let day = 0; day < 3; day++) {
      const base = start.getTime() + day * 86_400_000
      for (let t = mins(p.from); t <= mins(p.to); t += p.everyHours * 60) {
        const at = base + t * 60_000
        if (at > now + 90_000 && at <= now + HORIZON) add(at, kindAt(at, enabled, turn++))
      }
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX_SLOTS)
}

// ---------- the words ----------

export interface Message { title: string; text: string }
const PLAIN: Record<VoiceKind, Message[]> = {
  water: [{ title: 'Water time', text: 'Time for a glass of water. Your body will thank you.' }, { title: 'Sip break', text: 'A quick glass of water now keeps the day going well.' }],
  exercise: [{ title: 'Move a little', text: 'Stand up and move for a few minutes. A short walk counts.' }, { title: 'Stretch time', text: 'Roll your shoulders and stretch your legs. It only takes a minute.' }],
  food: [{ title: 'Log your meal', text: 'Had something to eat? Take a quick photo or type it in so the day adds up.' }],
  winddown: [{ title: 'Wind down', text: 'Time to start winding down. Dim the lights and put the screen away soon.' }],
  coach: [{ title: 'Quick check-in', text: 'How is your day going? Take a moment to notice how you feel.' }],
}
export const plainMessage = (kind: VoiceKind, n = 0): Message => PLAIN[kind][n % PLAIN[kind].length]

const RECENT_KEY = 'h2ai.voicereminders.recent'
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[] } catch { return [] } }
const remember = (texts: string[]) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([...texts, ...recent()].slice(0, 16))) } catch { /* blocked */ } }

const RULES = `You write short reminders that a phone reads aloud in a friendly voice. For each item below write a "title" (at most 4 words) and a "text" (one or two short sentences, at most 130 characters, as people talk: no emojis, no markdown, no lists, no quotation marks).
Use the person's own day (given below) to make each one fit them, but only use numbers that appear in it, never invent any, and never give medical advice or diagnose anything. Say something different each time: do not start the texts the same way and do not repeat the lines already used.
Answer with JSON only, in this shape: {"items":[{"id":123,"title":"…","text":"…"}]}.`

export function parseMessages(text: string): Map<number, Message> {
  const out = new Map<number, Message>()
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) throw new GeminiError('Could not read the reminders. Try again.', 0)
  const items = (JSON.parse(text.slice(a, b + 1)) as { items?: { id?: unknown; title?: unknown; text?: unknown }[] }).items ?? []
  for (const i of items) {
    const title = String(i.title ?? '').replace(/\s+/g, ' ').trim()
    const body = String(i.text ?? '').replace(/\s+/g, ' ').trim()
    if (typeof i.id === 'number' && title && body.length >= 8 && body.length <= 220) out.set(i.id, { title: title.slice(0, 40), text: body })
  }
  return out
}

/** The AI's words for each slot (in one request), with a plain line for any it did not write, and for all of them when there is no key or it cannot be reached. */
export async function writeMessages(slots: Slot[], p: VoicePrefs, d: AppData | null): Promise<Map<number, Message>> {
  const plain = () => new Map(slots.map((s, i) => [s.id, plainMessage(s.kind, i)] as const))
  const key = chatKey()
  if (!slots.length) return new Map()
  if (!key || !d) return plain()
  const style = STYLES.find((s) => s.id === p.style)?.prompt ?? STYLES[0].prompt
  const list = slots.map((s) => `- id ${s.id}: ${KINDS.find((k) => k.id === s.kind)!.label}, at ${new Date(s.at).toTimeString().slice(0, 5)}`).join('\n')
  const used = recent()
  try {
    const { value } = await askParsed(
      key,
      [{ text: `${RULES}\n\nStyle: ${style}.\n${used.length ? `\nLines already used (write different ones):\n${used.map((u) => `- ${u}`).join('\n')}\n` : ''}\nThe reminders to write:\n${list}\n\nThe person's day, now ${new Date().toDateString()} ${new Date().toTimeString().slice(0, 5)}:\n${summaryContext(app.data ?? d)}` }],
      true,
      parseMessages,
    )
    const fallback = plain()
    return new Map(slots.map((s) => [s.id, value.get(s.id) ?? fallback.get(s.id)!] as const))
  } catch {
    return plain()
  }
}

// ---------- the voice ----------

const extOf = (type: string) => (type === 'audio/wav' ? 'wav' : type === 'audio/ogg' ? 'ogg' : type === 'audio/mp4' ? 'm4a' : 'mp3')
function base64Of(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
/** The sound of a line, or nothing when the speech service cannot be reached (the reminder then has no voice, only its sound). */
async function sound(text: string): Promise<{ audio: string; ext: string } | null> {
  try {
    const a = await speakLine(text, speechVoice())
    return { audio: base64Of(a.data), ext: extOf(a.type || audioType(a.data)) }
  } catch {
    return null
  }
}
/** Runs `fn` on each, a few at a time. */
async function inPool<T, R>(list: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, async () => {
    while (next < list.length) {
      const i = next++
      out[i] = await fn(list[i])
    }
  }))
  return out
}

// ---------- putting it together ----------

const SYNCED_KEY = 'h2ai.voicereminders.synced'
/** How long a set of reminders is left before the next day is planned again while the app stays open. */
const REFRESH_MS = 3 * 3_600_000
let working: Promise<void> | null = null

export const voiceRemindersAvailable = () => NATIVE

/**
 * Plans, writes and sets the reminders. Does nothing in a browser or when the reminders are off (it then cancels any that were set). Unless
 * `force`, it also does nothing when a set made in the last few hours still has at least three reminders to come.
 */
export function syncVoiceReminders(d: AppData | null, force = false): Promise<void> {
  if (!NATIVE) return Promise.resolve()
  if (working) return working
  working = (async () => {
    const p = voicePrefs()
    if (!p.on) {
      await VoiceReminders.cancelAll().catch(() => {})
      return
    }
    const last = Number(localStorage.getItem(SYNCED_KEY) ?? 0)
    if (!force && Date.now() - last < REFRESH_MS) {
      const s = await VoiceReminders.status().catch(() => null)
      if (s && s.scheduled >= 3) return
    }
    const slots = planSlots(p, Date.now(), d)
    const words = await writeMessages(slots, p, d)
    const wantVoice = p.speak && !!gatewayKey.get()
    const sounds = wantVoice ? await inPool(slots, 3, (s) => sound(words.get(s.id)!.text)) : slots.map(() => null)
    const items: VoiceReminderItem[] = slots.map((s, i) => {
      const m = words.get(s.id)!
      return { id: s.id, at: s.at, kind: s.kind, title: m.title, body: m.text, ...(sounds[i] ?? {}) }
    })
    await VoiceReminders.schedule({ items })
    remember(items.map((i) => i.body))
    try { localStorage.setItem(SYNCED_KEY, String(Date.now())) } catch { /* blocked */ }
  })()
    .catch((e) => { if (DEMO) console.warn('Voice reminders:', errText(e)) })
    .finally(() => { working = null })
  return working
}

/** Posts one reminder at once, written and spoken the way a real one is, so the person can hear what they will get. */
export async function sendTestReminder(d: AppData | null): Promise<{ voiced: boolean }> {
  const p = voicePrefs()
  const kind = KINDS.find((k) => p.kinds[k.id])?.id ?? 'water'
  const slot: Slot = { id: idOf(Date.now()), at: Date.now(), kind }
  const m = (await writeMessages([slot], p, d)).get(slot.id)!
  const s = p.speak && gatewayKey.get() ? await sound(m.text) : null
  await VoiceReminders.test({ title: m.title, body: m.text, ...(s ?? {}) })
  return { voiced: !!s }
}
