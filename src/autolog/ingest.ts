import { addTransaction, categoryIdByName, updateTransaction } from '../db/repo'
import { db, type Transaction } from '../db/schema'
import { localDateString } from '../db/money'
import { enrichment, matchExisting } from './dedupe'
import type { QueuedNotification } from './native'
import { readNotification, type AutoTransaction } from './parser'
import { addToReadingLog, type ReadingLogEntry } from './readingLog'
import { senderName } from './senders'

/** What was done with a batch of notifications the phone had kept. */
export interface IngestResult {
  /** The transactions that were logged, in the order they arrived. */
  added: { id: number; tx: AutoTransaction; categoryId: number }[]
  /** Notifications that were a payment already logged (the same payment seen by a second app); they added what the first lacked. */
  merged: number
  /** Notifications that were not a payment, or not one to log. Nothing of them is kept. */
  ignored: number
}

export interface IngestOptions {
  /** Whether money received is logged as income. Money sent is always logged. */
  income: boolean
  /** The category the person has chosen before for this name, if any (so their choice beats the guess). */
  learned: (merchant: string) => number | null
  /** Keep a log of each notification and what was made of it (readingLog.ts). */
  keepLog?: boolean
}

/** How far back a payment can have a twin to be merged with (a reference number may match across days). */
const LOOKBACK_DAYS = 4

/**
 * Reads the notifications the phone kept, logs each one that is a payment as an "auto" transaction, and keeps nothing else: the
 * words of a notification are used here and then let go. Each is read with `readNotification` (parser.ts), which ignores anything it
 * is not sure about, and checked against what is already logged (dedupe.ts) so one payment is one entry.
 */
export async function ingestNotifications(items: QueuedNotification[], options: IngestOptions): Promise<IngestResult> {
  const result: IngestResult = { added: [], merged: 0, ignored: 0 }
  if (items.length === 0) return result

  const oldest = Math.min(...items.map((i) => i.postedAt))
  const since = localDateString(new Date(oldest - LOOKBACK_DAYS * 86_400_000))
  // Rows to compare with, newest changes included as the batch goes on.
  const recent: Transaction[] = (await db.transactions.where('date').aboveOrEqual(since).toArray()).filter((t) => t.deletedAt === undefined)

  const diary: ReadingLogEntry[] = []
  const readAt = Date.now()
  const note = (item: QueuedNotification, outcome: ReadingLogEntry['outcome'], rest: Partial<ReadingLogEntry> = {}) => {
    if (options.keepLog) diary.push({ at: readAt, postedAt: item.postedAt, packageName: item.packageName, title: item.title, text: item.text, outcome, ...rest })
  }
  const summary = (tx: AutoTransaction, extra: { transactionId?: number; note?: string } = {}): ReadingLogEntry['result'] => ({
    kind: tx.kind,
    amountMinor: tx.amountMinor,
    currency: tx.currency,
    merchant: tx.merchant,
    category: tx.category,
    date: tx.date,
    ...(tx.last4 ? { last4: tx.last4 } : {}),
    ...(tx.ref ? { ref: tx.ref } : {}),
    ...extra,
  })

  try {
    for (const item of [...items].sort((a, b) => a.postedAt - b.postedAt)) {
    const reading = readNotification(item)
    const tx = reading.transaction
    if (!tx) {
      result.ignored++
      note(item, 'ignored', { reason: reading.ignored })
      continue
    }
    if (tx.kind === 'income' && !options.income) {
      result.ignored++
      note(item, 'income-off', { result: summary(tx, { note: 'Money received is not being logged' }) })
      continue
    }

    const match = matchExisting(tx, recent)
    if (match.type === 'same') {
      const patch = enrichment(match.existing, tx)
      if (patch) {
        await updateTransaction(match.existing.id, patch)
        Object.assign(match.existing, patch)
      }
      result.merged++
      note(item, 'merged', { result: summary(tx, { transactionId: match.existing.id, note: 'The same payment was already logged' }) })
      continue
    }

    const categoryId = (tx.kind === 'expense' ? options.learned(tx.merchant) : null) ?? (await categoryIdByName(tx.category))
    const entry = {
      kind: tx.kind,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      categoryId,
      merchant: tx.merchant,
      note: `via ${senderName(tx.sender)}`,
      date: tx.date,
      paymentMethod: tx.paymentMethod,
      source: 'auto' as const,
      auto: {
        app: tx.sender,
        at: tx.postedAt,
        ...(tx.ref ? { ref: tx.ref } : {}),
        ...(tx.last4 ? { last4: tx.last4 } : {}),
        ...(match.type === 'maybe-repeat' ? { maybeRepeat: true } : {}),
      },
    }
    const id = await addTransaction(entry)
    recent.push({ ...entry, id, createdAt: Date.now() })
    result.added.push({ id, tx, categoryId })
    note(item, 'logged', { result: summary(tx, { transactionId: id, ...(match.type === 'maybe-repeat' ? { note: 'Marked Maybe a repeat' } : {}) }) })
    }
  } finally {
    // Whatever happened, what was read is in the diary: that is when it is most needed.
    if (options.keepLog) await addToReadingLog(diary)
  }
  return result
}
