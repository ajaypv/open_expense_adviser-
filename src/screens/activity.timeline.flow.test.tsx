// @vitest-environment jsdom
import '../test/dom'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useLedger } from '../data/useLedger'
import { localDateString } from '../db/money'
import { categoryIdByName } from '../db/repo'
import { db } from '../db/schema'
import { monthLabel, shiftMonth } from '../insights/aggregates'
import { ToastProvider } from '../ui/toast'
import { Activity } from './Activity'

function Screen() {
  const ledger = useLedger()
  const [category, setCategory] = useState<number | null>(null)
  return <Activity ledger={ledger} today={new Date()} categoryFilter={category} onCategoryFilter={setCategory} initialRange={null} onEdit={() => {}} />
}
const mount = () =>
  render(
    <ToastProvider>
      <Screen />
    </ToastProvider>,
  )

const thisMonth = localDateString(new Date()).slice(0, 7)
const lastMonth = shiftMonth(thisMonth, -1)
const monthBefore = shiftMonth(thisMonth, -2)
let seq = 0
const tx = async (kind: 'expense' | 'income', amount: number, date: string, merchant: string, categoryId?: number) =>
  db.transactions.add({
    kind, amountMinor: amount * 100, currency: 'INR', categoryId: categoryId ?? (await categoryIdByName('Other')), merchant, note: '', date,
    paymentMethod: '', source: 'manual', createdAt: Date.now() + ++seq,
  } as never)

// Last month: Lunch ₹100 (5th), Dinner ₹250 (10th) and a ₹5,000 salary (10th), Snack ₹50 (20th): ₹400 spent. The month before: ₹400 on its own.
async function seed() {
  await tx('expense', 100, `${lastMonth}-05`, 'Lunch')
  await tx('expense', 250, `${lastMonth}-10`, 'Dinner')
  await tx('income', 5_000, `${lastMonth}-10`, 'Employer', await categoryIdByName('Salary'))
  await tx('expense', 50, `${lastMonth}-20`, 'Snack')
  await tx('expense', 400, `${monthBefore}-03`, 'Big shop')
}
const runs = () => Array.from(document.querySelectorAll('[data-run]')).map((e) => e.textContent)
const toggle = () => screen.findByRole('button', { name: 'Timeline' })
const heading = (m: string) => screen.getByRole('heading', { name: monthLabel(m) })

describe('Activity: the timeline', () => {
  it('is off to begin with: no totals on the rows, no month headings', async () => {
    await seed()
    mount()
    expect(await toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Lunch')).toBeInTheDocument()
    expect(runs()).toEqual([])
    expect(screen.queryByRole('heading', { name: monthLabel(lastMonth) })).toBeNull()
  })

  it('shows, on each purchase, what the month has added up to by then, the newest at the top with the whole month', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await toggle())
    expect(await toggle()).toHaveAttribute('aria-pressed', 'true')
    // Newest first: Snack ₹50 ends the month at ₹400, Dinner ₹250 had made it ₹350, Lunch ₹100 was the first; then the month before starts again.
    expect(runs()).toEqual(['₹400', '₹350', '₹100', '₹400'])
  })

  it('puts the month\'s total and what came in at the top of each month, which stays in view', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await toggle())
    const last = heading(lastMonth).parentElement!
    expect(last).toHaveTextContent('₹400')
    expect(last).toHaveTextContent('spent')
    expect(last).toHaveTextContent('+₹5,000 received')
    expect(last.className).toContain('sticky')
    const before = heading(monthBefore).parentElement!
    expect(before).toHaveTextContent('₹400')
    expect(before).not.toHaveTextContent('received')
  })

  it('has no figure on money received, and says the total in the row\'s spoken label', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await toggle())
    const salary = screen.getByRole('button', { name: /Edit received Employer/ })
    expect(salary.closest('li')!.querySelector('[data-run]')).toBeNull()
    expect(screen.getByRole('button', { name: /Edit spent Dinner.*₹350 spent in the month so far/ })).toBeInTheDocument()
  })

  it('adds up only what a search lets through', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await toggle())
    await user.type(screen.getByRole('searchbox', { name: /search/i }), 'Dinner')
    await vi.waitFor(() => expect(runs()).toEqual(['₹250']))
    expect(heading(lastMonth).parentElement).toHaveTextContent('₹250')
  })

  it('goes off again, and is not offered in the month view', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await toggle())
    await user.click(await toggle())
    expect(runs()).toEqual([])
    await user.click(screen.getByRole('radio', { name: 'Month' }))
    expect(screen.queryByRole('button', { name: 'Timeline' })).toBeNull()
    expect(within(screen.getByRole('list', { name: 'Months' })).getAllByRole('listitem').length).toBeGreaterThan(0)
  })
})
