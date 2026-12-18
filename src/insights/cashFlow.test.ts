import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../db/schema'
import { buildCashFlow, buildYearFlow, EARLIER, HUB, SAVED, shortName, SPENT } from './cashFlow'

const cats = new Map<number, Category>(
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => [id, { id, name: `Cat ${id}`, color: '#123456' }] as const).concat([[20, { id: 20, name: 'Salary', color: '#00aa00' }]]),
)
let n = 0
const tx = (kind: 'expense' | 'income', categoryId: number, amountMinor: number, date = '2026-12-05'): Transaction =>
  ({ id: ++n, kind, categoryId, amountMinor, currency: 'INR', merchant: '', note: '', date, paymentMethod: '', source: 'manual', createdAt: 0 }) as Transaction

const balance = (f: ReturnType<typeof buildCashFlow>) => {
  const into = (id: string) => f.links.filter((l) => l.target === id).reduce((s, l) => s + l.value, 0)
  const out = (id: string) => f.links.filter((l) => l.source === id).reduce((s, l) => s + l.value, 0)
  return [into(HUB), out(HUB)]
}

describe('room', () => {
  it('gives every outcome room to be seen, while the amounts stay the real ones and the bands balance', () => {
    const f = buildCashFlow([tx('expense', 1, 12000), tx('expense', 2, 230), tx('expense', 3, 450)], [tx('income', 20, 80000)], cats, '2026-12')
    const small = f.links.find((l) => l.target === 'out:2')!
    const big = f.links.find((l) => l.target === 'out:1')!
    expect(small.value).toBe(230)
    expect(small.weight).toBeGreaterThan(small.value)
    expect(big.weight).toBe(big.value)
    const w = (pred: (l: (typeof f.links)[number]) => boolean) => f.links.filter(pred).reduce((s, l) => s + l.weight, 0)
    expect(w((l) => l.target === HUB)).toBeCloseTo(w((l) => l.source === HUB), 6)
    expect(w((l) => l.target === SPENT)).toBeCloseTo(w((l) => l.source === SPENT), 6)
  })
})

describe('shortName', () => {
  it('keeps a short name, and cuts a long one to its first part', () => {
    expect(shortName('Groceries')).toBe('Groceries')
    expect(shortName('Entertainment & Travel')).toBe('Entertainment')
    expect(shortName('Rent & Housing')).toBe('Rent')
    expect(shortName('Food & Dining')).toBe('Food')
    expect(shortName('Averyveryverylongsinglename')).toBe('Averyveryverylongsinglename')
  })
})

