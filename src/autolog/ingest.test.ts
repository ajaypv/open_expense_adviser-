import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutoTransaction } from './parser'
import { matchExisting } from './dedupe'
import type { Transaction } from '../db/schema'

const PHONEPE = 'com.phonepe.app'
const MESSAGES = 'com.google.android.apps.messaging'
const AT = new Date(2026, 11, 12, 14, 30).getTime()

beforeEach(async () => {
  await Dexie.delete('expense-tracker')
  vi.resetModules()
})

async function load() {
  const [{ db }, ingest] = await Promise.all([import('../db/schema'), import('./ingest')])
  await db.open()
  return { db, ...ingest }
}

const options = { income: false, learned: () => null }
const phonepe = (title: string, at = AT) => ({ packageName: PHONEPE, title, text: '', postedAt: at })
const bank = (text: string, at = AT) => ({ packageName: MESSAGES, title: 'VM-HDFCBK', text, postedAt: at })

describe('ingestNotifications', () => {
  it('logs a payment as an auto transaction with only its fields', async () => {
    const { db, ingestNotifications } = await load()
    const r = await ingestNotifications([phonepe('Paid ₹250 to Swiggy')], options)
    expect(r.added).toHaveLength(1)
    const rows = await db.transactions.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ source: 'auto', kind: 'expense', amountMinor: 25000, merchant: 'Swiggy', note: 'via PhonePe', date: '2026-12-12' })
    expect(rows[0].auto).toMatchObject({ app: PHONEPE, at: AT })
    expect(JSON.stringify(rows[0])).not.toContain('Paid ₹250')
    const category = await db.categories.get(rows[0].categoryId)
    expect(category?.name).toBe('Food & Dining')
  })

  it('ignores what is not a payment and logs nothing', async () => {
    const { db, ingestNotifications } = await load()
    const r = await ingestNotifications([bank('123456 is your OTP for Rs.500 at AMAZON'), phonepe('Win up to ₹500 cashback')], options)
    expect(r).toMatchObject({ added: [], ignored: 2 })
    expect(await db.transactions.count()).toBe(0)
  })

  it('logs money received only when asked to', async () => {
    const { db, ingestNotifications } = await load()
    const text = 'Rs 5,000.00 credited to your A/c XX7766 on 12-Dec-26 by UPI from RAVI KUMAR (UPI Ref 634512987657).'
    expect((await ingestNotifications([bank(text)], options)).ignored).toBe(1)
    expect(await db.transactions.count()).toBe(0)
    const r = await ingestNotifications([bank(text)], { ...options, income: true })
    expect(r.added).toHaveLength(1)
    expect((await db.transactions.toArray())[0]).toMatchObject({ kind: 'income', amountMinor: 500000 })
  })

  it('logs one entry when the bank and the payment app both announce a payment', async () => {
    const { db, ingestNotifications } = await load()
    const r = await ingestNotifications(
      [
        phonepe('Paid ₹250 to Swiggy', AT),
        bank('Sent Rs.250.00 From HDFC Bank A/C *1234 To SWIGGY On 12/12/26 Ref 634512987654', AT + 40_000),
      ],
      options,
    )
    expect(r.added).toHaveLength(1)
    expect(r.merged).toBe(1)
    const rows = await db.transactions.toArray()
    expect(rows).toHaveLength(1)
    // The second sighting adds what the first lacked.
    expect(rows[0].auto).toMatchObject({ last4: '1234', ref: '634512987654' })
  })

  it('keeps two equal payments from the same app (two teas)', async () => {
    const { db, ingestNotifications } = await load()
    await ingestNotifications([phonepe('Paid ₹20 to Tea Stall', AT), phonepe('Paid ₹20 to Tea Stall', AT + 120_000)], options)
    expect(await db.transactions.count()).toBe(2)
  })

  it('keeps two payments of the same amount to different references', async () => {
    const { db, ingestNotifications } = await load()
    await ingestNotifications(
      [bank('Sent Rs.250.00 From HDFC Bank A/C *1234 To A On 12/12/26 Ref 111111111111', AT), bank('Sent Rs.250.00 From HDFC Bank A/C *1234 To B On 12/12/26 Ref 222222222222', AT + 60_000)],
      options,
    )
    expect(await db.transactions.count()).toBe(2)
  })

  it('marks an entry typed by hand a moment before as a possible repeat, and still logs it', async () => {
    const { db, ingestNotifications } = await load()
    await db.transactions.add({
      kind: 'expense', amountMinor: 25000, currency: 'INR', categoryId: 1, merchant: 'Swiggy', note: '', date: '2026-12-12', paymentMethod: '', source: 'chat', createdAt: AT - 5 * 60_000,
    } as never)
    await ingestNotifications([phonepe('Paid ₹250 to Swiggy')], options)
    const auto = (await db.transactions.toArray()).find((t) => t.source === 'auto')
    expect(auto?.auto?.maybeRepeat).toBe(true)
  })

  it('uses the category chosen before for that name', async () => {
    const { db, ingestNotifications } = await load()
    const groceries = (await db.categories.toArray()).find((c) => c.name === 'Groceries')!
    await ingestNotifications([phonepe('Paid ₹250 to Swiggy')], { income: false, learned: () => groceries.id })
    expect((await db.transactions.toArray())[0].categoryId).toBe(groceries.id)
  })

  it('does nothing for an empty queue', async () => {
    const { ingestNotifications } = await load()
    expect(await ingestNotifications([], options)).toEqual({ added: [], merged: 0, ignored: 0, review: 0 })
  })
})

