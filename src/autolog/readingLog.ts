import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'
import type { IgnoreReason } from './parser'

/**
 * A diary of what auto-log read, kept on this phone only, so that when something is logged wrongly (or is not logged) there is the exact
 * message and what was made of it to work from. Each entry holds the words of a notification as the app received them (the phone has
 * already cut card numbers to their last four digits and trimmed very long text), what the reader decided, and the payment it made.
 * The person can switch it off, empty it, or send it; it keeps the newest few entries and nothing older than a month. It is never
 * uploaded.
 */
export interface ReadingLogEntry {
  /** When the app read it. */
  at: number
  /** When the phone posted it. */
  postedAt: number
  packageName: string
  title: string
  text: string
  outcome: 'logged' | 'merged' | 'ignored' | 'income-off'
  /** Why it was ignored. */
  reason?: IgnoreReason
  /** What was read from it, and the transaction it became. */
  result?: {
    kind: 'expense' | 'income'
    amountMinor: number
    currency: string
    merchant: string
    category: string
    date: string
    last4?: string
    ref?: string
    transactionId?: number
    note?: string
  }
}

const KEY = 'autoLogReadings'
const MAX_ENTRIES = 150
const MAX_AGE_MS = 30 * 86_400_000

export async function getReadingLog(): Promise<ReadingLogEntry[]> {
  const value = (await db.settings.get(KEY))?.value
  return Array.isArray(value) ? (value as ReadingLogEntry[]) : []
}

/** Adds entries (oldest first), then trims to the newest few and drops anything older than a month. */
export async function addToReadingLog(entries: ReadingLogEntry[], now = Date.now()): Promise<void> {
  if (entries.length === 0) return
  const kept = [...(await getReadingLog()), ...entries].filter((e) => now - e.at < MAX_AGE_MS).slice(-MAX_ENTRIES)
  await db.settings.put({ key: KEY, value: kept })
}

export async function clearReadingLog(): Promise<void> {
  await db.settings.delete(KEY)
}

/** Newest first. undefined while the first read is in progress. */
export function useReadingLog(): ReadingLogEntry[] | undefined {
  return useLiveQuery(async () => (await getReadingLog()).slice().reverse(), [])
}

/** The log as plain text, for a bug report: one block for each notification. */
export function readingLogToText(entries: ReadingLogEntry[]): string {
  const stamp = (t: number) => new Date(t).toISOString()
  return [
    `Auto-log reading log, ${entries.length} entries, newest first. Exported ${stamp(Date.now())}.`,
    ...entries.map((e) =>
      [
        '',
        `--- read ${stamp(e.at)} (posted ${stamp(e.postedAt)})`,
        `app: ${e.packageName}`,
        `title: ${e.title}`,
        `text: ${e.text}`,
        `outcome: ${e.outcome}${e.reason ? ` (${e.reason})` : ''}`,
        ...(e.result
          ? [
              `result: ${e.result.kind} ${(e.result.amountMinor / 100).toFixed(2)} ${e.result.currency} | ${e.result.merchant} | ${e.result.category} | ${e.result.date}` +
                `${e.result.last4 ? ` | account ${e.result.last4}` : ''}${e.result.ref ? ` | ref ${e.result.ref}` : ''}${e.result.transactionId ? ` | transaction #${e.result.transactionId}` : ''}`,
              ...(e.result.note ? [`note: ${e.result.note}`] : []),
            ]
          : []),
      ].join('\n'),
    ),
  ].join('\n')
}
