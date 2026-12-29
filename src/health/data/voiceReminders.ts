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
import { encodeSpeech, speakLine, speechVoice } from './lineAudio'
import { summaryContext } from './summary'
import { withRetry, type RetryOptions } from './retry'

export type VoiceKind = 'water' | 'exercise' | 'food' | 'winddown' | 'coach' | 'eyes' | 'posture'
export const KINDS: { id: VoiceKind; label: string; hint: string }[] = [
  { id: 'water', label: 'Drink water', hint: 'A nudge to have a glass' },
  { id: 'exercise', label: 'Move or exercise', hint: 'A walk, a stretch, a workout' },
  { id: 'food', label: 'Log a meal', hint: 'A reminder to log what you ate' },
  { id: 'winddown', label: 'Wind down', hint: 'Time to start getting ready for bed' },
  { id: 'coach', label: 'Coach check-in', hint: 'A short word from your coach' },
  { id: 'eyes', label: 'Eye break', hint: 'Look away for 20 seconds, about 20 feet away' },
  { id: 'posture', label: 'Posture break', hint: 'Change position and get comfortable' },
]
export type VoiceStyle = 'warm' | 'direct' | 'playful' | 'calm' | 'angry' | 'sad' | 'excited' | 'custom'
/** `tag` is the emotion the voice is asked to put on (when "Say the tone in the voice" is on); `prompt` is what the AI is told to write like. */
export const STYLES: { id: VoiceStyle; label: string; prompt: string; tag?: string }[] = [
  { id: 'warm', label: 'Warm', prompt: 'warm and encouraging, like a kind friend' },
  { id: 'direct', label: 'Direct', prompt: 'brief and to the point, no fluff' },
  { id: 'playful', label: 'Playful', prompt: 'light and a little funny, never sarcastic or pushy' },
  { id: 'calm', label: 'Calm', prompt: 'quiet and gentle, unhurried', tag: 'calm' },
  { id: 'angry', label: 'Angry', prompt: 'fed up and stern, like an annoyed coach who cares: blunt and loud-sounding, but never insulting, never cruel, never about the person\'s body or weight', tag: 'angry' },
  { id: 'sad', label: 'Sad', prompt: 'wistful and a little heartbroken, like a friend who misses seeing you look after yourself: gentle, never guilt-tripping', tag: 'sad' },
  { id: 'excited', label: 'Excited', prompt: 'very excited and full of energy, cheering the person on', tag: 'excited' },
  { id: 'custom', label: 'Your own', prompt: '' },
]
/** The most a written-in tone may run to. */
export const CUSTOM_TONE_MAX = 80
const cleanTone = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, CUSTOM_TONE_MAX)

/** What the AI is told the voice of the reminders is like: the chosen preset, or the person's own words. */
export function tonePrompt(p: Pick<VoicePrefs, 'style' | 'customTone'>): string {
  if (p.style === 'custom') {
    const t = cleanTone(p.customTone)
    if (t) return `${t} (but never cruel or insulting, never about the person's body or weight)`
  }
  const st = STYLES.find((x) => x.id === p.style && x.prompt)
  return (st ?? STYLES[0]).prompt
}

/** The words to speak: with the tone's emotion in front when "Say the tone in the voice" is on and the tone has one (Fish Audio reads an emotion cue in square brackets, such as "[angry]", as direction and not aloud). */
export function spoken(text: string, p: Pick<VoicePrefs, 'style' | 'voiceTone'>): string {
  const tag = p.voiceTone ? STYLES.find((s) => s.id === p.style)?.tag : undefined
  return tag ? `[${tag}] ${text}` : text
}

