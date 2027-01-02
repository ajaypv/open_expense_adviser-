import { db } from '../db/schema'
import { localDateString } from '../db/money'
import { APP_VERSION } from '../pwa/version'
import { isNativeApp } from '../native/platform'

const DEMO_KEY = 'financeDemoSeeded'
const DEMO_VERSION = 'v1'

/**
 * `?financedemo` in a desktop browser opens Finance directly and seeds realistic sample data
 * (recurring bills, last month's paid bills, spending, income, budget, credit card and a goal).
 * Development only: production builds and Android never enable this.
 */
export const FINANCE_DEMO =
  import.meta.env.DEV &&
  !isNativeApp() &&
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).has('financedemo')

function dayKey(year: number, monthIndex: number, day: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  return localDateString(new Date(year, monthIndex, Math.min(Math.max(1, day), lastDay)))
}

export async function seedFinanceDemo(): Promise<void> {
  if (!FINANCE_DEMO) return

  await db.open()
  const already = await db.settings.get(DEMO_KEY)
  if (already?.value === DEMO_VERSION) return

  const cats = await db.categories.toArray()
  const catId = (name: string) => cats.find((c) => c.name === name)?.id ?? cats[0]?.id ?? 1

  const accounts = await db.accounts.toArray()
  const mainAccount = accounts.find((a) => a.type !== 'credit')
  let mainId = mainAccount?.id
  if (mainId === undefined) {
    mainId = (await db.accounts.add({ name: 'Main', openingMinor: 14_500_000 })) as number
  } else if (mainAccount?.openingMinor === null || mainAccount?.openingMinor === undefined) {
    await db.accounts.update(mainId, { openingMinor: 14_500_000 })
  }

  let cardId = accounts.find((a) => a.type === 'credit')?.id
  if (cardId === undefined) {
    cardId = (await db.accounts.add({
      name: 'HDFC Millennia',
      openingMinor: 0,
      type: 'credit',
      creditLimitMinor: 20_000_000,
      statementDay: 28,
      dueDay: 18,
    })) as number
  }

  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const todayDay = now.getDate()
  const prevY = m === 0 ? y - 1 : y
  const prevM = m === 0 ? 11 : m - 1

  const hasBudget = (await db.budgets.toArray()).some((b) => b.categoryId === null)
  if (!hasBudget) {
    await db.budgets.add({ categoryId: null, monthlyLimitMinor: 6_000_000, currency: 'INR' })
  }

  const cur = (await db.settings.get('currency'))?.value
  if (!cur) await db.settings.put({ key: 'currency', value: 'INR' })

  const baseTs = now.getTime() - 40 * 86_400_000
  const tx = (
    offsetIdx: number,
    date: string,
    kind: 'expense' | 'income',
    amountRupees: number,
    category: string,
    merchant: string,
    source: 'manual' | 'recurring' = 'manual',
    paymentMethod = 'UPI',
    accountId = mainId,
  ) => ({
    kind,
    amountMinor: Math.round(amountRupees * 100),
    currency: 'INR',
    categoryId: catId(category),
    merchant,
    note: '',
    date,
    paymentMethod,
    source,
    accountId,
    createdAt: baseTs + offsetIdx * 60_000,
  })

  // Previous month: recurring bills already paid + salary + everyday spending.
  // Current month: realistic spending up through today.
  await db.transactions.bulkAdd([
    tx(1, dayKey(prevY, prevM, 1), 'expense', 18000, 'Rent & Housing', 'Rent', 'recurring', 'Bank transfer'),
    tx(2, dayKey(prevY, prevM, 12), 'expense', 799, 'Recharge', 'Phone', 'recurring', 'UPI AutoPay'),
    tx(3, dayKey(prevY, prevM, 19), 'expense', 1850, 'Bills & Utilities', 'Electricity', 'recurring', 'UPI'),
    tx(4, dayKey(prevY, prevM, 22), 'expense', 649, 'Entertainment & Travel', 'Netflix', 'recurring', 'Card', cardId),
    tx(5, dayKey(prevY, prevM, 26), 'expense', 1500, 'Health', 'Gym', 'recurring', 'UPI AutoPay'),
    tx(6, dayKey(prevY, prevM, 28), 'income', 85000, 'Salary', 'Salary', 'recurring', 'Bank transfer'),

    tx(7, dayKey(prevY, prevM, 4), 'expense', 2450, 'Groceries', 'DMart'),
    tx(8, dayKey(prevY, prevM, 8), 'expense', 680, 'Food & Dining', 'Third Wave Coffee'),
    tx(9, dayKey(prevY, prevM, 11), 'expense', 1240, 'Transport', 'Uber'),
    tx(10, dayKey(prevY, prevM, 15), 'expense', 4290, 'Shopping', 'Myntra', 'manual', 'Card', cardId),
    tx(11, dayKey(prevY, prevM, 18), 'expense', 1620, 'Food & Dining', 'Swiggy'),
    tx(12, dayKey(prevY, prevM, 23), 'expense', 3100, 'Groceries', 'Blinkit'),
    tx(13, dayKey(prevY, prevM, 25), 'expense', 950, 'Entertainment & Travel', 'BookMyShow', 'manual', 'Card', cardId),

    tx(20, dayKey(y, m, Math.max(1, todayDay - 2)), 'expense', 420, 'Food & Dining', 'Filter Coffee & Tiffin'),
    tx(21, dayKey(y, m, Math.max(1, todayDay - 1)), 'expense', 1890, 'Groceries', 'BigBasket'),
    tx(22, dayKey(y, m, todayDay), 'expense', 560, 'Transport', 'Metro & Auto'),
    tx(23, dayKey(y, m, todayDay), 'expense', 1490, 'Shopping', 'Amazon', 'manual', 'Card', cardId),
    tx(24, dayKey(y, m, todayDay), 'expense', 780, 'Food & Dining', 'Lunch at MTR'),
  ])

  // Active recurring rules due this month (powers the new "Coming up in <Month>" card).
  await db.recurring.bulkAdd([
    {
      kind: 'expense',
      amountMinor: 18000 * 100,
      currency: 'INR',
      categoryId: catId('Rent & Housing'),
      merchant: 'Rent',
      note: 'Monthly house rent',
      paymentMethod: 'Bank transfer',
      accountId: mainId,
      frequency: 'monthly',
      nextDue: dayKey(y, m, 2),
      anchorDay: 2,
      tag: 'bill',
      active: true,
    },
    {
      kind: 'expense',
      amountMinor: 799 * 100,
      currency: 'INR',
      categoryId: catId('Recharge'),
      merchant: 'Phone',
      note: 'Postpaid mobile plan',
      paymentMethod: 'UPI AutoPay',
      accountId: mainId,
      frequency: 'monthly',
      nextDue: dayKey(y, m, 12),
      anchorDay: 12,
      tag: 'bill',
      active: true,
    },
    {
      kind: 'expense',
      amountMinor: 1850 * 100,
      currency: 'INR',
      categoryId: catId('Bills & Utilities'),
      merchant: 'Electricity',
      note: 'Home power bill',
      paymentMethod: 'UPI',
      accountId: mainId,
      frequency: 'monthly',
      nextDue: dayKey(y, m, 19),
      anchorDay: 19,
      tag: 'bill',
      active: true,
    },
    {
      kind: 'expense',
      amountMinor: 649 * 100,
      currency: 'INR',
      categoryId: catId('Entertainment & Travel'),
      merchant: 'Netflix',
      note: 'Standard plan',
      paymentMethod: 'Card',
      accountId: cardId,
      frequency: 'monthly',
      nextDue: dayKey(y, m, 22),
      anchorDay: 22,
      tag: 'subscription',
      active: true,
    },
    {
      kind: 'expense',
      amountMinor: 1500 * 100,
      currency: 'INR',
      categoryId: catId('Health'),
      merchant: 'Gym',
      note: 'Monthly membership',
      paymentMethod: 'UPI AutoPay',
      accountId: mainId,
      frequency: 'monthly',
      nextDue: dayKey(y, m, 26),
      anchorDay: 26,
      tag: 'subscription',
      active: true,
    },
    {
      kind: 'income',
      amountMinor: 85000 * 100,
      currency: 'INR',
      categoryId: catId('Salary'),
      merchant: 'Salary',
      note: 'Monthly payroll',
      paymentMethod: 'Bank transfer',
      accountId: mainId,
      frequency: 'monthly',
      nextDue: dayKey(y, m, 28),
      anchorDay: 28,
      tag: 'income',
      active: true,
    },
  ])

  if ((await db.goals.count()) === 0) {
    await db.goals.add({
      name: 'Emergency Fund',
      targetMinor: 20_000_000,
      savedMinor: 9_500_000,
      createdAt: now.getTime(),
    })
  }

  // Skip first-run intro/welcome overlays so Home opens immediately.
  await db.settings.bulkPut([
    { key: 'introSeen', value: true },
    { key: 'onboarded', value: true },
    { key: 'lastSeenVersion', value: APP_VERSION },
    { key: DEMO_KEY, value: DEMO_VERSION },
  ])
}
