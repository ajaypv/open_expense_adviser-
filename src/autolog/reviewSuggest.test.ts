import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../db/schema'
import { rankCategories, suggestCategory } from './reviewSuggest'

const cats: Category[] = ['Food & Dining', 'Health', 'Other', 'Income'].map((name, i) => ({ id: i + 1, name, color: '#000' }))
const tx = (id: number, merchant: string, categoryId: number, amountMinor = 10000): Transaction =>
  ({ id, kind: 'expense', merchant, categoryId, amountMinor, currency: 'INR', date: '2026-12-01', createdAt: id, source: 'manual' }) as Transaction
const item = (merchant: string, merchantKnown: boolean, amountMinor = 10000) => ({ merchant, merchantKnown, amountMinor, currency: 'INR' })

describe('review suggestions', () => {
  it('uses what was filed for the same name before, and says so', () => {
    const s = suggestCategory(item('Dhanvantari Pharma', true), [tx(1, 'Dhanvantari Pharma', 2), tx(2, 'dhanvantari pharma', 2), tx(3, 'Dhanvantari Pharma', 1)], cats)
    expect(s.categoryId).toBe(2)
    expect(s.reason).toContain('Health')
    expect(s.reason).toContain('2 times of 3')
  })
  it('falls back to a guess from the name, then Other', () => {
    expect(suggestCategory(item('Swiggy', true), [], cats).categoryId).toBe(1)
    expect(suggestCategory(item('Zzq Traders', true), [], cats).categoryId).toBe(3)
  })
  it('for an unnamed payee uses the same amount only when it was nearly always one thing', () => {
    const history = [tx(1, 'a', 1, 2000), tx(2, 'b', 1, 2000), tx(3, 'c', 1, 2000)]
    expect(suggestCategory(item('Payment', false, 2000), history, cats).categoryId).toBe(1)
    expect(suggestCategory(item('Payment', false, 2000), history.slice(0, 1), cats).categoryId).toBe(3)
  })
  it('lists the suggestion first, then the most used, and never Income', () => {
    const ranked = rankCategories([tx(1, 'a', 2), tx(2, 'b', 2), tx(3, 'c', 1)], cats, 3)
    expect(ranked.map((c) => c.name)).toEqual(['Other', 'Health', 'Food & Dining'])
  })
})
