import type { Account } from '../db/schema'
import { defaultAccountId } from '../insights/accounts'
import { isCard } from '../insights/cards'

/** Words that say which account was used: "on", "by", "via", "with", "using", "from", "through". */
const PREPOSITIONS = new Set(['on', 'by', 'via', 'with', 'using', 'from', 'through', 'thru'])
/** Words in front of the name that are not part of it ("on my rupay card", "with the kotak"). */
const LEADING = new Set(['my', 'the', 'a'])
/** Words that are in nearly every account's name and say nothing about which one it is. */
const GENERIC = new Set(['card', 'account', 'bank', 'a/c', 'ac'])
/** What a person says for "my credit card" when they have only one. */
const CARD_WORDS = [['card'], ['credit', 'card'], ['cc'], ['credit']]
/** The longest account name, in words, that is looked for after a preposition. */
const MAX_WORDS = 5

const words = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

export interface PulledAccount {
  /** The text with the words that named the account taken out. */
  text: string
  /** The account that was named, or null when none was (or more than one fits). */
  accountId: number | null
}

/**
 * Finds "on rupay", "by hdfc 7723" or "with my credit card" in what was typed, and says which account that is. The words are taken
 * out of the text, so what is left reads as before ("zomato 450" from "zomato 450 on rupay"). Only a name after one of those little
 * words counts, and only when exactly one active account fits it: "hdfc" alone fits two accounts, so it is left for the line to
 * mean what it meant. "By card" or "on my credit card" is the card when there is just one.
 */
export function pullAccount(text: string, accounts: Account[]): PulledAccount {
  const active = accounts.filter((a) => !a.archived)
  if (active.length < 2) return { text, accountId: null }
  const cards = active.filter(isCard)
  const named = active.map((a) => ({ id: a.id, parts: words(a.name).filter((w) => !GENERIC.has(w)) }))

  // Each word of the text with where it starts and ends, so the ones that name the account can be cut out.
  const tokens = [...text.matchAll(/\S+/g)].map((m) => ({ raw: m[0], start: m.index!, end: m.index! + m[0].length, word: words(m[0]).join('') }))

  const fit = (phrase: string[]): number | null => {
    if (phrase.length === 0) return null
    const unique = (list: number[]) => (list.length === 1 ? list[0] : null)
    // "card" and the like mean the only credit card.
    if (CARD_WORDS.some((c) => c.length === phrase.length && c.every((w, i) => w === phrase[i]))) {
      if (cards.length === 1) return cards[0].id
    }
    const specific = phrase.filter((w) => !GENERIC.has(w))
    if (specific.length === 0) return null
    // Every word said is a word of the account's name; and the account's own words, if it has any besides the generic ones.
    const matches = named.filter((a) => specific.every((w) => a.parts.includes(w))).map((a) => a.id)
    return unique(matches)
  }

  for (let i = 0; i < tokens.length; i++) {
    if (!PREPOSITIONS.has(tokens[i].word)) continue
    let from = i + 1
    while (from < tokens.length && LEADING.has(tokens[from].word)) from++
    // The longest run of words after it that names one account.
    for (let to = Math.min(tokens.length, from + MAX_WORDS); to > from; to--) {
      const phrase = tokens.slice(from, to).map((t) => t.word).filter(Boolean)
      const id = fit(phrase)
      if (id === null) continue
      const cut = text.slice(0, tokens[i].start).trimEnd() + (to < tokens.length ? ' ' + text.slice(tokens[to].start) : '')
      return { text: cut.trim(), accountId: id }
    }
  }
  return { text, accountId: null }
}

/** The account a quick entry goes on when nothing says: the one learned for the name, else the first that is not archived. */
export const accountOrDefault = (id: number | null | undefined, accounts: Account[]): Account | undefined =>
  accounts.find((a) => a.id === (id ?? defaultAccountId(accounts)))
