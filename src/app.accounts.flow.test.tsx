// @vitest-environment jsdom
import './test/dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { reloadDisplay } from './data/display'
import { localDateString } from './db/money'
import { addCreditCard } from './db/repo'
import { db } from './db/schema'
import { APP_VERSION } from './pwa/version'
import { resetLockForTests } from './security/lock'

vi.mock('virtual:pwa-register', () => ({ registerSW: () => async () => {} }))

beforeEach(() => {
  reloadDisplay()
  resetLockForTests()
})

const tx = (over: Record<string, unknown> = {}) =>
  db.transactions.add({
    kind: 'expense', amountMinor: 45_000, currency: 'INR', categoryId: 1, merchant: 'Cafe', note: '', date: localDateString(),
    paymentMethod: '', source: 'manual', createdAt: Date.now() + Math.random(), ...over,
  } as never) as Promise<number>

/** A bank account (Main, the first), a second one (Kotak) and a credit card (HDFC Rupay). */
async function open(withCard = true) {
  await db.settings.bulkPut([
    { key: 'onboarded', value: true },
    { key: 'lastSeenVersion', value: APP_VERSION },
  ])
  const main = (await db.accounts.toArray()).find((a) => a.type === undefined)!
  const kotak = (await db.accounts.add({ name: 'Kotak', openingMinor: null } as never)) as number
  const card = withCard ? await addCreditCard('HDFC Rupay', { creditLimitMinor: 500_000 }, 0) : 0
  const user = userEvent.setup()
  render(<App />)
  return { user, main, kotak, card }
}
const bar = () => screen.findByLabelText('Add a transaction')
const log = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await bar(), `${text}{Enter}`)
const saved = async () => (await db.transactions.toArray()).filter((t) => t.source === 'chat')

describe('Logging from the bar: which account', () => {
  it('puts an entry on the account named in the line, and keeps those words out of the name', async () => {
    const { user, kotak } = await open()
    await log(user, 'bmtc 20 on kotak')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    const [entry] = await saved()
    expect(entry).toMatchObject({ amountMinor: 2_000, accountId: kotak })
    expect(entry.merchant.toLowerCase()).not.toContain('kotak')
    expect(await screen.findByText(/Added ₹20 .*, on Kotak/)).toBeInTheDocument()
  })

  it('takes "by card" as the credit card when there is one', async () => {
    const { user, card } = await open()
    await log(user, 'kfc 950 by card')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect((await saved())[0].accountId).toBe(card)
    expect(await screen.findByText(/, on HDFC Rupay/)).toBeInTheDocument()
  })

  it('leaves an entry on the first account when nothing says otherwise, and says so', async () => {
    const { user, main } = await open()
    await log(user, 'milk 30')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect((await saved())[0].accountId).toBeUndefined()
    expect(await screen.findByText(new RegExp(`, on ${main.name}`))).toBeInTheDocument()
  })

  it('learns the account you use for a name: after paying a name by card, it goes on the card by itself', async () => {
    const { user, card } = await open()
    await tx({ merchant: 'Zomato', amountMinor: 30_000, accountId: card })
    await tx({ merchant: 'Zomato', amountMinor: 25_000, accountId: card, date: '2026-11-01' })
    await log(user, 'zomato 100')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect((await saved())[0].accountId).toBe(card)
  })

  it('has a Paid with chip while typing, which holds the account chosen for what is typed next', async () => {
    const { user, card } = await open()
    await user.click(await bar())
    const chip = await screen.findByRole('button', { name: /^Paid with: chosen for you/ })
    await user.click(chip)
    const sheet = await screen.findByRole('dialog', { name: 'Paid with' })
    expect(within(sheet).getByRole('radio', { name: /Automatic/ })).toBeChecked()
    await user.click(within(sheet).getByRole('radio', { name: /HDFC Rupay/ }))
    expect(await screen.findByRole('button', { name: 'Paid with HDFC Rupay. Change' })).toBeInTheDocument()
    await log(user, 'kfc 950')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect((await saved())[0].accountId).toBe(card)
    // It stays chosen until it is changed.
    await log(user, 'tea 20')
    await waitFor(async () => expect(await saved()).toHaveLength(2))
    expect((await saved())[1].accountId).toBe(card)
  })

  it('has no chip, and says nothing of accounts, when there is only one', async () => {
    await db.settings.bulkPut([
      { key: 'onboarded', value: true },
      { key: 'lastSeenVersion', value: APP_VERSION },
    ])
    const user = userEvent.setup()
    render(<App />)
    await user.click(await bar())
    expect(screen.queryByRole('button', { name: /^Paid with/ })).toBeNull()
    await log(user, 'milk 30')
    expect(await screen.findByText(/Added ₹30 to/)).not.toHaveTextContent(/, on /)
  })

  it('can change the account after logging, from the pop-up that says where it went', async () => {
    const { user, kotak } = await open()
    await log(user, 'milk 30')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    await user.click(await screen.findByRole('button', { name: 'Account' }))
    const sheet = await screen.findByRole('dialog', { name: 'Paid from' })
    await user.click(within(sheet).getByRole('radio', { name: 'Kotak' }))
    await waitFor(async () => expect((await saved())[0].accountId).toBe(kotak))
  })
})

describe('Logging a card bill from the bar', () => {
  it('offers to make it a payment of the card, which moves money and is not spending', async () => {
    const { user, main, card } = await open()
    await log(user, 'cred 15000')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect((await saved())[0]).toMatchObject({ kind: 'expense', amountMinor: 1_500_000 })
    await user.click(await screen.findByRole('button', { name: 'Bill payment' }))
    await waitFor(async () => expect((await saved())[0].kind).toBe('transfer'))
    expect((await saved())[0]).toMatchObject({ kind: 'transfer', toAccountId: card, accountId: main.id, merchant: '' })
    expect(await screen.findByText(/Recorded as a payment of HDFC Rupay/)).toBeInTheDocument()
  })

  it('takes it back with Undo', async () => {
    const { user } = await open()
    await log(user, 'cred 15000')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    await user.click(await screen.findByRole('button', { name: 'Bill payment' }))
    await waitFor(async () => expect((await saved())[0].kind).toBe('transfer'))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect((await saved())[0].kind).toBe('expense'))
    expect((await saved())[0].toAccountId).toBeUndefined()
  })

  it('does not offer it when there is no credit card', async () => {
    const { user } = await open(false)
    await log(user, 'cred 15000')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Bill payment' })).toBeNull()
  })
})
