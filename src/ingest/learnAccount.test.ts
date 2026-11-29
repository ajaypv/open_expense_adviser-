import { describe, expect, it } from 'vitest'
import type { Transaction } from '../db/schema'
import { learnedAccountId } from './learn'

const today = new Date(2026, 10, 28)
let n = 0
const tx = (merchant: string, accountId: number | undefined, over: Partial<Transaction> = {}): Transaction =>
  ({ id: ++n, kind: 'expense', amountMinor: 10_000, currency: 'INR', categoryId: 1, merchant, note: '', date: '2026-11-20', paymentMethod: '', source: 'manual', createdAt: n, accountId, ...over }) as Transaction
const inUse = new Set([1, 2])

describe('learnedAccountId', () => {
  it('is the account you usually pay this name from', () => {
    expect(learnedAccountId('Zomato', 'expense', [tx('Zomato', 2), tx('Zomato', 2), tx('Zomato', 1)], inUse, today)).toBe(2)
  })

  it('goes with a change of mind: newer entries count for more', () => {
    const rows = [tx('Zomato', 1, { date: '2026-08-01' }), tx('Zomato', 1, { date: '2026-08-02' }), tx('Zomato', 2, { date: '2026-11-25' })]
    expect(learnedAccountId('zomato', 'expense', rows, inUse, today)).toBe(2)
  })

  it('learns only from entries that name an account', () => {
    expect(learnedAccountId('Zomato', 'expense', [tx('Zomato', undefined), tx('Zomato', undefined)], inUse, today)).toBeNull()
  })

  it('does not offer an account that is no longer in use, or one from the trash', () => {
    expect(learnedAccountId('Zomato', 'expense', [tx('Zomato', 9)], inUse, today)).toBeNull()
    expect(learnedAccountId('Zomato', 'expense', [tx('Zomato', 2, { deletedAt: 1 })], inUse, today)).toBeNull()
  })

  it('knows nothing of a name it has not seen, and keeps money in apart from money out', () => {
    expect(learnedAccountId('Uber', 'expense', [tx('Zomato', 2)], inUse, today)).toBeNull()
    expect(learnedAccountId('Zomato', 'income', [tx('Zomato', 2)], inUse, today)).toBeNull()
  })
})
