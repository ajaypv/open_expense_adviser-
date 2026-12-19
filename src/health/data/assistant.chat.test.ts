// @vitest-environment jsdom
/** The chat is shown the person's day (what they allowed), so "tell me about my day" is answered from it and not with "no records". */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chat } from './assistant'
import { gatewayKey } from './gemini'

let prompts: string[] = []
beforeEach(() => {
  localStorage.clear()
  gatewayKey.set('vck_test')
  prompts = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_u: string, init: RequestInit) => {
      prompts.push(JSON.parse(String(init.body)).messages[0].content[0].text)
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: 'You walked 1,300 steps.', actions: [] }) } }] }), { status: 200 })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('chat with the day', () => {
  it('puts the allowed data in the prompt and tells the model to use it', async () => {
    const r = await chat('vck_test', [], 'tell me about my day', '## Activity\n- Steps today: 1,300')
    expect(r.reply).toBe('You walked 1,300 steps.')
    expect(prompts[0]).toContain("The user's data (only what they allowed")
    expect(prompts[0]).toContain('Steps today: 1,300')
    expect(prompts[0]).toContain('Never say you have no records when data is given')
  })

  it('adds no data block when there is none', async () => {
    await chat('vck_test', [], 'hello')
    expect(prompts[0]).not.toContain("The user's data (only what they allowed")
  })

  it('keeps a long export from swamping the prompt', async () => {
    await chat('vck_test', [], 'hi', 'x'.repeat(50_000))
    // the data is cut at 16,000 characters; the coaching rules and format come on top of that
    expect(prompts[0].length).toBeLessThan(36_000)
    expect(prompts[0].length).toBeGreaterThan(16_000)
  })
})