describe('matchExisting', () => {
  const incoming: AutoTransaction = {
    kind: 'expense', amountMinor: 25000, currency: 'INR', merchant: 'Swiggy', merchantKnown: true, date: '2026-12-12', paymentMethod: 'Online',
    category: 'Food & Dining', sender: MESSAGES, postedAt: AT,
  }
  const auto = (over: Partial<Transaction> = {}, meta: Partial<NonNullable<Transaction['auto']>> = {}): Transaction => ({
    id: 1, kind: 'expense', amountMinor: 25000, currency: 'INR', categoryId: 1, merchant: 'Swiggy', note: '', date: '2026-12-12', paymentMethod: '', source: 'auto',
    createdAt: AT, auto: { app: PHONEPE, at: AT - 60_000, ...meta }, ...over,
  })

  it('treats the same amount from another app a minute apart as the same payment', () => {
    expect(matchExisting(incoming, [auto()]).type).toBe('same')
  })
  it('does not, once they are far apart', () => {
    expect(matchExisting(incoming, [auto({}, { at: AT - 60 * 60_000 })]).type).toBe('new')
  })
  it('does not, for another amount, direction or currency', () => {
    expect(matchExisting(incoming, [auto({ amountMinor: 25100 })]).type).toBe('new')
    expect(matchExisting(incoming, [auto({ kind: 'income' })]).type).toBe('new')
    expect(matchExisting(incoming, [auto({ currency: 'USD' })]).type).toBe('new')
  })
  it('does not, for another account', () => {
    expect(matchExisting({ ...incoming, last4: '1111' }, [auto({}, { last4: '2222' })]).type).toBe('new')
  })
  it('treats an equal reference as the same payment, even days apart', () => {
    expect(matchExisting({ ...incoming, ref: 'R1234567890' }, [auto({}, { app: MESSAGES, ref: 'R1234567890', at: AT - 2 * 86_400_000 })]).type).toBe('same')
  })
  it('ignores trashed entries', () => {
    expect(matchExisting(incoming, [auto({ deletedAt: AT })]).type).toBe('new')
  })
})

describe('the reading log', () => {
  it('keeps the full message and what was made of it, only when asked to', async () => {
    const { db, ingestNotifications } = await load()
    const { getReadingLog } = await import('./readingLog')
    await ingestNotifications([phonepe('Paid ₹250 to Swiggy'), bank('123456 is your OTP for Rs.500 at AMAZON')], { ...options, keepLog: true })
    const log = await getReadingLog()
    expect(log).toHaveLength(2)
    const logged = log.find((e) => e.outcome === 'logged')!
    expect(logged).toMatchObject({ packageName: PHONEPE, title: 'Paid ₹250 to Swiggy', result: { amountMinor: 25000, merchant: 'Swiggy' } })
    expect(logged.result?.transactionId).toBeGreaterThan(0)
    expect(log.find((e) => e.outcome === 'ignored')).toMatchObject({ reason: 'code', text: '123456 is your OTP for Rs.500 at AMAZON' })
    await db.settings.delete('autoLogReadings')
    await ingestNotifications([phonepe('Paid ₹90 to Chai')], options)
    expect(await getReadingLog()).toHaveLength(0)
  })
})
