// @vitest-environment jsdom
import '../test/dom'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useLedger } from '../data/useLedger'
import { localDateString } from '../db/money'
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
const tx = (kind: 'expense' | 'income', amount: number, date: string, merchant = kind === 'income' ? 'Employer' : 'Shop') =>
  db.transactions.add({
    kind, amountMinor: amount * 100, currency: 'INR', categoryId: 1, merchant, note: '', date,
    paymentMethod: '', source: 'manual', createdAt: Date.now() + ++seq,
  } as never)

async function seed() {
  await tx('income', 10_000, `${lastMonth}-01`)
  await tx('expense', 4_000, `${lastMonth}-05`, 'Old shop')
  await tx('income', 2_000, localDateString(new Date()))
  await tx('expense', 1_500, localDateString(new Date()), 'New shop')
}
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-month-row]'))
const row = (month: string) => document.querySelector(`[data-month-row="${month}"]`) as HTMLElement
const stat = (month: string, key: string) => row(month).querySelector(`[data-stat="${key}"]`)!.textContent!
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

  it('says for each month what was spent, what it started with, what came in and what is left', async () => {
    await seed()
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    expect(row(thisMonth).textContent).toContain('₹1,500')
    expect(stat(thisMonth, 'carried')).toContain('₹6,000')
    expect(stat(thisMonth, 'received')).toContain('₹2,000')
    expect(stat(thisMonth, 'left')).toContain('₹6,500')
    expect(stat(thisMonth, 'left')).toContain('Left so far')

    expect(row(lastMonth).textContent).toContain('₹4,000')
    expect(stat(lastMonth, 'carried')).toContain('₹0')
    expect(stat(lastMonth, 'received')).toContain('₹10,000')
    expect(stat(lastMonth, 'left')).toContain('₹6,000')
    expect(stat(lastMonth, 'left')).not.toContain('so far')
  })

  it('says how far over a month went, in red, when it spent more than it had', async () => {
    await tx('income', 1_000, `${lastMonth}-01`)
    await tx('expense', 1_800, `${lastMonth}-05`, 'Big buy')
    const user = userEvent.setup()
    mount()
    await user.click(await month())
    expect(stat(lastMonth, 'over')).toContain('₹800')
    expect(row(lastMonth).querySelector('[data-stat="left"]')).toBeNull()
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
    expect(stat(lastMonth, 'count')).toContain('1')
    expect(row(lastMonth).textContent).toContain('₹4,000')
    expect(row(lastMonth).querySelector('[data-stat="carried"]')).toBeNull()
    expect(row(lastMonth).querySelector('[data-stat="left"]')).toBeNull()
  })

  it('is not offered when there is nothing logged', async () => {
    mount()
    await screen.findByText('Nothing here yet. Type something like “450 lunch at Cafe” in the bar below.')
    expect(screen.queryByRole('radio', { name: 'Month' })).toBeNull()
  })
})
