// @vitest-environment jsdom
import '../../test/dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearDayLines, saveDayLine, saveLineAudio, todaysLine } from './dayLine'
import { gatewayKey } from './gemini'
import { SPEECH_MODEL, SPEECH_URL, SPEECH_VOICE, audioType, base64ToBuffer, speakLine, speechText } from './lineAudio'
import { dayKey } from '../core/util'

const bytes = (...n: number[]) => new Uint8Array(n).buffer

describe('audioType', () => {
  it('tells the common kinds of sound from how they begin, and takes MP3 for the rest', () => {
    expect(audioType(bytes(0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0, 0, 0))).toBe('audio/mpeg')
    expect(audioType(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45))).toBe('audio/wav')
    expect(audioType(bytes(0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0))).toBe('audio/ogg')
    expect(audioType(bytes(0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0))).toBe('audio/mp4')
    expect(audioType(bytes(0xff, 0xfb, 0x90, 0))).toBe('audio/mpeg')
  })
})

describe('base64ToBuffer', () => {
  it('turns base64 back into the bytes', () => {
    expect([...new Uint8Array(base64ToBuffer(btoa('ID3abc')))]).toEqual([73, 68, 51, 97, 98, 99])
  })
})

describe('speakLine', () => {
  beforeEach(() => gatewayKey.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('needs the Gateway key', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    await expect(speakLine('Hello there.')).rejects.toThrow(/Gateway key/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('posts the text with the voice to the speech route, and returns the sound that comes back', async () => {
    gatewayKey.set('vck_test')
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ audio: btoa('ID3sound') }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)
    const a = await speakLine('Your steady week is paying off.')
    expect(a.type).toBe('audio/mpeg')
    expect(a.voice).toBe(SPEECH_VOICE)
    expect(new Uint8Array(a.data).length).toBe(8)
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(SPEECH_URL)
    const h = init.headers as Record<string, string>
    expect(h.Authorization).toBe('Bearer vck_test')
    expect(h['ai-model-id']).toBe(SPEECH_MODEL)
    // Only headers the gateway allows a web page to send (its CORS list has no speech specification header), or the browser blocks the request.
    for (const name of Object.keys(h)) expect(['Authorization', 'Content-Type', 'ai-gateway-protocol-version', 'ai-gateway-auth-method', 'ai-model-id']).toContain(name)
    expect(JSON.parse(init.body as string)).toEqual({ text: 'Your steady week is paying off.', voice: SPEECH_VOICE })
  })

  it('says so when the service refuses or sends no sound', async () => {
    gatewayKey.set('vck_test')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 402 })))
    await expect(speakLine('Hello there.')).rejects.toThrow(/402/)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })))
    await expect(speakLine('Hello there.')).rejects.toThrow(/no sound/)
  })
})

describe('the sound kept with the line', () => {
  beforeEach(async () => {
    await clearDayLines()
  })

  it('is saved next to the line for its day and read back with it', async () => {
    const day = dayKey(new Date())
    await saveDayLine({ day, at: 1, line: 'Fresh line for today.' })
    expect((await todaysLine())?.audio).toBeUndefined()
    await saveLineAudio(day, { type: 'audio/mpeg', data: bytes(1, 2, 3) })
    const got = await todaysLine()
    expect(got?.line).toBe('Fresh line for today.')
    expect(got?.audio?.type).toBe('audio/mpeg')
    expect([...new Uint8Array(got!.audio!.data)]).toEqual([1, 2, 3])
  })

  it('does not make a line out of a sound for a day that has none', async () => {
    await saveLineAudio('2000-01-01', { type: 'audio/mpeg', data: bytes(1) })
    expect(await todaysLine()).toBeNull()
  })
})

describe('speechText', () => {
  it('turns markdown into plain sentences: no marks or emojis, a stop at the end of each line', () => {
    const md = '## Today\n**Good morning** 🌞\n- Drink some water\n1. Take a [short walk](https://x.y)\n> Rest well\n`code` and ```\nblock\n```'
    expect(speechText(md)).toBe('Today. Good morning. Drink some water. Take a short walk. Rest well. code and.')
  })

  it('cuts a long answer at the end of a sentence', () => {
    const long = 'One sentence here. '.repeat(200)
    const t = speechText(long, 100)
    expect(t.length).toBeLessThanOrEqual(100)
    expect(t.endsWith('here.')).toBe(true)
  })

  it('is empty for an answer with nothing to say', () => {
    expect(speechText('🙂 ---')).toBe('')
  })
})
