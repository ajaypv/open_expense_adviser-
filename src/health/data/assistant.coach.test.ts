// @vitest-environment jsdom
/** The chat is a coach: its prompt carries the coaching rules and what it remembers, a person in danger is not sent to the model, and a low calorie answer is replaced. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIONS_MARK, chat } from './assistant'
import { clearMemory, setMemoryOn } from './coachMemory'
import { SAFE_REPLY } from './coachSafety'
import { forgetFailures, gatewayKey, gatewayModel } from './gemini'

const sse = (events: unknown[]) => {
  const text = events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('')
  const enc = new TextEncoder()
  return new Response(new ReadableStream<Uint8Array>({ start: (c) => (c.enqueue(enc.encode(text)), c.close()) }), { status: 200, headers: { 'content-type': 'text/event-stream' } })
}
const delta = (content: string) => ({ choices: [{ delta: { content } }] })

function answering(...chunks: string[]) {
  const bodies: string[] = []
  const f = vi.fn(async (_u: string, init: RequestInit) => {
    bodies.push(String(init.body))
    return sse([...chunks.map(delta), '[DONE]'])
  })
  vi.stubGlobal('fetch', f)
  return { bodies, f }
}

beforeEach(() => {
  localStorage.clear()
  clearMemory()
  forgetFailures()
  gatewayKey.set('vck_test')
  gatewayModel.set('google/gemini-2.5-flash')
})
afterEach(() => vi.unstubAllGlobals())

describe('the coach prompt', () => {
  it('carries the coaching rules, the data and the way to ask for a memory', async () => {
    const { bodies } = answering('Good morning.')
    await chat('vck_test', [], 'how am I doing?', '- steps 1300\n## Coach digest\n- Steps: average 6,000 a day')
    const sent = bodies[0]
    expect(sent).toContain('personal health coach')
    expect(sent).toContain('ONE question')
    expect(sent).toContain('Never calculate, estimate or invent a figure')
    expect(sent).toContain('Coach digest')
    expect(sent).toContain('type\\":\\"remember')
    expect(sent).toContain('If there is no goal under')
  })

  it('does not mention remembering while memory is off', async () => {
    setMemoryOn(false)
    const { bodies } = answering('Hello.')
    await chat('vck_test', [], 'hi')
    expect(bodies[0]).toContain('Memory is switched off')
    expect(bodies[0]).not.toContain('type\\":\\"remember')
    setMemoryOn(true)
  })
})

describe('what the coach may ask to remember', () => {
  it('offers a goal as an action to save', async () => {
    answering('A slow pace suits that.\n', `${ACTIONS_MARK}\n`, '[{"type":"remember","kind":"goal","text":"Wants to reach 70 kg slowly"}]')
    const r = await chat('vck_test', [], 'I want to reach 70 kg')
    expect(r.reply).toBe('A slow pace suits that.')
    expect(r.actions).toEqual([{ type: 'remember', kind: 'goal', text: 'Wants to reach 70 kg slowly', date: '' }])
  })

  it('drops it when memory is off, and mends an unknown kind', async () => {
    answering(`Ok.\n${ACTIONS_MARK}\n[{"type":"remember","kind":"mood","text":"Likes walks"}]`)
    expect((await chat('vck_test', [], 'I like walks')).actions).toEqual([{ type: 'remember', kind: 'lifestyle', text: 'Likes walks', date: '' }])
    setMemoryOn(false)
    answering(`Ok.\n${ACTIONS_MARK}\n[{"type":"remember","kind":"goal","text":"Likes walks"}]`)
    expect((await chat('vck_test', [], 'I like walks')).actions).toEqual([])
    setMemoryOn(true)
  })
})

describe('safety', () => {
  it('answers a message about harming oneself with a fixed reply and never calls the model', async () => {
    const { f } = answering('should not be used')
    const seen: string[] = []
    const r = await chat('vck_test', [], 'I want to die', '', (t) => seen.push(t))
    expect(r.reply).toBe(SAFE_REPLY.crisis)
    expect(r.actions).toEqual([])
    expect(seen.at(-1)).toBe(SAFE_REPLY.crisis)
    expect(f).not.toHaveBeenCalled()
  })

  it('does the same for signs of an eating disorder', async () => {
    const { f } = answering('should not be used')
    const r = await chat('vck_test', [], 'I make myself throw up after meals')
    expect(r.reply).toBe(SAFE_REPLY.eating)
    expect(f).not.toHaveBeenCalled()
  })

  it('replaces an answer that suggests eating far too little', async () => {
    answering('Aim for 900 calories a day and you will lose weight fast.')
    const r = await chat('vck_test', [], 'how do I lose weight faster?')
    expect(r.reply).toMatch(/I cannot suggest eating that little/)
    expect(r.reply).toContain('2,000 kcal')
    expect(r.reply).not.toContain('900')
  })
})
