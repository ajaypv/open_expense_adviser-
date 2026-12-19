// @vitest-environment jsdom
/**
 * The AI Gateway and Gemini requests with fetch replaced: no key, no network. Covers what is sent to the gateway, what each kind of failure
 * does (switch to another model, or stop), and that "Try again" does not go straight back to the model that just failed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ANSWER_MS,
  GATEWAY_MODELS,
  GATEWAY_URL,
  GeminiError,
  apiKey,
  askJson,
  askParsed,
  checkConnection,
  forgetFailures,
  gatewayKey,
  gatewayModel,
  gatewayOrder,
  modelOverride,
  worthSwitching,
} from './gemini'

type Call = { url: string; init: RequestInit; body: any }
let calls: Call[] = []

const reply = (text: string) => ({ choices: [{ message: { role: 'assistant', content: text } }] })
const json = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

/** Replace fetch: `answer(url, body, n)` gives the response for the n-th request. */
function fakeFetch(answer: (url: string, body: any, n: number) => Response | Promise<Response>) {
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const body = init.body ? JSON.parse(String(init.body)) : null
      calls.push({ url, init, body })
      return answer(url, body, calls.length - 1)
    }),
  )
}

const sent = () => calls.map((c) => c.body?.model as string)
const [A, B] = [GATEWAY_MODELS[0], GATEWAY_MODELS.find((m) => !m.startsWith(GATEWAY_MODELS[0].split('/')[0]))!]

beforeEach(() => {
  localStorage.clear()
  forgetFailures()
  gatewayKey.set('vck_test')
  gatewayModel.set(A)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('AI Gateway request', () => {
  it('posts an OpenAI-style chat completion with the key and the picked model', async () => {
    fakeFetch(() => json(200, reply('{"ok":true}')))
    const text = await askJson('vck_test', [{ text: 'hi' }], true)
    expect(text).toBe('{"ok":true}')
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(`${GATEWAY_URL}/chat/completions`)
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer vck_test')
    expect(calls[0].body).toMatchObject({ model: A, temperature: 0.2, messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] })
  })

  it('sends a photo as an image_url and a PDF as a file part', async () => {
    fakeFetch(() => json(200, reply('x')))
    await askJson('vck_test', [{ text: 'read' }, { inlineData: { mimeType: 'image/jpeg', data: 'AAA' } }, { inlineData: { mimeType: 'application/pdf', data: 'BBB' } }], true)
    const parts = calls[0].body.messages[0].content
    expect(parts[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } })
    expect(parts[2]).toEqual({ type: 'file', file: { filename: 'document.pdf', file_data: 'data:application/pdf;base64,BBB' } })
  })

  it("leaves out temperature for OpenAI's reasoning models, which refuse any other value", async () => {
    gatewayModel.set('openai/gpt-5-mini')
    fakeFetch(() => json(200, reply('x')))
    await askJson('vck_test', [{ text: 'hi' }], true)
    expect('temperature' in calls[0].body).toBe(false)
  })

  it('reads an answer given as a list of text parts', async () => {
    fakeFetch(() => json(200, { choices: [{ message: { content: [{ type: 'text', text: 'one ' }, { type: 'text', text: 'two' }] } }] }))
    expect(await askJson('vck_test', [{ text: 'hi' }], true)).toBe('one two')
  })
})

