/**
 * Trying again after a failure that is likely to pass: a slow or busy service, a dropped connection, a limit that lifts in a moment.
 * A refusal that will not change (no key, a bad key, a request the service will not take) is not tried again.
 */

const sleepReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** The HTTP status in an error, from a `status` field or from "answered 503" in its message; 0 when it has none. */
export function statusOf(e: unknown): number {
  const s = (e as { status?: unknown } | null)?.status
  if (typeof s === 'number' && s > 0) return s
  const m = /\b(?:answered|status|error)\s*:?\s*(\d{3})\b/i.exec(String((e as Error | null)?.message ?? ''))
  return m ? Number(m[1]) : 0
}

/** Whether trying again could help: timeouts, dropped connections, "too many requests" and the service's own errors; not a missing or refused key. */
export function isTransient(e: unknown): boolean {
  const msg = String((e as Error | null)?.message ?? '')
  if (/needs your|no key|api key|not a valid|unauthor|forbidden|permission/i.test(msg)) return false
  const st = statusOf(e)
  if (st === 408 || st === 409 || st === 425 || st === 429 || st >= 500) return true
  if (st >= 400) return false
  // No status: a network failure (fetch throws TypeError), a timeout (AbortError), or a reply that could not be read.
  const name = (e as Error | null)?.name
  return name === 'AbortError' || name === 'TypeError' || /fetch|network|timeout|timed out|abort|could not read|no sound|try again|empty/i.test(msg) || st === 0
}

export interface RetryOptions {
  /** Waits before each further try, in milliseconds; there is one try more than there are waits. */
  waits?: number[]
  /** Decides whether to go on after an error (default `isTransient`). */
  retryIf?: (e: unknown) => boolean
  /** Replaces the real wait (for tests). */
  sleep?: (ms: number) => Promise<void>
  /** Told before each wait, with the try that failed (1 for the first). */
  onRetry?: (e: unknown, attempt: number, wait: number) => void
}

/** Runs `fn`, and runs it again after each wait while it fails in a way that could pass. The last error is thrown when the tries run out. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, o: RetryOptions = {}): Promise<T> {
  const waits = o.waits ?? [2000, 6000, 15000, 30000]
  const retryIf = o.retryIf ?? isTransient
  const sleep = o.sleep ?? sleepReal
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt + 1)
    } catch (e) {
      if (attempt >= waits.length || !retryIf(e)) throw e
      // A little spread, so many retries do not all land together.
      const wait = Math.round(waits[attempt] * (0.85 + Math.random() * 0.3))
      o.onRetry?.(e, attempt + 1, wait)
      await sleep(wait)
    }
  }
}
