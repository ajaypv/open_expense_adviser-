import { formatMoney } from '../db/money'
import type { Category, Transaction } from '../db/schema'
import { guessCategoryName } from '../ingest/localParser'
import { learnedCategoryId } from '../ingest/learn'

/** What to preselect for a payment waiting for review, and why, in words the person can check against their own habits. */
export interface CategorySuggestion {
  categoryId: number
  reason: string
  /** The reason rests on what the person did before, not on a guess: worth saying; a guess is not. */
  known: boolean
}

const key = (s: string) => s.trim().toLowerCase()
const times = (n: number) => (n === 1 ? 'once' : `${n} times`)

/** The most common category among entries, with how many agreed and out of how many. */
function topCategory(entries: Transaction[]): { categoryId: number; count: number; of: number } | null {
  const by = new Map<number, number>()
  for (const t of entries) by.set(t.categoryId, (by.get(t.categoryId) ?? 0) + 1)
  let best: { categoryId: number; count: number } | null = null
  for (const [categoryId, count] of by) if (!best || count > best.count) best = { categoryId, count }
  return best ? { ...best, of: entries.length } : null
}

/**
 * In order of how much it knows: what the person did with this very name before; what they did with names like it (src/ingest/learn.ts);
 * the best guess from the words in the name; for a payee the message did not name, what the same amount was before; and last, Other.
 * `history` is the person's own past entries (money out only matters here).
 */
export function suggestCategory(
  item: { merchant: string; merchantKnown: boolean; amountMinor: number; currency: string },
  history: Transaction[],
  categories: Category[],
): CategorySuggestion {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const idOf = (name: string) => categories.find((c) => c.name === name)?.id
  const other = idOf('Other') ?? categories[0]?.id ?? 0
  const spent = history.filter((t) => t.kind === 'expense' && t.deletedAt === undefined && byId.has(t.categoryId))

  if (item.merchantKnown) {
    const same = spent.filter((t) => key(t.merchant) === key(item.merchant))
    const top = topCategory(same)
    if (top) {
      const name = byId.get(top.categoryId)!.name
      return { categoryId: top.categoryId, reason: top.of === 1 ? `Last time you paid ${item.merchant}, you filed it under ${name}.` : `You filed ${item.merchant} under ${name} ${times(top.count)} of ${top.of}.`, known: true }
    }
    const learned = learnedCategoryId(item.merchant, spent, byId)
    if (learned !== null) return { categoryId: learned, reason: `Names like ${item.merchant} were filed under ${byId.get(learned)!.name} before.`, known: true }
    const guess = guessCategoryName(item.merchant)
    const guessId = idOf(guess)
    if (guessId !== undefined && guess !== 'Other') return { categoryId: guessId, reason: `A good guess from the name. Change it once and it will remember.`, known: false }
  } else {
    // The bank did not name who was paid. The same amount is a fair hint only when it was nearly always the same thing (a ₹20 tea).
    const same = spent.filter((t) => t.amountMinor === item.amountMinor && t.currency === item.currency && byId.get(t.categoryId)?.name !== 'Other')
    const top = topCategory(same)
    if (top && top.of >= 2 && top.count / top.of >= 0.7) {
      return { categoryId: top.categoryId, reason: `${formatMoney(item.amountMinor, item.currency)} was ${byId.get(top.categoryId)!.name} ${times(top.count)} before.`, known: true }
    }
  }
  return { categoryId: other, reason: item.merchantKnown ? 'Nothing to go on yet. Pick one and it will remember.' : 'The message does not say who was paid. Pick what it was and it will remember.', known: false }
}

/** The categories in the order to show them: the suggested one, then the person's most used, then the rest as they are. */
export function rankCategories(history: Transaction[], categories: Category[], suggestedId: number): Category[] {
  const used = new Map<number, number>()
  for (const t of history) if (t.kind === 'expense' && t.deletedAt === undefined) used.set(t.categoryId, (used.get(t.categoryId) ?? 0) + 1)
  const money = categories.filter((c) => c.name !== 'Income' && c.name !== 'Salary')
  const rest = money.filter((c) => c.id !== suggestedId).sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0))
  const first = money.find((c) => c.id === suggestedId)
  return first ? [first, ...rest] : rest
}
