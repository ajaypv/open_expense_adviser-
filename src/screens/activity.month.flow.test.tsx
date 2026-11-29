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
let seq = 0
const tx = (kind: 'expense' | 'income', amount: number, date: string, merchant = kind === 'income' ? 'Employer' : 'Shop', categoryId = 1) =>
  db.transactions.add({
    kind, amountMinor: amount * 100, currency: 'INR', categoryId, merchant, note: '', date,
    paymentMethod: '', source: 'manual', createdAt: Date.now() + ++seq,
  } as never)

// Last month: a ₹10,000 salary and ₹4,000 spent, so ₹6,000 is left. This month: ₹2,000 of other money in (not a salary) and ₹1,500 spent.
async function seed() {
  await tx('income', 10_000, `${lastMonth}-01`, 'Employer', await categoryIdByName('Salary'))
  await tx('expense', 4_000, `${lastMonth}-05`, 'Old shop')
  await tx('income', 2_000, localDateString(new Date()), 'Refund', await categoryIdByName('Income'))
  await tx('expense', 1_500, localDateString(new Date()), 'New shop')
}
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-month-row]'))
const row = (month: string) => document.querySelector(`[data-month-row="${month}"]`) as HTMLElement
const line = (month: string, key: string) => row(month).querySelector(`[data-line="${key}"]`)?.textContent ?? null
const month = () => screen.findByRole('radio', { name: 'Month' })

describe('Activity: month view', () => {
  it('is one of two views beside each other, with the list of transactions the one it opens on', async () => {
    await seed()
    mount()
    const list = await screen.findByRole('radio', { name: 'Transactions' })
    expect(list).toBeChecked()
    expect(await month()).not.toBeChecked()
    expect(rows()).toHaveLength(0)
    // The list is as it always was: every transaction, and the quick dates.
    expect(screen.getByText('Old shop')).toBeInTheDocument()
    expect(screen.getByText('New shop')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Filter by date' })).toBeInTheDocument()
  })

  it('shows one row for each month, the latest first, in place of the transactions', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    expect(await month()).toBeChecked()
    expect(rows().map((r) => r.getAttribute('data-month-row'))).toEqual([thisMonth, lastMonth])
    expect(within(row(thisMonth)).getByText(monthLabel(thisMonth))).toBeInTheDocument()
    expect(within(row(thisMonth)).getByText('This month')).toBeInTheDocument()
    // No transactions are listed: each month stands for its own.
    expect(screen.queryByText('New shop')).toBeNull()
    expect(screen.queryByText('Old shop')).toBeNull()
  })

  it('tells each month as a sum: carried in, salary and other money in, what there was to spend, what was spent, and what carries on', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    // This month: ₹6,000 from last month and ₹2,000 of other money in (no salary yet) is ₹8,000 to spend; ₹1,500 spent leaves ₹6,500.
    expect(row(thisMonth).textContent).toContain('₹1,500')
    expect(line(thisMonth, 'carried')).toMatch(/Carried in from .*₹6,000/)
    expect(line(thisMonth, 'salary')).toBeNull()
    expect(line(thisMonth, 'other')).toContain('+₹2,000')
    expect(line(thisMonth, 'had')).toContain('₹8,000')
    expect(line(thisMonth, 'spent')).toContain('₹1,500')
    expect(line(thisMonth, 'left')).toMatch(/Left so far, carries on to .*₹6,500/)

    // Last month: nothing carried in, a ₹10,000 salary, ₹4,000 spent, ₹6,000 carries on.
    expect(row(lastMonth).textContent).toContain('₹4,000')
    expect(line(lastMonth, 'carried')).toBeNull()
    expect(line(lastMonth, 'salary')).toContain('+₹10,000')
    expect(line(lastMonth, 'other')).toBeNull()
    expect(line(lastMonth, 'had')).toContain('₹10,000')
    expect(line(lastMonth, 'left')).toMatch(/^Carries on to .*₹6,000$/)
  })

  it('keeps a salary apart from other money in, and counts both toward what there was to spend', async () => {
    await tx('income', 50_000, `${lastMonth}-01`, 'Employer', await categoryIdByName('Salary'))
    await tx('income', 5_000, `${lastMonth}-10`, 'Gift', await categoryIdByName('Income'))
    await tx('expense', 20_000, `${lastMonth}-12`, 'Rent')
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    expect(line(lastMonth, 'salary')).toContain('+₹50,000')
    expect(line(lastMonth, 'other')).toContain('+₹5,000')
    expect(line(lastMonth, 'had')).toContain('₹55,000')
    expect(line(lastMonth, 'left')).toContain('₹35,000')
  })

  it('says so when nothing is left to carry on', async () => {
    await tx('income', 1_000, `${lastMonth}-01`, 'Employer', await categoryIdByName('Salary'))
    await tx('expense', 1_000, `${lastMonth}-05`, 'All of it')
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    expect(line(lastMonth, 'left')).toContain('Nothing left to carry on')
  })

  it('says how far over a month went, in red, when it spent more than it had', async () => {
    await tx('income', 1_000, `${lastMonth}-01`)
    await tx('expense', 1_800, `${lastMonth}-05`, 'Big buy')
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    expect(line(lastMonth, 'over')).toContain('₹800')
    expect(line(lastMonth, 'left')).toBeNull()
    expect((row(lastMonth).querySelector('[data-bar]') as HTMLElement).style.background).toContain('--critical')
  })

  it('opens the transactions of a month when its row is tapped, on the list, narrowed to that month', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    await user.click(within(row(lastMonth)).getByRole('button'))
    expect(screen.getByRole('radio', { name: 'Transactions' })).toBeChecked()
    expect(rows()).toHaveLength(0)
    expect(screen.getByText('Old shop')).toBeInTheDocument()
    expect(screen.queryByText('New shop')).toBeNull()
    // Its dates are the dates chosen, and can be taken off like any others.
    await user.click(screen.getByRole('button', { name: new RegExp('^Remove .* filter$') }))
    expect(screen.getByText('New shop')).toBeInTheDocument()
  })

  it('leaves the quick dates and Select out while the months show, and brings the list back exactly as it was', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await screen.findByRole('button', { name: 'Last month' }))
    expect(screen.getByText('Old shop')).toBeInTheDocument()
    expect(screen.queryByText('New shop')).toBeNull()
    await user.click(await month())
    expect(screen.queryByRole('group', { name: 'Filter by date' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Select' })).toBeDisabled()
    // Every month, whatever the dates chosen before.
    expect(rows()).toHaveLength(2)
    await user.click(screen.getByRole('radio', { name: 'Transactions' }))
    expect(screen.getByRole('button', { name: 'Last month' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Old shop')).toBeInTheDocument()
    expect(screen.queryByText('New shop')).toBeNull()
  })

  it('counts only what matches a search, and then no longer says what a month carried in or has left', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    await user.type(screen.getByRole('searchbox', { name: /search/i }), 'Old shop')
    await vi.waitFor(() => expect(rows().map((r) => r.getAttribute('data-month-row'))).toEqual([lastMonth]))
    expect(line(lastMonth, 'count')).toContain('1')
    expect(row(lastMonth).textContent).toContain('₹4,000')
    expect(line(lastMonth, 'carried')).toBeNull()
    expect(line(lastMonth, 'had')).toBeNull()
    expect(line(lastMonth, 'left')).toBeNull()
  })

  it('is not offered when there is nothing logged', async () => {
    mount()
    await screen.findByText('Nothing here yet. Type something like “450 lunch at Cafe” in the bar below.')
    expect(screen.queryByRole('radio', { name: 'Month' })).toBeNull()
  })
})
