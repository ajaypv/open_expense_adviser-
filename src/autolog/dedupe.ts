import type { Transaction } from '../db/schema'
import type { AutoTransaction } from './parser'

/**
 * Auto-log: the same payment is often announced twice, by the bank's text message and by the payment app. This decides whether
 * a notification is one that is already logged.
 *
 * Two kinds of repeat are dealt with elsewhere or here:
 *  - The same alert posted twice by one app is dropped on the Android side (AutoLogQueue.java) before it gets here.
 *  - The same payment announced by two different apps is recognised here: same direction, amount and currency, close in time, and
 *    from different apps. The same app saying the same thing twice is two payments (two ₹20 teas), so it is never merged.
 *  - A reference number that matches is conclusive on its own, from any app, within a few days.
 *
 * An entry typed by hand with the same amount a little earlier is not a certain repeat (it might be a second tea), so it is not
 * skipped: the new entry is logged and marked "may be a repeat", for the person to delete if it is.
 */

/** Two apps announcing one payment do so within this long of each other. */
export const SAME_PAYMENT_MS = 10 * 60 * 1000
/** A hand-typed entry this long before a notification may be the same payment. */
export const TYPED_FIRST_MS = 30 * 60 * 1000
/** How far back to look for an equal reference number. */
export const SAME_REF_MS = 3 * 24 * 60 * 60 * 1000

export type Match =
  | { type: 'same'; existing: Transaction }
  | { type: 'maybe-repeat'; existing: Transaction }
  | { type: 'new' }

/** The newest entries first is the easiest order to reason about, but any order works. */
export function matchExisting(incoming: AutoTransaction, recent: readonly Transaction[]): Match {
  let maybe: Transaction | undefined
  for (const t of recent) {
    if (t.deletedAt !== undefined || t.kind !== incoming.kind || t.amountMinor !== incoming.amountMinor || t.currency !== incoming.currency) continue

    if (t.source === 'auto' && t.auto) {
      const a = t.auto
      // The reference of one is the reference of the other.
      if (a.ref && incoming.ref) {
        if (a.ref === incoming.ref && Math.abs(a.at - incoming.postedAt) <= SAME_REF_MS) return { type: 'same', existing: t }
        continue // two different references are two payments
      }
      // Different digits of the account are different accounts.
      if (a.last4 && incoming.last4 && a.last4 !== incoming.last4) continue
      if (a.app !== incoming.sender && Math.abs(a.at - incoming.postedAt) <= SAME_PAYMENT_MS) return { type: 'same', existing: t }
      continue
    }

    // Typed by hand (or from the quick form) shortly before the notification.
    if (t.source !== 'recurring' && t.source !== 'import' && incoming.postedAt - t.createdAt >= 0 && incoming.postedAt - t.createdAt <= TYPED_FIRST_MS) maybe = t
  }
  return maybe ? { type: 'maybe-repeat', existing: maybe } : { type: 'new' }
}

/**
 * What a second sighting adds to the entry already logged: the digits, reference and name the first one lacked.
 * Returns the fields to change, or null when there is nothing to add.
 */
export function enrichment(existing: Transaction, incoming: AutoTransaction): Partial<Pick<Transaction, 'merchant' | 'paymentMethod' | 'auto'>> | null {
  const auto = existing.auto
  if (!auto) return null
  const patch: Partial<Pick<Transaction, 'merchant' | 'paymentMethod' | 'auto'>> = {}
  const nextAuto = { ...auto }
  if (!auto.ref && incoming.ref) nextAuto.ref = incoming.ref
  if (!auto.last4 && incoming.last4) nextAuto.last4 = incoming.last4
  if (nextAuto.ref !== auto.ref || nextAuto.last4 !== auto.last4) patch.auto = nextAuto
  // A real name beats a label ("UPI payment") but never replaces a name already there or one the person typed over.
  const genericNow = ['UPI payment', 'Card payment', 'Card purchase', 'Payment', 'Money received', 'ATM withdrawal'].includes(existing.merchant) || /^Card ••\d{4}$/.test(existing.merchant)
  if (incoming.merchantKnown && genericNow && !auto.checked) patch.merchant = incoming.merchant
  if (!existing.paymentMethod && incoming.paymentMethod) patch.paymentMethod = incoming.paymentMethod
  return Object.keys(patch).length > 0 ? patch : null
}
