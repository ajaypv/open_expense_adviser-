import Dexie, { type EntityTable } from 'dexie'
import type { CardStyle } from './cardStyles'
import { DEFAULT_CATEGORIES, INCOME_CATEGORY, SALARY_CATEGORY, isSalaryName, separateCategoryFor } from './defaultCategories'

/** Where a transaction was added. Coordinates are rounded to 4 decimals (about 11 m). */
export interface Place {
  lat: number
  lon: number
  /** Accuracy radius reported by the device, in metres. */
  accuracyM: number
}

/**
 * What is kept about a transaction that was logged from a notification (source 'auto'). Only fields read from it: none of the
 * notification's own words are kept. `ref` and `last4` are there so the same payment seen by two apps is logged once.
 */
export interface AutoMeta {
  /** The Android package of the app whose notification it was. */
  app: string
  /** When the notification was posted. */
  at: number
  /** The bank's or UPI's reference number, when the notification had one. */
  ref?: string
  /** The last four digits of the account or card, when the notification had them. */
  last4?: string
  /** An entry typed by hand has the same amount a little earlier, so this may be the same payment. */
  maybeRepeat?: boolean
  /** The person looked at it and kept or changed it, so it no longer says "Auto". */
  checked?: boolean
}

/** Amounts are stored as integer minor units (e.g. paise/cents) to avoid float drift. */
export interface Transaction {
  id: number
  /**
   * 'expense' is money sent; 'income' is money received; 'transfer' moves money between two of the
   * user's own accounts and counts as neither. The amount is always positive.
   */
  kind: 'expense' | 'income' | 'transfer'
  amountMinor: number
  currency: string
  categoryId: number
  merchant: string
  note: string
  /** Local calendar date, YYYY-MM-DD. */
  date: string
  paymentMethod: string
  source: 'manual' | 'chat' | 'import' | 'recurring' | 'auto'
  createdAt: number
  /** Set on entries logged from a notification (source 'auto'). */
  auto?: AutoMeta
  /** Only set when the user turned location recording on; never sent anywhere. */
  location?: Place
  /** Which account it belongs to (the source of a transfer). Missing means the first account. */
  accountId?: number
  /** The receiving account of a transfer. */
  toAccountId?: number
  /** Set when moved to the trash. Trashed rows stay for 30 days, then are purged. */
  deletedAt?: number
  /** Set when the money was sent to a person (the merchant is then their name). */
  personId?: number
  /** For money sent to a person: 'sent' until they have it, then 'received'. */
  delivery?: 'sent' | 'received'
  /** When it was marked received. */
  receivedAt?: number
}

/** Someone you send money to. Kept on this device only; the phone's contacts are never read in the background. */
export interface Person {
  id: number
  name: string
  /** Only when picked from the phone's contacts. */
  phone?: string
  createdAt: number
}

/** A place money is kept: cash, a bank account, a card. */
export interface Account {
  id: number
  name: string
  /** What it held before any logged transaction. null until the user says. */
  openingMinor: number | null
  archived?: boolean
  /**
   * 'credit' for a credit card: what is spent on it is owed, not gone, until the bill is paid, so it is kept out of the cash balance
   * and its "balance" is minus what is owed. Missing for cash, bank and the rest.
   */
  type?: 'credit'
  /** A card's credit limit. */
  creditLimitMinor?: number
  /** The day of the month (1 to 28) a card's statement closes. */
  statementDay?: number
  /** The day of the month (1 to 28) a card's bill falls due. */
  dueDay?: number
  /** How the card is drawn. Missing means the look it is given by its number. */
  cardStyle?: CardStyle
}

/** A transaction that repeats, such as rent or a subscription. */
/** What a regular payment is, so a loan EMI and a UPI AutoPay can be told apart and summed up. */
export type RecurringTag = 'loan' | 'autopay' | 'subscription' | 'bill' | 'income' | 'other'

