// @vitest-environment jsdom
import '../../test/dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gatewayKey } from './gemini'
import { KEEP, clearSounds, loadSound, saveSound, soundKey, soundOf } from './quoteSound'

const ok = () => vi.fn(async () => new Response(JSON.stringify({ audio: btoa('ID3sound') }), { status: 200 }))
const sound = (voice?: string) => ({ type: 'audio/mpeg', data: new Uint8Array([1, 2, 3]).buffer, voice })

beforeEach(async () => {
  gatewayKey.set('vck_test')
  await clearSounds()
})
afterEach(() => {
  vi.unstubAllGlobals()
  gatewayKey.clear()
})

describe('the sound of a quote', () => {
  it('is made once for a voice and kept: the second ask sends nothing', async () => {
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    const a = await soundOf('q1', 'Strength is built one ordinary day at a time.', 'voice-a')
    expect(a.type).toMatch(/audio/)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const b = await soundOf('q1', 'Strength is built one ordinary day at a time.', 'voice-a')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(b.data.byteLength).toBe(a.data.byteLength)
  })

  it('is made again in another voice, and each voice is kept on its own', async () => {
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    await soundOf('q1', 'Some words to say aloud.', 'voice-a')
    await soundOf('q1', 'Some words to say aloud.', 'voice-b')
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(await loadSound('q1', 'voice-a')).not.toBeNull()
    expect(await loadSound('q1', 'voice-b')).not.toBeNull()
    expect(await loadSound('q2', 'voice-a')).toBeNull()
  })

  it('keeps only the newest ones', async () => {
    for (let i = 0; i < KEEP + 5; i++) {
      await saveSound(`q${i}`, sound(), 'v')
      // A different time for each, so the oldest can be told.
      await new Promise((r) => setTimeout(r, 1))
    }
    expect(await loadSound('q0', 'v')).toBeNull()
    expect(await loadSound('q4', 'v')).toBeNull()
    expect(await loadSound(`q${KEEP + 4}`, 'v')).not.toBeNull()
    expect(soundKey('a', 'b')).toBe('a|b')
  })
})
