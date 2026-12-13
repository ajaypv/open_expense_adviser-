import { describe, expect, it } from 'vitest'
import { breathingRate, cleanIntervals, parseHeartPacket, rmssd, summarize } from './liveHeart'

/** Beat intervals around 900 ms that speed up and slow down with a breath of the given rate, over `secs` seconds. */
function breathing(perMinute: number, secs: number, swing = 60) {
  const out: number[] = []
  let t = 0
  while (t < secs * 1000) {
    const v = 900 + swing * Math.sin((2 * Math.PI * (perMinute / 60) * t) / 1000)
    out.push(Math.round(v))
    t += v
  }
  return out
}

describe('parseHeartPacket', () => {
  it('reads a one-byte rate with no intervals', () => {
    expect(parseHeartPacket([0x00, 72])).toEqual({ bpm: 72, rr: [], contact: null })
  })
  it('reads a two-byte rate and the intervals in 1/1024 s', () => {
    // flags: 16-bit rate + intervals; rate 0x0100 = 256; interval 1024 = 1000 ms
    const p = parseHeartPacket([0x11, 0x00, 0x01, 0x00, 0x04])
    expect(p?.bpm).toBe(256)
    expect(p?.rr).toEqual([1000])
  })
  it('reads several intervals and skips energy used', () => {
    const p = parseHeartPacket([0x18, 60, 0x05, 0x00, 0x00, 0x04, 0x00, 0x04])
    expect(p?.bpm).toBe(60)
    expect(p?.rr).toEqual([1000, 1000])
  })
  it('reads skin contact when the sensor says', () => {
    expect(parseHeartPacket([0x06, 70])?.contact).toBe(true)
    expect(parseHeartPacket([0x04, 70])?.contact).toBe(false)
  })
  it('gives null for a packet too short', () => {
    expect(parseHeartPacket([0x00])).toBeNull()
    expect(parseHeartPacket([0x01, 70])).toBeNull()
  })
})

describe('intervals', () => {
  it('drops impossible and jumping values', () => {
    expect(cleanIntervals([900, 100, 910, 2500, 905, 1500, 900])).toEqual([900, 910, 905, 900])
  })
  it('measures RMSSD, and needs five intervals', () => {
    expect(rmssd([900, 900, 900])).toBeNull()
    expect(rmssd([900, 900, 900, 900, 900, 900])).toBe(0)
    expect(rmssd([900, 920, 900, 920, 900, 920])).toBeCloseTo(20, 5)
  })
})

describe('breathingRate', () => {
  it('finds the breathing rhythm in the heartbeat', () => {
    expect(breathingRate(breathing(12, 90))).toBeGreaterThanOrEqual(11)
    expect(breathingRate(breathing(12, 90))).toBeLessThanOrEqual(13)
    expect(breathingRate(breathing(6, 120))).toBeGreaterThanOrEqual(5.5)
    expect(breathingRate(breathing(6, 120))).toBeLessThanOrEqual(6.5)
  })
  it('says nothing for too little data or a flat signal', () => {
    expect(breathingRate(breathing(12, 10))).toBeNull()
    expect(breathingRate(Array.from({ length: 80 }, () => 900))).toBeNull()
  })
})

describe('summarize', () => {
  it('sums up a sitting', () => {
    const rr = breathing(8, 180)
    const samples = Array.from({ length: 180 }, (_, i) => ({ t: i * 1000, bpm: 70 - Math.floor(i / 30) }))
    const s = summarize(samples, rr, 180)
    expect(s.avgBpm).toBe(68)
    expect(s.startBpm).toBe(69)
    expect(s.endBpm).toBeLessThan(s.startBpm!)
    expect(s.hasIntervals).toBe(true)
    expect(s.hrv).toBeGreaterThan(0)
    expect(s.breaths).not.toBeNull()
  })
  it('works with no intervals', () => {
    const s = summarize([{ t: 0, bpm: 60 }], [], 10)
    expect(s.hasIntervals).toBe(false)
    expect(s.hrv).toBeNull()
  })
})