export interface Recurring {
  id: number
  kind: 'expense' | 'income'
  amountMinor: number
  currency: string
  categoryId: number
  merchant: string
  note: string
  paymentMethod: string
  accountId?: number
  frequency: 'weekly' | 'monthly'
  /** Date (YYYY-MM-DD) the next occurrence is due. */
  nextDue: string
  /**
   * The day of the month a monthly rule keeps to. A rule for the 31st moves to the 28th in February but
   * comes back to the 31st in March; without this it would stay on the 28th for good. Rules made before
   * this existed take the day from their due date.
   */
  anchorDay?: number
  /** The kind of payment. Rules made before this existed have none. */
  tag?: RecurringTag
  active: boolean
}

/**
 * Something the user is saving for: a purchase or an event. The saved amount is tracked here by hand
 * and is separate from transactions, so setting money aside never changes a balance or a total.
 */
export interface Goal {
  id: number
  name: string
  /** What it costs, in the main currency. */
  targetMinor: number
  /** Set aside so far. */
  savedMinor: number
  /** Optional date (YYYY-MM-DD) to have it by. */
  dueDate?: string
  createdAt: number
}

export interface Category {
  id: number
  name: string
  color: string
}

export interface Budget {
  id: number
  /** null = overall monthly budget. */
  categoryId: number | null
  monthlyLimitMinor: number
  currency: string
}

export interface Setting {
  key: string
  value: unknown
}

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  createdAt: number
}

export const db = new Dexie('expense-tracker') as Dexie & {
  transactions: EntityTable<Transaction, 'id'>
  categories: EntityTable<Category, 'id'>
  budgets: EntityTable<Budget, 'id'>
  settings: EntityTable<Setting, 'key'>
  chat: EntityTable<ChatMessage, 'id'>
  accounts: EntityTable<Account, 'id'>
  recurring: EntityTable<Recurring, 'id'>
  goals: EntityTable<Goal, 'id'>
  people: EntityTable<Person, 'id'>
}

db.version(1).stores({
  transactions: '++id, date, categoryId, merchant, createdAt',
  categories: '++id, &name',
  budgets: '++id, categoryId',
  settings: 'key',
  chat: '++id, createdAt',
})

// v2: categories are capped at the 8-hue palette plus a gray "Other", with theme-aware colors.
// Existing v1 databases are migrated in place so no transaction loses its category.
db.version(2)
  .stores({})
  .upgrade(async (tx) => {
    const cats = tx.table('categories')
    const txns = tx.table('transactions')
    await cats.where('name').equals('Rent').modify({ name: 'Rent & Housing' })
    await cats.where('name').equals('Entertainment').modify({ name: 'Entertainment & Travel' })
    const travel = await cats.where('name').equals('Travel').first()
    const fun = await cats.where('name').equals('Entertainment & Travel').first()
    if (travel && fun) {
      await txns.where('categoryId').equals(travel.id).modify({ categoryId: fun.id })
      await cats.delete(travel.id)
    }
    for (const c of DEFAULT_CATEGORIES) {
      await cats.where('name').equals(c.name).modify({ color: c.color })
    }
  })

// v3: money received. Every existing transaction is an expense, and the "Income" category is added.
db.version(3)
  .stores({})
  .upgrade(async (tx) => {
    await tx
      .table('transactions')
      .toCollection()
      .modify((t: { kind?: string }) => {
        if (!t.kind) t.kind = 'expense'
      })
    const cats = tx.table('categories')
    if (!(await cats.where('name').equals(INCOME_CATEGORY).first())) {
      await cats.add({ name: INCOME_CATEGORY, color: 'var(--ink-2)' })
    }
  })

// v4: accounts, recurring transactions, trash and transfers. The old single "opening balance"
// becomes the opening balance of a first account, so no existing estimate changes.
db.version(4)
  .stores({ accounts: '++id', recurring: '++id, nextDue' })
  .upgrade(async (tx) => {
    const settings = tx.table('settings')
    const opening = (await settings.get('openingBalance'))?.value
    await tx.table('accounts').add({ name: 'Main', openingMinor: typeof opening === 'number' ? opening : null })
    await settings.delete('openingBalance')
  })

