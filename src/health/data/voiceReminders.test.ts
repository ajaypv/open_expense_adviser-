import { describe, expect, it } from 'vitest'
import { MAX_SLOTS, parseMessages, planSlots, plainMessage, writeMessages, type VoicePrefs } from './voiceReminders'

const base: VoicePrefs = {
  on: true,
  mode: 'interval',
  everyHours: 2,
  from: '08:00',
  to: '21:00',
  kinds: { water: true, exercise: true, food: true, winddown: true, coach: false, eyes: false, posture: false },
  style: 'warm',
  speak: true,
}
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime()
const hours = (slots: { at: number }[]) => slots.map((s) => new Date(s.at).getHours())

describe('planning the reminders', () => {
  it('makes none when they are off or no kind is wanted', () => {
    expect(planSlots({ ...base, on: false }, at(14, 10))).toEqual([])
    expect(planSlots({ ...base, kinds: { ...base.kinds, water: false, exercise: false, food: false, winddown: false, coach: false } }, at(14, 10))).toEqual([])
  })
  it('puts one every so many hours inside the active hours, none outside them', () => {
    const slots = planSlots(base, at(14, 10, 15))
    expect(hours(slots).slice(0, 5)).toEqual([12, 14, 16, 18, 20])
    // the evening's last one is at or before 21:00, and the next day starts at 08:00
    expect(slots.every((s) => { const h = new Date(s.at).getHours(); return h >= 8 && h <= 21 })).toBe(true)
    expect(hours(slots)).toContain(8)
  })
  it('never plans the past, never beyond a day and a half, and never more than the most', () => {
    const now = at(14, 10, 15)
    const slots = planSlots({ ...base, everyHours: 1 }, now)
    expect(slots.length).toBeLessThanOrEqual(MAX_SLOTS)
    expect(slots.every((s) => s.at > now && s.at <= now + 36 * 3_600_000)).toBe(true)
    expect(new Set(slots.map((s) => s.id)).size).toBe(slots.length)
    expect(slots.map((s) => s.at)).toEqual([...slots.map((s) => s.at)].sort((a, b) => a - b))
  })
  it('only plans the kinds that are on', () => {
    const slots = planSlots({ ...base, kinds: { ...base.kinds, water: true, exercise: false, food: false, winddown: false, coach: false } }, at(14, 7))
    expect(slots.length).toBeGreaterThan(0)
    expect(new Set(slots.map((s) => s.kind))).toEqual(new Set(['water']))
  })
  it('asks to wind down late in the evening', () => {
    const slots = planSlots({ ...base, to: '22:00', everyHours: 1 }, at(14, 18, 5))
    expect(slots.find((s) => new Date(s.at).getHours() >= 21)?.kind).toBe('winddown')
  })
  it('follows the usual day in the other mode, with only the wanted kinds', () => {
    const slots = planSlots({ ...base, mode: 'day', kinds: { ...base.kinds, water: true, exercise: false, food: false, winddown: false, coach: false } }, at(14, 9), null)
    expect(slots.every((s) => s.kind === 'water')).toBe(true)
  })
  it('plans opt-in eye and posture breaks within the active hours in either mode', () => {
    const kinds = { water: false, exercise: false, food: false, winddown: false, coach: false, eyes: true, posture: true }
    for (const mode of ['interval', 'day'] as const) {
      const slots = planSlots({ ...base, mode, kinds }, at(14, 7), null)
      expect(new Set(slots.map((slot) => slot.kind))).toEqual(new Set(['eyes', 'posture']))
      expect(hours(slots).every((hour) => hour >= 8 && hour <= 21)).toBe(true)
    }
    expect(plainMessage('eyes').text).toContain('20 seconds')
  })
})

describe('the words', () => {
  it('reads the AI’s answer, and drops lines that are empty or too long', () => {
    const m = parseMessages('Here: {"items":[{"id":1,"title":"Water","text":"Time for a glass of water now."},{"id":2,"title":"","text":"x"},{"id":3,"title":"Long","text":"' + 'a'.repeat(300) + '"}]}')
    expect([...m.keys()]).toEqual([1])
    expect(m.get(1)?.text).toBe('Time for a glass of water now.')
  })
  it('refuses an answer that is not JSON', () => {
    expect(() => parseMessages('no json here')).toThrow()
  })
  it('falls back to plain lines with no AI key', async () => {
    const slots = [{ id: 1, at: 1, kind: 'water' as const }, { id: 2, at: 2, kind: 'winddown' as const }]
    const m = await writeMessages(slots, base, null)
    expect(m.get(1)).toEqual(plainMessage('water', 0))
    expect(m.get(2)?.text.length).toBeGreaterThan(8)
  })
})

describe('message length', () => {
  const long = 'x'.repeat(150)
  const json = (t: string) => JSON.stringify({ items: [{ id: 1, title: 'Water', text: t }] })
  it('drops a line longer than the chosen length allows', async () => {
    const { parseMessages, LENGTHS } = await import('./voiceReminders')
    const max = (id: string) => LENGTHS.find((l) => l.id === id)!.max
    expect(parseMessages(json(long), max('short')).size).toBe(0)
    expect(parseMessages(json(long), max('medium')).size).toBe(1)
    expect(parseMessages(json('y'.repeat(300)), max('long')).size).toBe(1)
  })
})

describe('tone', () => {
  it('uses the preset, or the person\'s own words, kept short and kind', async () => {
    const { tonePrompt, spoken, CUSTOM_TONE_MAX } = await import('./voiceReminders')
    expect(tonePrompt({ style: 'angry', customTone: '' })).toMatch(/stern/)
    expect(tonePrompt({ style: 'custom', customTone: '  like a   pirate ' })).toMatch(/^like a pirate \(but never cruel/)
    expect(tonePrompt({ style: 'custom', customTone: '' })).toMatch(/kind friend/)
    expect(tonePrompt({ style: 'custom', customTone: 'x'.repeat(500) }).split(' (but')[0].length).toBe(CUSTOM_TONE_MAX)
  })
  it('puts the emotion in front of the spoken words only when asked', async () => {
    const { spoken } = await import('./voiceReminders')
    expect(spoken('Drink water.', { style: 'angry', voiceTone: true })).toBe('[angry] Drink water.')
    expect(spoken('Drink water.', { style: 'angry', voiceTone: false })).toBe('Drink water.')
    expect(spoken('Drink water.', { style: 'warm', voiceTone: true })).toBe('Drink water.')
  })
})