export type VoiceLength = 'short' | 'medium' | 'long'
/** How long a reminder's words are: what the AI is asked for, and the most a line may run to before it is thrown out. */
export const LENGTHS: { id: VoiceLength; label: string; hint: string; prompt: string; max: number }[] = [
  { id: 'short', label: 'Short', hint: 'One short sentence', prompt: 'one short sentence, at most 70 characters', max: 110 },
  { id: 'medium', label: 'Medium', hint: 'One or two sentences', prompt: 'one or two short sentences, at most 130 characters', max: 220 },
  { id: 'long', label: 'Long', hint: 'Two or three sentences', prompt: 'two or three sentences, at most 240 characters, with a little more detail from the person\'s day', max: 340 },
]
const lengthOf = (id: VoiceLength) => LENGTHS.find((l) => l.id === id) ?? LENGTHS[1]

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
  /** The person's own words for the tone, when the tone is "Your own" (for example "like a pirate"). */
  customTone: string
  /** Let the tone grow stronger on the thing the day shows the person has fallen behind on (little water, few steps, no meal logged, short sleep). */
  react: boolean
  /** Ask the voice to put the tone's emotion on (Fish Audio emotion cue). Off by default: if the speech model does not take the cue it could be read out loud. */
  voiceTone: boolean
  /** How much the AI writes for each reminder. */
  length: VoiceLength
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
  kinds: { water: true, exercise: true, food: true, winddown: true, coach: false, eyes: false, posture: false },
  style: 'warm',
  customTone: '',
  react: true,
  voiceTone: false,
  length: 'medium',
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
/** The most reminders set at once: about two days of them, so a phone that is not opened for a day still has some. */
export const MAX_SLOTS = 16
const HORIZON = 48 * 3_600_000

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
  const order: VoiceKind[] = ['water', 'exercise', 'water', 'coach', 'food', 'eyes', 'posture']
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
    const breaks = (['eyes', 'posture'] as const).filter((kind) => enabled.includes(kind))
    if (breaks.length) {
      let turn = 0
      for (let day = 0; day < 3; day++) {
        const base = new Date(now)
        base.setHours(0, 0, 0, 0)
        base.setDate(base.getDate() + day)
        for (let t = mins(p.from); t <= mins(p.to); t += p.everyHours * 60) {
          const at = new Date(base)
          at.setMinutes(t)
          if (at.getTime() > now + 90_000 && at.getTime() <= now + HORIZON) add(at.getTime(), breaks[turn++ % breaks.length])
        }
      }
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
  eyes: [{ title: 'Eye break', text: 'Look at something about 20 feet away for 20 seconds.' }],
  posture: [{ title: 'Change position', text: 'Take a moment to change position and settle comfortably.' }],
}
export const plainMessage = (kind: VoiceKind, n = 0): Message => PLAIN[kind][n % PLAIN[kind].length]

const RECENT_KEY = 'h2ai.voicereminders.recent'
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[] } catch { return [] } }
const remember = (texts: string[]) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([...texts, ...recent()].slice(0, 16))) } catch { /* blocked */ } }

const rules = (len: VoiceLength, react = false) => `You write short reminders that a phone reads aloud in a friendly voice. For each item below write a "title" (at most 4 words) and a "text" (${lengthOf(len).prompt}, as people talk: no emojis, no markdown, no lists, no quotation marks).
Use the person's own day (given below) to make each one fit them, but only use numbers that appear in it, never invent any, and never give medical advice or diagnose anything. ${react ? "Let the tone follow the day: where the day shows they have fallen behind (little water, few steps, no meal logged, short sleep), let the tone come through more strongly about that; where they are on track, ease off and be pleased with them. Still only say what the data shows.\n" : ''}Say something different each time: do not start the texts the same way and do not repeat the lines already used.
Answer with JSON only, in this shape: {"items":[{"id":123,"title":"…","text":"…"}]}.`

export function parseMessages(text: string, maxLength = 220): Map<number, Message> {
  const out = new Map<number, Message>()
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) throw new GeminiError('Could not read the reminders. Try again.', 0)
  const items = (JSON.parse(text.slice(a, b + 1)) as { items?: { id?: unknown; title?: unknown; text?: unknown }[] }).items ?? []
  for (const i of items) {
    const title = String(i.title ?? '').replace(/\s+/g, ' ').trim()
    const body = String(i.text ?? '').replace(/\s+/g, ' ').trim()
    if (typeof i.id === 'number' && title && body.length >= 8 && body.length <= maxLength) out.set(i.id, { title: title.slice(0, 40), text: body })
  }
  return out
}

/** What the words came to: the lines, and which slots only got a plain line because the AI could not be reached (so they can be written again later). */
export interface Composed { words: Map<number, Message>; plainIds: number[] }

/**
 * The AI's words for each slot (in one request, tried again a few times after a wait when the service is busy or the connection drops), with a plain
 * line for any it did not write, and for all of them when there is no key or it cannot be reached. `plainIds` names the slots that got a plain line
 * only because the AI failed, so a later try can write those again.
 */
export async function composeMessages(slots: Slot[], p: VoicePrefs, d: AppData | null, retry: RetryOptions = {}): Promise<Composed> {
  const plain = () => new Map(slots.map((s, i) => [s.id, plainMessage(s.kind, i)] as const))
  const key = chatKey()
  if (!slots.length) return { words: new Map(), plainIds: [] }
  if (!key || !d) return { words: plain(), plainIds: [] }
  const style = tonePrompt(p)
  const list = slots.map((s) => `- id ${s.id}: ${KINDS.find((k) => k.id === s.kind)!.label}, at ${new Date(s.at).toTimeString().slice(0, 5)}`).join('\n')
  const used = recent()
  try {
    const { value } = await withRetry(
      () =>
        askParsed(
          key,
          [{ text: `${rules(p.length, p.react)}\n\nStyle: ${style}.\n${used.length ? `\nLines already used (write different ones):\n${used.map((u) => `- ${u}`).join('\n')}\n` : ''}\nThe reminders to write:\n${list}\n\nThe person's day, now ${new Date().toDateString()} ${new Date().toTimeString().slice(0, 5)}:\n${summaryContext(app.data ?? d)}` }],
          true,
          (t) => {
            const m = parseMessages(t, lengthOf(p.length).max)
            if (!m.size) throw new GeminiError('The AI wrote no reminders. Try again.', 0)
            return m
          },
        ),
      { waits: [3000, 8000, 20000], ...retry },
    )
    const fallback = plain()
    const plainIds: number[] = []
    const words = new Map(
      slots.map((s) => {
        const w = value.get(s.id)
        if (!w) plainIds.push(s.id)
        return [s.id, w ?? fallback.get(s.id)!] as const
      }),
    )
    return { words, plainIds }
  } catch {
    return { words: plain(), plainIds: slots.map((s) => s.id) }
  }
}

