/**
 * Live heart signals from a Bluetooth heart rate sensor (the standard "Heart Rate" service, 0x180D, characteristic 0x2A37): reading one
 * notification, and from the beat-to-beat intervals it carries, heart rate variability (RMSSD) and a breathing rate. Everything here is
 * plain arithmetic on numbers, kept on the phone; nothing is sent anywhere.
 */

export interface HeartPacket {
  bpm: number
  /** Beat-to-beat intervals in milliseconds, in the order they happened (none when the sensor does not send them). */
  rr: number[]
  /** true / false when the sensor says whether it touches skin, null when it does not say. */
  contact: boolean | null
}

/** Reads one Heart Rate Measurement notification (Bluetooth SIG GATT 0x2A37). Returns null for a packet that is too short to read. */
export function parseHeartPacket(bytes: ArrayLike<number>): HeartPacket | null {
  if (bytes.length < 2) return null
  const flags = bytes[0]
  const wide = (flags & 0x01) !== 0
  let i = 1
  if (bytes.length < i + (wide ? 2 : 1)) return null
  const bpm = wide ? bytes[i] | (bytes[i + 1] << 8) : bytes[i]
  i += wide ? 2 : 1
  const supported = (flags & 0x04) !== 0
  const contact = supported ? (flags & 0x02) !== 0 : null
  if (flags & 0x08) i += 2 // energy expended
  const rr: number[] = []
  if (flags & 0x10) {
    while (i + 1 < bytes.length) {
      rr.push(Math.round(((bytes[i] | (bytes[i + 1] << 8)) * 1000) / 1024))
      i += 2
    }
  }
  return { bpm, rr, contact }
}

/** A beat interval that a real heart could make; the rest are slipped or doubled beats from a loose sensor. */
const plausible = (ms: number) => ms >= 300 && ms <= 2000

/** Drops intervals that are impossible or jump more than 25% from the one before (movement, a missed beat). */
export function cleanIntervals(rr: number[]): number[] {
  const out: number[] = []
  for (const v of rr) {
    if (!plausible(v)) continue
    const prev = out[out.length - 1]
    if (prev !== undefined && Math.abs(v - prev) / prev > 0.25) continue
    out.push(v)
  }
  return out
}

/** Heart rate variability as RMSSD in milliseconds: how much the gap from one beat to the next changes. Null with fewer than 5 intervals. */
export function rmssd(rr: number[]): number | null {
  const c = cleanIntervals(rr)
  if (c.length < 5) return null
  let sum = 0
  for (let i = 1; i < c.length; i++) sum += (c[i] - c[i - 1]) ** 2
  return Math.sqrt(sum / (c.length - 1))
}

/**
 * Breaths a minute, found from the way the heartbeat speeds up and slows with each breath: the intervals are laid on an even time grid
 * (4 a second), the slow drift is taken out, and the strongest rhythm between 6 and 30 breaths a minute wins. Needs about 30 seconds of
 * intervals, and says null when no rhythm stands out clearly rather than guessing.
 */
export function breathingRate(rr: number[]): number | null {
  const c = cleanIntervals(rr)
  if (c.length < 20) return null
  const t: number[] = []
  let acc = 0
  for (const v of c) {
    acc += v / 1000
    t.push(acc)
  }
  const span = t[t.length - 1] - t[0]
  if (span < 30) return null
  const hz = 4
  const n = Math.floor(span * hz)
  const grid: number[] = []
  let j = 0
  for (let k = 0; k < n; k++) {
    const x = t[0] + k / hz
    while (j < t.length - 2 && t[j + 1] < x) j++
    const f = (x - t[j]) / (t[j + 1] - t[j] || 1)
    grid.push(c[j] + (c[j + 1] - c[j]) * Math.min(1, Math.max(0, f)))
  }
  // Take out the average and the straight-line drift, then taper the ends.
  const mean = grid.reduce((a, b) => a + b, 0) / n
  const slopeNum = grid.reduce((a, v, k) => a + (k - (n - 1) / 2) * (v - mean), 0)
  const slopeDen = grid.reduce((a, _v, k) => a + (k - (n - 1) / 2) ** 2, 0) || 1
  const slope = slopeNum / slopeDen
  const x = grid.map((v, k) => (v - mean - slope * (k - (n - 1) / 2)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (n - 1))))
  const power = (f: number) => {
    let re = 0
    let im = 0
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * f * k) / hz
      re += x[k] * Math.cos(a)
      im -= x[k] * Math.sin(a)
    }
    return re * re + im * im
  }
  const freqs: number[] = []
  for (let f = 0.1; f <= 0.5001; f += 0.01) freqs.push(f)
  const p = freqs.map(power)
  let best = 0
  for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i
  const mp = p.reduce((a, b) => a + b, 0) / p.length
  if (!(mp > 0) || p[best] / mp < 2.5) return null
  return Math.round(freqs[best] * 60 * 10) / 10
}

export interface LiveSample {
  /** Milliseconds since the session began. */
  t: number
  bpm: number
}

export interface SessionSummary {
  seconds: number
  avgBpm: number | null
  minBpm: number | null
  maxBpm: number | null
  /** Heart rate in the first and the last minute, so the change over the sitting shows. */
  startBpm: number | null
  endBpm: number | null
  hrv: number | null
  hrvStart: number | null
  hrvEnd: number | null
  breaths: number | null
  hasIntervals: boolean
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const rd = (v: number | null) => (v === null ? null : Math.round(v))

/** The whole sitting in a few numbers; `rr` is every interval received, in order. The first and last thirds of the intervals are compared for the change in variability. */
export function summarize(samples: LiveSample[], rr: number[], seconds: number): SessionSummary {
  const bpms = samples.map((s) => s.bpm).filter((v) => v > 20 && v < 250)
  const first = samples.filter((s) => s.t <= 60_000).map((s) => s.bpm)
  const last = samples.filter((s) => s.t >= seconds * 1000 - 60_000).map((s) => s.bpm)
  const clean = cleanIntervals(rr)
  const third = Math.floor(clean.length / 3)
  return {
    seconds,
    avgBpm: rd(mean(bpms)),
    minBpm: bpms.length ? Math.min(...bpms) : null,
    maxBpm: bpms.length ? Math.max(...bpms) : null,
    startBpm: rd(mean(first)),
    endBpm: rd(mean(last)),
    hrv: rd(rmssd(clean)),
    hrvStart: third >= 8 ? rd(rmssd(clean.slice(0, third))) : null,
    hrvEnd: third >= 8 ? rd(rmssd(clean.slice(-third))) : null,
    breaths: breathingRate(clean),
    hasIntervals: clean.length >= 5,
  }
}
