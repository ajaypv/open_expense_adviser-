import { addTransaction, categoryIdByName, updateTransaction } from '../db/repo'
import { db, type Place, type Transaction } from '../db/schema'
import { localDateString } from '../db/money'
import { enrichment, matchExisting } from './dedupe'
import type { QueuedNotification } from './native'
import { cardLabel, readNotification, type AutoTransaction, type ReviewCandidate } from './parser'
import { addToReviewQueue } from './reviewQueue'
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
  /** Payments found but not placed (money out or in?), now waiting for the person to say. */
  review: number
}

export interface IngestOptions {
  /** Whether money received is logged as income. Money sent is always logged. */
  income: boolean
  /** The category the person has chosen before for this name, if any (so their choice beats the guess). */
  learned: (merchant: string) => number | null
  /** Keep a log of each notification and what was made of it (readingLog.ts). */
  keepLog?: boolean
}

/**
 * Once: entries logged before as "Card payment" (an unnamed spend on a card) are renamed, since that reads as paying the card's bill. Only the
 * ones still as the reader made them; anything the person looked at or renamed is left alone.
 */
export async function relabelCardPayments(): Promise<void> {
  if ((await db.settings.get('cardLabelFixed'))?.value === true) return
  await db.transactions
    .filter((t) => t.source === 'auto' && t.merchant === 'Card payment' && t.auto?.checked !== true)
    .modify((t) => {
      t.merchant = cardLabel(t.auto?.last4)
    })
  await db.settings.put({ key: 'cardLabelFixed', value: true })
}

/** Where the phone was when the alert arrived, if the phone took it and it is a real position. */
function placeOf(item: QueuedNotification): Place | undefined {
  const p = item.place
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return undefined
  return { lat: p.lat, lon: p.lon, accuracyM: Number.isFinite(p.accuracyM) ? p.accuracyM : 0 }
}

/** How far back a payment can have a twin to be merged with (a reference number may match across days). */
const LOOKBACK_DAYS = 4

/**
 * Reads the notifications the phone kept, logs each one that is a payment as an "auto" transaction, and keeps nothing else: the
 * words of a notification are used here and then let go. Each is read with `readNotification` (parser.ts), which ignores anything it
 * is not sure about, and checked against what is already logged (dedupe.ts) so one payment is one entry.
 */
export async function ingestNotifications(items: QueuedNotification[], options: IngestOptions): Promise<IngestResult> {
  const result: IngestResult = { added: [], merged: 0, ignored: 0, review: 0 }
  if (items.length === 0) return result

  const oldest = Math.min(...items.map((i) => i.postedAt))
  const since = localDateString(new Date(oldest - LOOKBACK_DAYS * 86_400_000))
  // Rows to compare with, newest changes included as the batch goes on.
  const recent: Transaction[] = (await db.transactions.where('date').aboveOrEqual(since).toArray()).filter((t) => t.deletedAt === undefined)

  const diary: ReadingLogEntry[] = []
  const review: ReviewCandidate[] = []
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
      const c = reading.candidate
      if (c) {
        // An amount with no direction: keep it for the person to settle, unless it is a payment already logged.
        const probe: AutoTransaction = { ...c, kind: 'expense', category: 'Other' }
        if (matchExisting(probe, recent).type !== 'same') review.push({ ...c, ...(placeOf(item) ? { place: placeOf(item) } : {}) })
      }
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
      const place = placeOf(item)
      const withPlace = place && !match.existing.location ? { ...patch, location: place } : patch
      if (withPlace) {
        await updateTransaction(match.existing.id, withPlace)
        Object.assign(match.existing, withPlace)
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
      ...(placeOf(item) ? { location: placeOf(item) } : {}),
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
    result.review = await addToReviewQueue(review)
  }
  return result
}