describe('buildCashFlow', () => {
  it('splits income into spending by category and what was saved', () => {
    const f = buildCashFlow([tx('expense', 1, 30000), tx('expense', 2, 10000)], [tx('income', 20, 100000)], cats, '2026-12')
    expect(f.receivedMinor).toBe(100000)
    expect(f.spentMinor).toBe(40000)
    expect(f.savedMinor).toBe(60000)
    expect(f.ratePct).toBe(60)
    expect(f.links.find((l) => l.target === SAVED)?.value).toBe(60000)
    const [a, b] = balance(f)
    expect(a).toBe(b)
  })
  it('draws the shortfall as earlier money, so both sides balance', () => {
    const f = buildCashFlow([tx('expense', 1, 70000)], [tx('income', 20, 50000)], cats, '2026-12')
    expect(f.savedMinor).toBe(0)
    expect(f.shortfallMinor).toBe(20000)
    expect(f.links.find((l) => l.source === EARLIER)?.value).toBe(20000)
    expect(f.links.some((l) => l.target === SAVED)).toBe(false)
    const [a, b] = balance(f)
    expect(a).toBe(b)
    expect(f.ratePct).toBe(-40)
  })
  it('folds the small categories into Other spending, but never an Other of one', () => {
    const exp = [1, 2, 3, 4, 5, 6, 7, 8].map((c) => tx('expense', c, 1000 * (10 - c)))
    const f = buildCashFlow(exp, [tx('income', 20, 100000)], cats, '2026-12')
    expect(f.nodes.filter((x) => x.id.startsWith('out:')).length).toBe(7)
    expect(f.nodes.some((x) => x.label === 'Other spending')).toBe(true)
    const seven = buildCashFlow(exp.slice(0, 7), [tx('income', 20, 100000)], cats, '2026-12')
    expect(seven.nodes.some((x) => x.label === 'Other spending')).toBe(false)
    expect(seven.nodes.filter((x) => x.id.startsWith('out:')).length).toBe(7)
  })
  it('can draw a whole year', () => {
    const f = buildCashFlow([tx('expense', 1, 500, '2026-03-02'), tx('expense', 2, 700, '2026-11-02'), tx('expense', 3, 900, '2025-12-31')], [tx('income', 20, 5000, '2026-01-01')], cats, '2026')
    expect(f.spentMinor).toBe(1200)
    expect(f.receivedMinor).toBe(5000)
  })
  it('counts only the chosen month, and gives nothing to draw for an empty one', () => {
    const f = buildCashFlow([tx('expense', 1, 500, '2026-11-30')], [tx('income', 20, 900, '2026-11-01')], cats, '2026-12')
    expect(f.links).toEqual([])
    expect(f.ratePct).toBeNull()
  })
  it('draws spending with nothing received too', () => {
    const f = buildCashFlow([tx('expense', 1, 500)], [], cats, '2026-12')
    expect(f.links.length).toBe(3) // earlier money into the hub, the hub to Spent, Spent to the category
    expect(f.links.find((l) => l.target === SPENT)?.value).toBe(500)
    expect(f.shortfallMinor).toBe(500)
  })
})

describe('buildYearFlow', () => {
  const year = [
    tx('income', 20, 100000, '2026-01-01'),
    tx('expense', 1, 30000, '2026-01-10'),
    tx('income', 20, 100000, '2026-02-01'),
    tx('expense', 2, 130000, '2026-02-10'), // spends more than came in
    tx('expense', 1, 500, '2025-12-31'), // another year: left out
  ]
  it('draws each month into what it covered and what it kept', () => {
    const f = buildYearFlow(year.filter((t) => t.kind === 'expense'), year.filter((t) => t.kind === 'income'), cats, '2026', 12)
    expect(f.months.map((m) => m.name)).toEqual(['Jan', 'Feb'])
    expect(f.months[0].savedMinor).toBe(70000)
    expect(f.months[1].savedMinor).toBe(0)
    expect(f.savedMinor).toBe(70000)
    expect(f.shortfallMinor).toBe(30000)
    expect(f.spentMinor).toBe(160000)
    expect(f.links.find((l) => l.source === 'm:2026-01' && l.target === SAVED)?.value).toBe(70000)
    expect(f.links.find((l) => l.source === EARLIER)?.value).toBe(30000)
  })
  it('keeps the bands balanced at Spent, and the real amounts untouched', () => {
    const f = buildYearFlow(year.filter((t) => t.kind === 'expense'), year.filter((t) => t.kind === 'income'), cats, '2026', 12)
    const w = (pred: (l: (typeof f.links)[number]) => boolean) => f.links.filter(pred).reduce((s, l) => s + l.weight, 0)
    expect(w((l) => l.target === SPENT)).toBeCloseTo(w((l) => l.source === SPENT), 6)
    expect(f.links.filter((l) => l.target === SPENT).reduce((s, l) => s + l.value, 0)).toBe(f.spentMinor)
  })
  it('stops at the last month asked for, and has nothing for a year with nothing', () => {
    const f = buildYearFlow(year.filter((t) => t.kind === 'expense'), year.filter((t) => t.kind === 'income'), cats, '2026', 1)
    expect(f.months.map((m) => m.name)).toEqual(['Jan'])
    expect(buildYearFlow([], [], cats, '2030').links).toEqual([])
  })
})
