import { describe, expect, it, vi } from 'vitest'
import { GeminiError } from './gemini'
import { isTransient, statusOf, withRetry } from './retry'

const nosleep = () => Promise.resolve()

describe('isTransient', () => {
  it('retries a busy or broken service, not a refused key', () => {
    expect(isTransient(new GeminiError('busy', 429))).toBe(true)
    expect(isTransient(new GeminiError('down', 503))).toBe(true)
    expect(isTransient(new Error('The speech service answered 502.'))).toBe(true)
    expect(isTransient(new TypeError('Failed to fetch'))).toBe(true)
    expect(isTransient(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true)
    expect(isTransient(new GeminiError('bad key', 401))).toBe(false)
    expect(isTransient(new Error('The speech service answered 403.'))).toBe(false)
    expect(isTransient(new Error('Reading the line aloud needs your Vercel AI Gateway key.'))).toBe(false)
  })
  it('reads a status from a message', () => {
    expect(statusOf(new Error('The speech service answered 503.'))).toBe(503)
    expect(statusOf(new Error('nothing'))).toBe(0)
  })
})

describe('withRetry', () => {
  it('tries again after failures and returns the first success', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new GeminiError('busy', 503)).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue('ok')
    expect(await withRetry(fn, { waits: [1, 1, 1], sleep: nosleep })).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
  })
  it('stops at once on a failure that will not pass', async () => {
    const fn = vi.fn().mockRejectedValue(new GeminiError('bad key', 401))
    await expect(withRetry(fn, { waits: [1, 1, 1], sleep: nosleep })).rejects.toThrow('bad key')
    expect(fn).toHaveBeenCalledTimes(1)
  })
  it('throws the last error when the tries run out', async () => {
    const fn = vi.fn().mockRejectedValue(new GeminiError('still busy', 503))
    await expect(withRetry(fn, { waits: [1, 1], sleep: nosleep })).rejects.toThrow('still busy')
    expect(fn).toHaveBeenCalledTimes(3)
  })
  it('waits longer each time and says so', async () => {
    const waits: number[] = []
    const fn = vi.fn().mockRejectedValue(new GeminiError('busy', 503))
    await withRetry(fn, { waits: [100, 200], sleep: async (ms) => void waits.push(ms) }).catch(() => {})
    expect(waits[1]).toBeGreaterThan(waits[0])
  })
})