describe('switching models when one fails', () => {
  it('moves to a model from another company when the first is rate-limited, and says which answered', async () => {
    fakeFetch((_u, _b, n) => (n === 0 ? json(429, { error: { message: 'slow down' } }) : json(200, reply('{"v":1}'))))
    const r = await askParsed('vck_test', [{ text: 'hi' }], true, (t) => JSON.parse(t))
    expect(r.value).toEqual({ v: 1 })
    expect(r.model).toBe(B)
    expect(r.tried).toEqual([A])
    expect(sent()).toEqual([A, B])
  })

  it.each([
    ['a missing model (404)', () => json(404, { error: { message: 'model not found' } })],
    ['a server error (503)', () => json(503, 'upstream down')],
    ['a timeout from the provider (408)', () => json(408, '')],
    ['a model that cannot take the input (400)', () => json(400, { error: { message: 'unsupported input' } })],
    ['an empty answer', () => json(200, reply('   '))],
    ['an error inside a 200', () => json(200, { error: { message: 'provider failed', code: 502 } })],
  ])('switches on %s', async (_name, bad) => {
    fakeFetch((_u, _b, n) => (n === 0 ? bad() : json(200, reply('fine'))))
    const r = await askParsed('vck_test', [{ text: 'hi' }], true, (t) => t)
    expect(r.value).toBe('fine')
    expect(r.tried).toEqual([A])
  })

  it('tries the next model when the answer cannot be read', async () => {
    fakeFetch((_u, _b, n) => json(200, reply(n === 0 ? 'Sure, here you go!' : '{"reply":"ok"}')))
    const r = await askParsed('vck_test', [{ text: 'hi' }], true, (t) => {
      const a = t.indexOf('{')
      if (a < 0) throw new GeminiError('Could not read the answer. Try again.', 0)
      return JSON.parse(t.slice(a))
    })
    expect(r.value).toEqual({ reply: 'ok' })
    expect(r.tried).toEqual([A])
  })

  it('stops at once for a refused key (401) or no credits (402): another model would fail the same way', async () => {
    for (const status of [401, 403, 402]) {
      forgetFailures()
      fakeFetch(() => json(status, { error: { message: 'no' } }))
      await expect(askJson('vck_test', [{ text: 'hi' }], true)).rejects.toMatchObject({ status: status === 401 ? 403 : status })
      expect(calls).toHaveLength(1)
    }
  })

  it('gives up after three models and lists them', async () => {
    fakeFetch(() => json(503, 'down'))
    const err = await askJson('vck_test', [{ text: 'hi' }], true).catch((e) => e)
    expect(err).toBeInstanceOf(GeminiError)
    expect(calls).toHaveLength(3)
    expect(new Set(sent()).size).toBe(3)
    for (const m of sent()) expect(err.message).toContain(m)
    expect(err.status).toBe(503)
    expect(err.message).toMatch(/^The model is not available right now \(503\)\. Tried /)
  })

  it('does not switch when the phone is offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(worthSwitching(new TypeError('Failed to fetch'), true)).toBe(false)
    vi.restoreAllMocks()
    expect(worthSwitching(new TypeError('Failed to fetch'), true)).toBe(true)
  })

  it('ends a request that hangs and switches', async () => {
    vi.useFakeTimers()
    fakeFetch((_u, _b, n) =>
      n === 0 ? new Promise<Response>((_res, rej) => (calls[0].init.signal as AbortSignal).addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))) : json(200, reply('late but fine')),
    )
    const run = askParsed('vck_test', [{ text: 'hi' }], true, (t) => t)
    await vi.advanceTimersByTimeAsync(ANSWER_MS + 10)
    const r = await run
    expect(r.value).toBe('late but fine')
    expect(r.tried).toEqual([A])
  })

  it('"Try again" starts with a different model than the one that just failed', async () => {
    fakeFetch(() => json(503, 'down'))
    await askJson('vck_test', [{ text: 'hi' }], true).catch(() => {})
    expect(gatewayOrder()[0]).not.toBe(A)
    fakeFetch(() => json(200, reply('ok')))
    await askJson('vck_test', [{ text: 'hi' }], true)
    expect(sent()[0]).not.toBe(A)
  })

  it('a picked model that is not in the list is still tried first', () => {
    gatewayModel.set('anthropic/claude-haiku-5.5')
    expect(gatewayOrder()[0]).toBe('anthropic/claude-haiku-5.5')
    expect(gatewayOrder()).toHaveLength(3)
  })
})

describe('check connection', () => {
  it('reports the model that answered and sends no health data', async () => {
    fakeFetch(() => json(200, reply('{"ok":true}')))
    const r = await checkConnection()
    expect(r).toMatchObject({ model: A, tried: [], gateway: true })
    expect(JSON.stringify(calls[0].body)).not.toMatch(/kcal|sleep|weight|steps/i)
  })

  it('reports the switch when the first model fails', async () => {
    fakeFetch((_u, _b, n) => (n === 0 ? json(503, 'down') : json(200, reply('{"ok":true}'))))
    const r = await checkConnection()
    expect(r.model).toBe(B)
    expect(r.tried).toEqual([A])
  })

  it('throws the plain "key not accepted" message for a bad key', async () => {
    fakeFetch(() => json(401, { error: { message: 'bad' } }))
    await expect(checkConnection()).rejects.toThrow('AI Gateway key was not accepted')
  })
})

describe('Gemini without a gateway key', () => {
  const list = { models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'].map((name) => ({ name: `models/${name}`, supportedGenerationMethods: ['generateContent'] })) }
  const ok = (text: string) => json(200, { candidates: [{ content: { parts: [{ text }] } }] })

  beforeEach(() => {
    gatewayKey.clear()
    apiKey.set('AIza-test')
    modelOverride.set('')
  })

  it('uses the cheapest model this key can use and does not need the gateway', async () => {
    fakeFetch((url) => (url.includes('/models?') ? json(200, list) : ok('{"a":1}')))
    const r = await askParsed('AIza-test', [{ text: 'hi' }], true, (t) => JSON.parse(t))
    expect(r.model).toBe('gemini-3.5-flash-lite')
    expect(calls.some((c) => c.url.includes('ai-gateway'))).toBe(false)
  })

  it('switches to the next Gemini model when one is rate-limited', async () => {
    fakeFetch((url) => (url.includes('/models?') ? json(200, list) : url.includes('3.5-flash-lite') ? json(429, { error: { message: 'quota' } }) : ok('{"a":2}')))
    const r = await askParsed('AIza-test', [{ text: 'hi' }], true, (t) => JSON.parse(t))
    expect(r.model).toBe('gemini-2.5-flash-lite')
    expect(r.tried).toEqual(['gemini-3.5-flash-lite'])
  })

  it('does not switch for a refused key (400/403): every model would refuse it', async () => {
    fakeFetch((url) => (url.includes('/models?') ? json(200, list) : json(403, { error: { message: 'denied' } })))
    await expect(askJson('AIza-test', [{ text: 'hi' }], true)).rejects.toMatchObject({ status: 403 })
    expect(calls.filter((c) => c.url.includes(':generateContent'))).toHaveLength(1)
  })

  it('asks for the model list once, then reuses it for a retry', async () => {
    fakeFetch((url) => (url.includes('/models?') ? json(200, list) : ok('{"a":3}')))
    await askJson('AIza-test', [{ text: 'a' }], true)
    await askJson('AIza-test', [{ text: 'b' }], true)
    expect(calls.filter((c) => c.url.includes('/models?'))).toHaveLength(1)
  })
})
