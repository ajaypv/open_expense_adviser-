// @vitest-environment jsdom
/** The chat answer is streamed: shown as markdown while it is written, with what to record read from the end. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIONS_MARK, chat, liveReply, parseStreamed } from './assistant'
import { forgetFailures, gatewayKey, gatewayModel } from './gemini'

const sse = (events: unknown[], split = 7) => {
  const text = events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('')
  const enc = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      // pieces that cut lines and words in the middle, as a network does
      for (let i = 0; i < text.length; i += split) c.enqueue(enc.encode(text.slice(i, i + split)))
      c.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}
const delta = (content: string) => ({ choices: [{ delta: { content } }] })

beforeEach(() => {
  localStorage.clear()
  forgetFailures()
  gatewayKey.set('vck_test')
  gatewayModel.set('google/gemini-2.5-flash')
})
afterEach(() => vi.unstubAllGlobals())

describe('what to show while the answer is written', () => {
  it('shows the words before the actions line, and hides a half-written marker', () => {
    expect(liveReply('Logged **two eggs**.')).toBe('Logged **two eggs**.')
    expect(liveReply(`Logged it.\n${ACTIONS_MARK.slice(0, 4)}`)).toBe('Logged it.')
    expect(liveReply(`Logged it.\n${ACTIONS_MARK}\n[{"type":"log_meal"`)).toBe('Logged it.')
  })

  it('shows the reply of an answer in the old JSON shape as it is written', () => {
    expect(liveReply('{"reply": "Marked as tak')).toBe('Marked as tak')
    expect(liveReply('{"reply": "Line one\nLine two", "actions": []}')).toBe('Line one\nLine two')
    expect(liveReply('{"repl')).toBe('')
  })
})

describe('what a finished answer means', () => {
  it('reads markdown and the actions after the marker', () => {
    const r = parseStreamed(`A rough estimate.\n\n- **Eggs:** 140 kcal\n${ACTIONS_MARK}\n[{"type":"log_meal","name":"Two eggs","calories":140,"protein_g":12,"carbs_g":1,"fat_g":10,"when":""}]`)
    expect(r.reply).toBe('A rough estimate.\n\n- **Eggs:** 140 kcal')
    expect(r.actions).toMatchObject([{ type: 'log_meal', name: 'Two eggs', calories: 140 }])
  })
  it('has no actions when there is no marker, and copes with a fenced or broken list', () => {
    expect(parseStreamed('Just words.').actions).toEqual([])
    expect(parseStreamed(`Words.\n${ACTIONS_MARK}\n\`\`\`json\n[{"type":"mark_dose_taken","name":"Vitamin D"}]\n\`\`\``).actions).toEqual([{ type: 'mark_dose_taken', name: 'Vitamin D' }])
    expect(parseStreamed(`Words.\n${ACTIONS_MARK}\n[{"type":`).actions).toEqual([])
  })
  it('reads a lone action object, or one per line, as well as an array', () => {
    const one = '{"type":"log_meal","name":"Two eggs","calories":300,"protein_g":15,"carbs_g":30,"fat_g":15,"when":"09:38"}'
    expect(parseStreamed(`Logged.\n${ACTIONS_MARK}\n${one}`).actions).toMatchObject([{ type: 'log_meal', name: 'Two eggs', calories: 300 }])
    expect(parseStreamed(`Logged.\n${ACTIONS_MARK}\n${one}\n{"type":"mark_dose_taken","name":"Vitamin D"}`).actions).toHaveLength(2)
    expect(parseStreamed(`Logged.\n${ACTIONS_MARK}\n{"actions":[${one}]}`).actions).toHaveLength(1)
  })
  it('reads the actions when the model leaves the marker out and writes the JSON right after its words', () => {
    const one = '{"type":"log_meal","name":"Chicken biryani with raita","calories":800,"protein_g":30,"carbs_g":70,"fat_g":40,"when":"11:45"}'
    for (const text of [`Logged for lunch. ${one}`, `Logged for lunch.\n${one}`, `Logged for lunch.\n\`\`\`json\n[${one}]\n\`\`\``]) {
      const r = parseStreamed(text)
      expect(r.reply).toBe('Logged for lunch.')
      expect(r.actions).toMatchObject([{ type: 'log_meal', name: 'Chicken biryani with raita', calories: 800, when: '11:45' }])
    }
    expect(liveReply(`Logged for lunch. ${one}`)).toBe('Logged for lunch.')
    expect(liveReply('Logged for lunch. {"ty')).toBe('Logged for lunch.')
    expect(liveReply('Logged for lunch.\n```json\n[{"type":"log')).toBe('Logged for lunch.')
    expect(liveReply('Eat {fresh} fruit [today]')).toBe('Eat {fresh} fruit [today]')
  })
  it('reads an action written as its name followed by its fields, with or without the marker', () => {
    const fields = '{ "name": "Chicken biryani with raita", "calories": 800, "protein_g": 40, "carbs_g": 80, "fat_g": 35, "when": "11:45" }'
    const words = 'A good lunch.\n\nAvoid: too much oil.'
    for (const text of [`${words}\n\nlog_meal ${fields}`, `${words}\n\nlog_meal ${fields}\n${ACTIONS_MARK}\n[]`, `${words}\n\nlog_meal ${fields}\n${ACTIONS_MARK}\n[${fields.replace('{', '{"type":"log_meal",')}]`]) {
      const r = parseStreamed(text)
      expect(r.reply).toBe(words)
      expect(r.actions).toMatchObject([{ type: 'log_meal', name: 'Chicken biryani with raita', calories: 800, when: '11:45' }])
    }
    expect(liveReply(`${words}\n\nlog_meal `)).toBe(words)
    expect(liveReply(`${words}\n\nlog_meal { "na`)).toBe(words)
  })
  it('works out the calories from the macros when the model leaves them out, and reads "kcal"', () => {
    const macros = parseStreamed(`Ok.\n${ACTIONS_MARK}\n[{"type":"log_meal","name":"Biryani","protein_g":30,"carbs_g":70,"fat_g":40,"when":""}]`)
    expect(macros.actions).toMatchObject([{ calories: 760, protein: 30, carbs: 70, fat: 40 }])
    expect(parseStreamed(`Ok.\n${ACTIONS_MARK}\n[{"type":"log_meal","name":"Biryani","kcal":800}]`).actions).toMatchObject([{ calories: 800 }])
  })
  it('still reads the old JSON shape', () => {
    expect(parseStreamed('{"reply":"Done.","actions":[]}').reply).toBe('Done.')
  })
})

describe('streaming from the AI Gateway', () => {
  it('asks for a stream, hands over the text as it grows, and returns the finished answer', async () => {
    const bodies: any[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)))
        return sse([delta('You '), delta('walked **1,300** steps.'), delta(`\n${ACTIONS_MARK}\n`), delta('[]'), '[DONE]'])
      }),
    )
    const seen: string[] = []
    const r = await chat('vck_test', [], 'how many steps?', '- steps 1300', (t) => seen.push(t))
    expect(bodies[0].stream).toBe(true)
    expect(seen.length).toBeGreaterThan(1)
    expect(seen[0]).toBe('You')
    expect(seen.at(-1)).toBe('You walked **1,300** steps.')
    expect(r.reply).toBe('You walked **1,300** steps.')
    expect(r.model).toBe('google/gemini-2.5-flash')
  })

  it('starts the next model again when one fails half-way', async () => {
    const used: string[] = []
    let sent = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, init: RequestInit) => {
        const model = JSON.parse(String(init.body)).model
        used.push(model)
        if (used.length === 1) {
          const enc = new TextEncoder()
          return new Response(
            new ReadableStream({
              pull(c) {
                // the first read gives some words; the next one finds the connection gone
                if (!sent) {
                  sent = true
                  c.enqueue(enc.encode(`data: ${JSON.stringify(delta('Half an ans'))}\n\n`))
                } else c.error(new TypeError('network lost'))
              },
            }),
            { status: 200, headers: { 'content-type': 'text/event-stream' } },
          )
        }
        return sse([delta('A whole answer.')])
      }),
    )
    const seen: string[] = []
    const r = await chat('vck_test', [], 'hi', '', (t) => seen.push(t))
    expect(seen).toContain('Half an ans')
    expect(seen.at(-1)).toBe('A whole answer.')
    expect(r.reply).toBe('A whole answer.')
    expect(r.tried).toEqual([used[0]])
  })

  it('reads a server that answers with plain JSON instead of a stream', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Plain answer.' } }] }), { status: 200 })))
    const seen: string[] = []
    const r = await chat('vck_test', [], 'hi', '', (t) => seen.push(t))
    expect(r.reply).toBe('Plain answer.')
    expect(seen.at(-1)).toBe('Plain answer.')
  })

  it('does not switch models for a refused key', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', f)
    await expect(chat('vck_test', [], 'hi')).rejects.toMatchObject({ status: 403 })
    expect(f).toHaveBeenCalledTimes(1)
  })
})
