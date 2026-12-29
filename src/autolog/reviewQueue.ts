import { useLiveQuery } from 'dexie-react-hooks'
import { addTransaction, categoryIdByName } from '../db/repo'
import { db } from '../db/schema'
import { INCOME_CATEGORY } from '../db/defaultCategories'
import { guessCategoryName } from '../ingest/localParser'
import { cardLabel, type ReviewCandidate } from './parser'
import { senderName } from './senders'

/**
 * Auto-log: what the reader found but could not place. A bank text that gives an amount but does not say whether money went out or came in
 * is not guessed at and not thrown away: it waits here, with only the amount, who, the day, the last four digits and a reference, for the
 * person to say "money out", "money in" or "not a payment". The words of the message are not kept. Stored on this phone only.
 */
export interface ReviewItem extends ReviewCandidate {
  /** Stable id: the reference when there is one, else the time it was posted with the amount. */
  id: string
}

const KEY = 'autoLogReview'
const MAX_ITEMS = 50
const MAX_AGE_MS = 30 * 86_400_000

export function reviewIdOf(c: ReviewCandidate): string {
  return c.ref ? `ref:${c.ref}` : `at:${c.postedAt}:${c.amountMinor}`
}

export async function getReviewQueue(): Promise<ReviewItem[]> {
  const value = (await db.settings.get(KEY))?.value
  return Array.isArray(value) ? (value as ReviewItem[]) : []
}

/** Adds what is not already waiting (the same reference twice is one payment). Returns how many were new. */
export async function addToReviewQueue(candidates: ReviewCandidate[], now = Date.now()): Promise<number> {
  if (candidates.length === 0) return 0
  const current = (await getReviewQueue()).filter((i) => now - i.postedAt < MAX_AGE_MS)
  const seen = new Set(current.map((i) => i.id))
  let added = 0
  for (const c of candidates) {
    const id = reviewIdOf(c)
    if (seen.has(id)) continue
    seen.add(id)
    current.push({ ...c, id })
    added++
  }
  await db.settings.put({ key: KEY, value: current.slice(-MAX_ITEMS) })
  return added
}

async function remove(id: string): Promise<void> {
  const rest = (await getReviewQueue()).filter((i) => i.id !== id)
  if (rest.length === 0) await db.settings.delete(KEY)
  else await db.settings.put({ key: KEY, value: rest })
}

/** "Not a payment": drop it. */
export const dismissReview = remove

/** The person's answer: log it as money out or in, in the category they chose (or the best guess). */
export async function resolveReview(item: ReviewItem, kind: 'expense' | 'income', categoryId?: number): Promise<number> {
  const guess = kind === 'income' ? INCOME_CATEGORY : item.merchantKnown ? guessCategoryName(item.merchant) : 'Other'
  const id = await addTransaction({
    kind,
    amountMinor: item.amountMinor,
    currency: item.currency,
    categoryId: categoryId ?? (await categoryIdByName(guess)),
    merchant: item.merchantKnown ? item.merchant : kind === 'income' ? 'Money received' : item.paymentMethod === 'Card' ? cardLabel(item.last4) : item.paymentMethod === 'Online' ? 'UPI payment' : 'Payment',
    note: `via ${senderName(item.sender)}`,
    date: item.date,
    paymentMethod: item.paymentMethod,
    source: 'auto',
    auto: {
      app: item.sender,
      at: item.postedAt,
      checked: true,
      ...(item.ref ? { ref: item.ref } : {}),
      ...(item.last4 ? { last4: item.last4 } : {}),
    },
    ...(item.place ? { location: item.place } : {}),
  })
  await remove(item.id)
  return id
}

/**
 * Sample items for trying the review list on a computer: open the app in a browser with `?reviewdemo` in the address. Fixed references,
 * so opening it again does not add them twice; "Not a payment" or logging one removes it, and `?reviewdemo` brings back any that are gone
 * on the next load. Never used in the Android app.
 */
export async function seedDemoReview(now = Date.now()): Promise<void> {
  const MIN = 60_000
  const base = { currency: 'INR', sender: 'com.google.android.apps.messaging' }
  await addToReviewQueue(
    [
      { ...base, amountMinor: 17000, merchant: 'Payment', merchantKnown: false, date: localISO(now), paymentMethod: 'Card', last4: '0157', ref: '900000000001', postedAt: now - 3 * MIN, place: { lat: 12.9716, lon: 77.5946, accuracyM: 35 } },
      { ...base, amountMinor: 45000, merchant: 'Dhanvantari Pharma', merchantKnown: true, date: localISO(now), paymentMethod: 'Online', last4: '7723', ref: '900000000002', postedAt: now - 55 * MIN },
      { ...base, amountMinor: 220000, merchant: 'Payment', merchantKnown: false, date: localISO(now - 86_400_000), paymentMethod: 'Online', ref: '900000000003', postedAt: now - 26 * 60 * MIN },
    ],
    now,
  )
}

const localISO = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Oldest first; undefined while the first read is in progress. */
export function useReviewQueue(): ReviewItem[] | undefined {
  return useLiveQuery(getReviewQueue, [])
}