// v5: goals. A new table only, so nothing existing needs migrating.
db.version(5).stores({ goals: '++id' })

// v6: people you send money to. A new table only, so nothing existing needs migrating.
db.version(6).stores({ people: '++id, name' })

// v7: EMI and Recharge are categories of their own, so they stop being counted under Bills & Utilities. Added only when missing; nothing
// already filed is moved, so every total stays as it was until the person files a payment there.
db.version(7)
  .stores({})
  .upgrade(async (tx) => {
    const cats = tx.table('categories')
    for (const c of DEFAULT_CATEGORIES) {
      if (c.name !== 'EMI' && c.name !== 'Recharge') continue
      if (!(await cats.where('name').equals(c.name).first())) await cats.add({ name: c.name, color: c.color })
    }
  })

// v8: Credit Card joins EMI and Recharge as a category of its own, and what was already filed under Bills & Utilities whose name says it is an
// EMI, a recharge or a card bill moves to the category it belongs in. A payment the person put anywhere else is left where it is.
db.version(8)
  .stores({})
  .upgrade(async (tx) => {
    const cats = tx.table('categories')
    for (const c of DEFAULT_CATEGORIES) {
      if (c.name !== 'EMI' && c.name !== 'Recharge' && c.name !== 'Credit Card') continue
      if (!(await cats.where('name').equals(c.name).first())) await cats.add({ name: c.name, color: c.color })
    }
    const bills = await cats.where('name').equals('Bills & Utilities').first()
    if (!bills) return
    const target = new Map<string, number>()
    for (const name of ['EMI', 'Recharge', 'Credit Card']) {
      const row = await cats.where('name').equals(name).first()
      if (row) target.set(name, row.id)
    }
    await tx
      .table('transactions')
      .where('categoryId')
      .equals(bills.id)
      .modify((t: { merchant?: string; categoryId: number }) => {
        const to = separateCategoryFor(t.merchant ?? '')
        const id = to ? target.get(to) : undefined
        if (id !== undefined) t.categoryId = id
      })
  })

// v9: People is a category for money sent to people. It is added when missing, and what was sent to a saved person and filed under Other
// moves to it. Anything the person put in another category is left there.
db.version(9)
  .stores({})
  .upgrade(async (tx) => {
    const cats = tx.table('categories')
    let people = await cats.where('name').equals('People').first()
    if (!people) {
      const color = DEFAULT_CATEGORIES.find((c) => c.name === 'People')!.color
      people = { id: (await cats.add({ name: 'People', color })) as number }
    }
    const other = await cats.where('name').equals('Other').first()
    if (!other) return
    await tx
      .table('transactions')
      .where('categoryId')
      .equals(other.id)
      .modify((t: { personId?: number; categoryId: number }) => {
        if (t.personId !== undefined) t.categoryId = people.id
      })
  })

// v10: Salary is a category for the salary that comes in, apart from other money in. It is added when missing, and money already received
// under Income whose name says it is a salary moves to it. Anything else is left where it is.
db.version(10)
  .stores({})
  .upgrade(async (tx) => {
    const cats = tx.table('categories')
    let salary = await cats.where('name').equals(SALARY_CATEGORY).first()
    if (!salary) {
      const color = DEFAULT_CATEGORIES.find((c) => c.name === SALARY_CATEGORY)!.color
      salary = { id: (await cats.add({ name: SALARY_CATEGORY, color })) as number }
    }
    const income = await cats.where('name').equals(INCOME_CATEGORY).first()
    if (!income) return
    await tx
      .table('transactions')
      .where('categoryId')
      .equals(income.id)
      .modify((t: { kind?: string; merchant?: string; categoryId: number }) => {
        if (t.kind === 'income' && isSalaryName(t.merchant)) t.categoryId = salary.id
      })
  })

db.on('populate', (tx) => {
  void tx.table('categories').bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })))
  void tx.table('accounts').add({ name: 'Main', openingMinor: null })
})