export async function writeMessages(slots: Slot[], p: VoicePrefs, d: AppData | null, retry: RetryOptions = {}): Promise<Map<number, Message>> {
  return (await composeMessages(slots, p, d, retry)).words
}

// ---------- the voice ----------

/**
 * The sound of a line. The speech service is tried again after a wait when it is busy, slow or the connection drops (a few tries, longer waits each
 * time); nothing comes back only when it keeps failing or refuses the key, and the reminder then has no voice, only its sound.
 */
async function sound(text: string, retry: RetryOptions = {}): Promise<{ audio: string; ext: string } | null> {
  try {
    const a = await withRetry(() => speakLine(text, speechVoice()), { waits: [2000, 6000, 15000], ...retry })
    return encodeSpeech(a)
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
/** After a set that came out without all its words or voices, the waits before each repair while the app stays open (then it is left until the next open). */
export const REPAIR_WAITS = [60_000, 3 * 60_000, 10 * 60_000, 30 * 60_000]
const PARTIAL_KEY = 'h2ai.voicereminders.partial'
/** Kept across restarts: the last set lacked words or voices, so the next open plans again at once instead of waiting out the refresh time. */
const markPartial = () => { try { localStorage.setItem(PARTIAL_KEY, voiceRepairPending() ? '1' : '0') } catch { /* blocked */ } }
const wasPartial = () => { try { return localStorage.getItem(PARTIAL_KEY) === '1' } catch { return false } }
let working: Promise<void> | null = null

/** The set last handed to Android, and what it still lacks: slots with a plain line only because the AI failed, and slots with no voice. */
interface Built { items: VoiceReminderItem[]; plainIds: Set<number>; mute: Set<number>; wantVoice: boolean; p: VoicePrefs }
let built: Built | null = null
let repairs = 0
let repairTimer = 0

export const voiceRemindersAvailable = () => NATIVE
/** Whether the last set still lacks some words or voices (a repair is on its way). */
export const voiceRepairPending = () => !!built && (built.plainIds.size > 0 || built.mute.size > 0)

const live = (items: VoiceReminderItem[]) => items.filter((i) => i.at > Date.now() + 60_000)

async function hand(b: Built): Promise<void> {
  await VoiceReminders.schedule({ items: live(b.items) })
}

/** Writes again the slots that only had a plain line, and says again those that have no voice; hands over what improved. Gives up quietly on a failure. */
async function repair(d: AppData | null, retry: RetryOptions = {}): Promise<void> {
  const b = built
  if (!b || !voiceRepairPending()) return
  const open = live(b.items)
  if (!open.length) {
    built = null
    return
  }
  // Words first, since the voice is made from them.
  const redo = open.filter((i) => b.plainIds.has(i.id))
  if (redo.length) {
    const slots: Slot[] = redo.map((i) => ({ id: i.id, at: i.at, kind: i.kind as VoiceKind }))
    const c = await composeMessages(slots, b.p, d, retry)
    for (const s of slots) {
      if (c.plainIds.includes(s.id)) continue
      const m = c.words.get(s.id)!
      const it = b.items.find((x) => x.id === s.id)!
      it.title = m.title
      it.body = m.text
      delete it.audio
      delete it.ext
      b.plainIds.delete(s.id)
      if (b.wantVoice) b.mute.add(s.id)
    }
  }
  if (b.wantVoice && gatewayKey.get()) {
    const todo = open.filter((i) => b.mute.has(i.id))
    const got = await inPool(todo, 2, (i) => sound(spoken(i.body, b.p), retry))
    todo.forEach((i, n) => {
      const g = got[n]
      if (!g) return
      i.audio = g.audio
      i.ext = g.ext
      b.mute.delete(i.id)
    })
  }
  await hand(b)
  markPartial()
}

function scheduleRepair(d: AppData | null) {
  window.clearTimeout(repairTimer)
  if (!voiceRepairPending() || repairs >= REPAIR_WAITS.length) return
  repairTimer = window.setTimeout(() => {
    repairs++
    void (working ??= repair(d).catch(() => {}).finally(() => { working = null; scheduleRepair(d) }))
  }, REPAIR_WAITS[repairs])
}

/**
 * Plans, writes and sets the reminders. Does nothing in a browser or when the reminders are off (it then cancels any that were set). Unless
 * `force`, it also does nothing when a set made in the last few hours still has at least three reminders to come and lacks nothing.
 *
 * Failures do not lose reminders: the AI and the speech service are each tried again several times after a wait, then the reminders are set with
 * whatever came (a plain line, no voice), so they still go off; the missing words and voices are tried again later while the app is open, and when
 * the app is next opened, and each one that arrives replaces its reminder.
 */
export function syncVoiceReminders(d: AppData | null, force = false): Promise<void> {
  if (!NATIVE) return Promise.resolve()
  if (working) return working
  working = (async () => {
    const p = voicePrefs()
    if (!p.on) {
      window.clearTimeout(repairTimer)
      built = null
      await VoiceReminders.cancelAll().catch(() => {})
      return
    }
    // Something still missing from the last set: mend it, instead of leaving it until the next planned day.
    if (!force && voiceRepairPending() && built) {
      repairs = 0
      await repair(d)
      scheduleRepair(d)
      return
    }
    const last = Number(localStorage.getItem(SYNCED_KEY) ?? 0)
    if (!force && !wasPartial() && Date.now() - last < REFRESH_MS) {
      const s = await VoiceReminders.status().catch(() => null)
      if (s && s.scheduled >= 3) return
    }
    const slots = planSlots(p, Date.now(), d)
    const { words, plainIds } = await composeMessages(slots, p, d)
    const wantVoice = p.speak && !!gatewayKey.get()
    const sounds = wantVoice ? await inPool(slots, 2, (s) => sound(spoken(words.get(s.id)!.text, p))) : slots.map(() => null)
    const items: VoiceReminderItem[] = slots.map((s, i) => {
      const m = words.get(s.id)!
      return { id: s.id, at: s.at, kind: s.kind, title: m.title, body: m.text, ...(sounds[i] ?? {}) }
    })
    const mute = new Set(wantVoice ? slots.filter((_, i) => !sounds[i]).map((s) => s.id) : [])
    built = { items, plainIds: new Set(plainIds), mute, wantVoice, p }
    // Handed over even when some words or voices are missing, so the reminders still go off; and again if the hand-over itself fails.
    await withRetry(() => VoiceReminders.schedule({ items }), { waits: [1000, 3000, 8000], retryIf: () => true })
    remember(items.map((i) => i.body))
    try { localStorage.setItem(SYNCED_KEY, String(Date.now())) } catch { /* blocked */ }
    markPartial()
    repairs = 0
    scheduleRepair(d)
  })()
    .catch((e) => { if (DEMO) console.warn('Voice reminders:', errText(e)) })
    .finally(() => { working = null })
  return working
}

/** What a test reminder came to, so the person can see how the AI wrote it. */
export interface TestResult {
  voiced: boolean
  title: string
  text: string
  /** `ai`: the AI wrote it. `plain`: a stock line, with why. */
  source: 'ai' | 'plain'
  why: string
  /** Why there is no voice, when one was wanted. */
  voiceWhy: string
  ms: number
}

/** Posts one reminder at once, written and spoken the way a real one is, and returns what was written and how, so the person can hear and see what they will get. */
export async function sendTestReminder(d: AppData | null): Promise<TestResult> {
  const t0 = Date.now()
  const p = voicePrefs()
  const kind = KINDS.find((k) => p.kinds[k.id])?.id ?? 'water'
  const slot: Slot = { id: idOf(Date.now()), at: Date.now(), kind }
  const c = await composeMessages([slot], p, d, { waits: [1500, 4000] })
  const m = c.words.get(slot.id)!
  const failed = c.plainIds.includes(slot.id)
  const why = !chatKey() ? 'No AI key is set (Gemini or AI Gateway), so a stock line was used.' : !d ? 'Your health data was not loaded yet, so a stock line was used.' : failed ? 'The AI could not be reached after several tries, so a stock line was used.' : ''
  const wantVoice = p.speak
  const hasKey = !!gatewayKey.get()
  const s = wantVoice && hasKey ? await sound(spoken(m.text, p), { waits: [1500, 4000, 8000] }) : null
  await VoiceReminders.test({ title: m.title, body: m.text, ...(s ?? {}) })
  const voiceWhy = !wantVoice ? '' : !hasKey ? 'Add your AI Gateway key to give it a voice.' : !s ? 'The speech service could not be reached after several tries.' : ''
  return { voiced: !!s, title: m.title, text: m.text, source: why ? 'plain' : 'ai', why, voiceWhy, ms: Date.now() - t0 }
}
