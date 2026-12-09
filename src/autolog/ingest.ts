import { addTransaction, categoryIdByName, updateTransaction } from '../db/repo'
import { db, type Transaction } from '../db/schema'
import { localDateString } from '../db/money'
import { enrichment, matchExisting } from './dedupe'
import type { QueuedNotification } from './native'
import { readNotification, type AutoTransaction } from './parser'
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

  for (const item of [...items].sort((a, b) => a.postedAt - b.postedAt)) {
    const reading = readNotification(item)
    const tx = reading.transaction
    if (!tx || (tx.kind === 'income' && !options.income)) {
      result.ignored++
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
  }
  return result
}
