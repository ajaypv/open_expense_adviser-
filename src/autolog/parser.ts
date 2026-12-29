import { INCOME_CATEGORY, SALARY_CATEGORY, isSalaryName, type DefaultCategoryName } from '../db/defaultCategories'
import { localDateString } from '../db/money'
import { guessCategoryName } from '../ingest/localParser'
import type { Place } from '../db/schema'
import type { PaymentMethod } from '../ingest/keywords'
import { looksLikeBankSender, senderFor } from './senders'

/**
 * Auto-log: turns one notification (a bank's text, a UPI app's "Paid ₹250 to Swiggy") into a transaction, or says it is not one.
 *
 * It is plain functions on plain text, with no phone, no storage and no network, so it can be read top to bottom and tested with
 * examples (parser.test.ts). The rule it follows is the one the privacy page promises: when it is not sure that a notification is
 * a finished payment, it says nothing. A missed payment is a small annoyance; a made-up one is a wrong number in your records.
 *
 * Order of work: whose notification is it → is it clearly not a payment (a code, an offer, a failure, a reminder) → the amount
 * (never a balance) → money out or in → who, which account, which reference, which day → a guess at the category.
 */

/** What the Android side hands over for one notification. */
export interface NotificationInput {
  /** The Android package of the app that posted it. */
  packageName: string
  title: string
  text: string
  /** When it was posted (milliseconds since 1970). */
  postedAt: number
}

/** A transaction read from a notification. Nothing of the original words is kept in it. */
export interface AutoTransaction {
  kind: 'expense' | 'income'
  amountMinor: number
  /** A currency code: INR for ₹ and Rs, and others when the message names them. */
  currency: string
  /** Who it went to or came from; a plain label ("UPI payment", "Money received") when the message does not say. */
  merchant: string
  /** Whether `merchant` is a real name from the message, not a label. */
  merchantKnown: boolean
  /** The local day, YYYY-MM-DD. */
  date: string
  paymentMethod: PaymentMethod
  /** The last four digits of the account or card, when the message gives them. */
  last4?: string
  /** The bank's or UPI's reference number, when the message gives one. It lets two alerts about one payment be recognised. */
  ref?: string
  category: DefaultCategoryName
  /** The package of the app it came from. */
  sender: string
  /** When the notification was posted. */
  postedAt: number
}

/** Why a notification was not read as a transaction (shown by the "try a message" box, never stored). */
export type IgnoreReason =
  | 'unknown-app'
  | 'not-a-bank-message'
  | 'code'
  | 'failed-or-pending'
  | 'offer-or-reminder'
  | 'card-bill-payment'
  | 'no-amount'
  | 'balance-only'
  | 'no-bank-cue'
  | 'unclear-direction'

/** A payment the reader found but could not place (money out or in?), for the person to settle by hand. Nothing of the words is kept. */
export interface ReviewCandidate {
  amountMinor: number
  currency: string
  merchant: string
  merchantKnown: boolean
  date: string
  paymentMethod: PaymentMethod
  last4?: string
  ref?: string
  sender: string
  postedAt: number
  /** Where the phone was when the alert arrived, when it was taken. */
  place?: Place
}

export type Reading =
  | { transaction: AutoTransaction; ignored?: undefined; candidate?: undefined }
  | { transaction?: undefined; ignored: IgnoreReason; candidate?: ReviewCandidate }

/** The most one notification can be for, in rupees' minor units: ₹10 crore. Above that it is far more likely a misreading. */
const MAX_MINOR = 10_000_000_000

// ---- What is clearly not a payment ---------------------------------------------------------------------------------

/** A one-time code, or a message about one. Some of them mention an amount ("OTP 482913 for ₹500 at Amazon"). */
const CODE = /\b(?:otp|one[- ]?time (?:password|pin|code)|verification code|passcode|cvv|mpin|do not share|never share)\b/i

/** It did not happen, or has not happened yet. */
const FAILED_OR_PENDING =
  /\b(?:fail(?:ed|ure)?|initiated|declined|unsuccessful|rejected|could not|couldn'?t|unable to|not (?:been )?(?:processed|completed|successful)|pending|in progress|being processed|reversed|reversal|cancell?ed|insufficient|expired|timed? out|invalid)\b/i

/** An offer, a reminder, a request for money, a bill that is due, a payment that will happen later. */
const OFFER_OR_REMINDER =
  /\b(?:requests?(?:ed|ing)?\b.*\b(?:from you|you to pay|payment)|collect request|reminder|remind(?:s|ing)? you|overdue|upcoming|will be (?:debited|charged|deducted|auto-?debited)|scheduled|e-?mandate|autopay (?:will|is set|set ?up|registered)|offers?|up ?to|get up|pre-?approved|eligible|congratulations|apply now|(?:minimum|total) (?:amount )?due|(?:amount|payment|bill|emi) (?:is )?due|due (?:on|by|date)|last date|pay (?:now|before|by)|claim|assured|unlock|earn|bonus points|loyalty|t&c|tnc|valid (?:till|until|today)|get flat|flat (?:₹|rs)|bill (?:generated|is ready)|statement (?:for|of|is|generated|ready)|kyc|loan (?:offer|up ?to)|limit (?:increase|enhanced))\b/i

/** A payment made to a credit card: it shows up as "received" on the card's side and is already in the bank debit. */
const CARD_BILL_RECEIVED = /\b(?:payment|amount|amt)\b[^.]{0,40}\breceived\b[^.]{0,60}\b(?:towards|credit card|card (?:ending|no|number)|cc)\b|\breceived towards\b/i

// ---- Words for money out and in -------------------------------------------------------------------------------------

const DEBIT = /\b(?:debited|debit(?:ed)? alert|spent|paid|payment of|sent|withdrawn|withdrawal|purchase(?:d)?|transferred|transfer of|deducted|charged|used (?:at|for)|txn (?:of|for)|transaction (?:of|for))\b|\btxn\s+(?=rs\b|inr\b|₹)/i
const CREDIT = /\b(?:credited|credit of|received|deposited|refund(?:ed)?|cashback|(?:paid|sent|transferred) (?:you|to you)|has sent you|added to (?:your )?(?:a\/c|account|wallet))\b/i
/** "Ravi paid you ₹500": money in, though "paid" is also a debit word. */
const PAID_YOU = /\b(?:paid|sent|transferred)\s+(?:you|to you|me)\b|\bhas (?:paid|sent) you\b/i
/** "Payment successful": money out, said without a stronger word. Only trusted from a payment app or a bank's own app. */
const WEAK_DEBIT = /\bpayment\b[^.]{0,40}\b(?:successful(?:ly)?|done|completed|made)\b|\bsuccessful(?:ly)?\b[^.]{0,20}\bpayment\b/i

/** Something that says the message is about an account, a card or UPI. */
const BANK_CUE = /\b(?:a\/?c|acct?|account|card|upi|vpa|imps|neft|rtgs|atm|bank|wallet|ach|nach|ecs|pos)\b|\bx{1,}\d{3,4}\b|\*{1,}\d{3,4}/i

// ---- Amounts ---------------------------------------------------------------------------------------------------------

/** Symbols and codes a message may use, and the currency each means. */
const CURRENCIES: Record<string, string> = {
  '₹': 'INR', rs: 'INR', inr: 'INR', 'us$': 'USD', $: 'USD', usd: 'USD', '€': 'EUR', eur: 'EUR', '£': 'GBP', gbp: 'GBP', aed: 'AED', sgd: 'SGD',
}
const CUR = '(?:₹|\\brs\\.?|\\binr|\\bus\\$|\\$|\\busd|€|\\beur|£|\\bgbp|\\baed|\\bsgd)'
const NUM = '(\\d[\\d,]*(?:\\.\\d{1,2})?)'
const AMOUNT_BEFORE = new RegExp(`(${CUR})\\s*${NUM}`, 'gi')

/** The words just before a figure that make it a balance, a limit or a bill, not what was paid. */
const NOT_THE_PAYMENT = /\b(?:avl|avail(?:able)?|ledger|clear|closing|current|total|outstanding|min(?:imum)?)?\s*(?:bal(?:ance)?|lmt|limit|outstanding|due)\b[^\d]{0,16}$/i

interface Amount {
  minor: number
  currency: string
  index: number
  end: number
}

/**
 * Every figure with a currency in front of it (₹250, Rs.250, INR 250, USD 12.50), in the order written, balances and limits left out.
 * A figure with the currency after it ("250 INR") is not read: it is too easily a reference number followed by the real amount.
 */
function amountsIn(text: string): { paid: Amount[]; balances: number } {
  const found: Amount[] = []
  for (const m of text.matchAll(AMOUNT_BEFORE)) {
    found.push(toAmount(m[1], m[2], m.index ?? 0, (m.index ?? 0) + m[0].length))
  }
  // Some banks leave the currency out ("debited by 450.0"); that is read as rupees, but only when no figure has a currency.
  if (found.length === 0) {
    const bare = /\b(?:debited|credited|spent|withdrawn|deposited)\s+(?:by|for|of|with)\s+(\d[\d,]*(?:\.\d{1,2})?)/i.exec(text)
    if (bare) found.push(toAmount('inr', bare[1], bare.index + bare[0].length - bare[1].length, bare.index + bare[0].length))
  }
  found.sort((a, b) => a.index - b.index)
  let balances = 0
  const paid: Amount[] = []
  for (const a of found) {
    if (!Number.isFinite(a.minor) || a.minor <= 0 || a.minor > MAX_MINOR) continue
    // "Avl Bal Rs 12,000" is looked for in the words just before the figure.
    if (NOT_THE_PAYMENT.test(text.slice(Math.max(0, a.index - 32), a.index))) {
      balances++
      continue
    }
    // The same figure matched twice (before and after forms overlapping) counts once.
    if (paid.some((p) => p.index <= a.index && a.index < p.end)) continue
    paid.push(a)
  }
  return { paid, balances }
}

function toAmount(symbol: string, digits: string, index: number, end: number): Amount {
  const currency = CURRENCIES[symbol.toLowerCase().replace(/\.$/, '')] ?? 'INR'
  const value = Number(digits.replace(/,/g, ''))
  return { minor: Math.round(Number((value * 100).toPrecision(15))), currency, index, end }
}

// ---- Account, reference, day -------------------------------------------------------------------------------------------

const LAST4 = [
  /\b(?:a\/?c|acct?|account|card)(?:\s*(?:no|number|ending|ending with|num))?\.?\s*(?:[:\-]\s*)?(?:x+|\*+|\.{2,}|•+)?\s*(\d{4})\b/i,
  /\b(?:x{2,}|\*{2,}|•{2,})\s*(\d{4})\b/i,
  /\bending\s*(?:with\s*)?(\d{4})\b/i,
]

function last4In(text: string): string | undefined {
  for (const re of LAST4) {
    const m = re.exec(text)
    if (m) return m[1]
  }
  return undefined
}

const REF = [
  /\b(?:upi\s*)?(?:ref(?:erence)?(?:\s*(?:no|num|number|id))?|rrn|utr|txn\s*(?:id|no)|transaction\s*id)\.?\s*[:\-]?\s*([0-9A-Z]{9,22})\b/i,
  /\bUPI\/(?:[A-Z0-9]+\/)?(\d{9,})\b/i,
  /\bupi\s+(\d{12})\b/i,
]

function refIn(text: string): string | undefined {
  for (const re of REF) {
    const m = re.exec(text)
    // A reference has digits in it; this keeps "Ref Number" or a word from being taken as one.
    if (m && /\d{6}/.test(m[1])) return m[1].toUpperCase()
  }
  return undefined
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** A date written in the message ("12-12-25", "12/12/2025", "12-Dec-25", "12Dec25", "2025-12-12"), as a local day, or null. */
function dateIn(text: string): string | null {
  const iso = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/.exec(text)
  const numeric = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/.exec(text)
  const named = /\b(\d{1,2})[-\s/]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\s/,]*(\d{2}|\d{4})?\b/i.exec(text)
  let y: number, mo: number, d: number
  if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (numeric) [d, mo, y] = [Number(numeric[1]), Number(numeric[2]), Number(numeric[3])]
  else if (named) [d, mo, y] = [Number(named[1]), MONTHS.indexOf(named[2].toLowerCase()) + 1, named[3] ? Number(named[3]) : 0]
  else return null
  if (y > 0 && y < 100) y += 2000
  return y > 0 ? realDay(y, mo, d) : null
}

function realDay(y: number, mo: number, d: number): string | null {
  const date = new Date(y, mo - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null
  return localDateString(date)
}

/** The day a payment happened: the day the message names if it is a believable one (a week back at most), else the day it arrived. */
function dayOf(text: string, postedAt: number): string {
  const posted = localDateString(new Date(postedAt))
  const named = dateIn(text)
  if (!named) return posted
  const gap = (Date.parse(`${posted}T00:00:00`) - Date.parse(`${named}T00:00:00`)) / 86_400_000
  return gap >= -1 && gap <= 7 ? named : posted
}

// ---- Who ---------------------------------------------------------------------------------------------------------------------

/** Where a name stops: the next word of the sentence, or punctuation. */
const NAME_ENDS =
  /\s+(?:on|in|via|using|through|ref|refno|upi|imps|neft|a\/c|ac|acct|account|with|is|was|has|successful(?:ly)?|processed|initiated|completed|credited|debited|done|txn|transaction|utr|id|for|at|from|dated|date|if|not|avl|bal|available|call|sms|block|thank|by)\b|[,;()|~\n]|\.(?:\s|$)|\s[-–]\s|\s\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/i

/** Words that are not a name: an account, a card, a possessive, a number. */
const NOT_A_NAME = /^(?:x+\d+|\*+\d+|\d.*|you|your.*|the|a|an|me|my|a\/c.*|account.*|card.*|bank.*|upi.*|vpa|self|beneficiary|merchant|wallet|na|n\/a|nil|null)$/i

function titleCase(s: string): string {
  return s
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

/** "swiggy@okaxis" → "Swiggy"; "9876543210@ybl" → "UPI ••3210"; a name cut where it ends, in capitals where it had none. Empty if it is not a name. */
function tidyName(raw: string): string {
  let s = raw.trim().replace(/^(?:vpa|merchant|beneficiary|a\/c holder)\s+/i, '')
  const end = NAME_ENDS.exec(s)
  if (end) s = s.slice(0, end.index)
  s = s.trim()
  const at = s.indexOf('@')
  if (at > 0) {
    const local = s.slice(0, at)
    // A masked address ("*5541@ybl") says nothing about who it is.
    if (/^[*.•]/.test(local)) return ''
    if (/^\d{8,}$/.test(local)) return `UPI ••${local.slice(-4)}`
    s = local.replace(/\d{5,}/g, '').replace(/[._-]+/g, ' ')
    if (/^(?:paytmqr|bharatpe|q\d)/i.test(local)) s = ''
  }
  s = s.replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.&']+$/gu, '').trim()
  if (s.length < 2 || NOT_A_NAME.test(s)) return ''
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = titleCase(s)
  return s.length > 40 ? s.slice(0, 40).trim() : s
}

/** The first thing after a match of `re` that can be a name. */
function nameAfter(re: RegExp, text: string, from = 0): string {
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)
  global.lastIndex = from
  for (let m = global.exec(text); m; m = global.exec(text)) {
    const name = tidyName(m[1])
    if (name) return name
    if (m[0].length === 0) global.lastIndex++
  }
  return ''
}

/** Who the money went to or came from, or an empty string. */
function whoIn(text: string, kind: 'expense' | 'income', from: number): string {
  // "UPI/P2M/123456789012/SWIGGY" and "UPI/CR/123456789012/RAVI K": the bank's own line.
  const upiLine = /\bUPI\/(?:[A-Z0-9]+\/)?\d{6,}\/([^/\n]{2,40})/i.exec(text)
  if (upiLine) {
    const name = tidyName(upiLine[1])
    if (name) return name
  }
  if (kind === 'income') {
    return (
      nameAfter(/\bfrom\s+(?:vpa\s+)?(.+)/i, text, 0) ||
      nameAfter(/\bby\s+(?:vpa\s+)?(.+)/i, text, 0) ||
      nameAfter(/^(?:you\s+)?([A-Za-z][A-Za-z .'&-]{1,30}?)\s+(?:has\s+)?(?:paid|sent|transferred)\s+(?:you|me)\b/i, text, 0)
    )
  }
  return (
    nameAfter(/\b(?:to|towards)\s+(?:vpa\s+|merchant\s+|beneficiary\s+)?(.+)/i, text, from) ||
    nameAfter(/\b(?:at|@)\s+(?!\d)(.+)/i, text, from) ||
    nameAfter(/\bpaid\s+([A-Za-z][A-Za-z .'&-]{1,30}?)\s+(?:₹|rs\b|inr\b)/i, text, 0) ||
    nameAfter(/\bmerchant\s*[:\-]?\s*(.+)/i, text, 0)
  )
}

// ---- Putting it together --------------------------------------------------------------------------------------------------

function clean(s: string): string {
  return s.replace(/[\u00A0\u200B]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Reads one notification. Returns the transaction, or the reason it was left alone. Pure: the same input always gives the same answer.
 */
export function readNotification(input: NotificationInput): Reading {
  const sender = senderFor(input.packageName)
  if (!sender) return { ignored: 'unknown-app' }

  const title = clean(input.title)
  const body = clean(input.text)
  // The title is part of the words for an app ("Paid ₹250 to Swiggy" may be the title). For a bank's text message it is only the sender's name.
  const text = sender.kind === 'sms' ? body : clean(`${title}. ${body}`)

  if (sender.kind === 'sms' && !looksLikeBankSender(title, body)) return { ignored: 'not-a-bank-message' }
  if (CODE.test(text)) return { ignored: 'code' }
  if (FAILED_OR_PENDING.test(text)) return { ignored: 'failed-or-pending' }
  if (OFFER_OR_REMINDER.test(text)) return { ignored: 'offer-or-reminder' }
  if (CARD_BILL_RECEIVED.test(text)) return { ignored: 'card-bill-payment' }

  const { paid, balances } = amountsIn(text)
  if (paid.length === 0) return { ignored: balances > 0 ? 'balance-only' : 'no-amount' }
  // A bank's app and a messages app also carry other talk with a figure in it, so they need a sign it is about an account.
  if (sender.kind !== 'upi' && !BANK_CUE.test(text)) return { ignored: 'no-bank-cue' }

  const amount = paid[0]
  const kind = directionOf(text, sender.kind)
  if (!kind) {
    // Not sure which way the money went: keep what was read so the person can say, instead of losing it.
    const named = whoIn(text, 'expense', amount.end)
    const ref = refIn(text)
    const last4 = last4In(text)
    return {
      ignored: 'unclear-direction',
      candidate: {
        amountMinor: amount.minor,
        currency: amount.currency,
        merchant: named || 'Payment',
        merchantKnown: named !== '',
        date: dayOf(text, input.postedAt),
        paymentMethod: methodOf(text, sender.kind, false, ref),
        ...(last4 ? { last4 } : {}),
        ...(ref ? { ref } : {}),
        sender: input.packageName,
        postedAt: input.postedAt,
      },
    }
  }

  const withdrawal = kind === 'expense' && /\batm\b|\bcash (?:withdrawal|withdrawn)\b|\bwithdrawn\b/i.test(text)
  const named = withdrawal ? '' : whoIn(text, kind, amount.end)
  const last4 = last4In(text)
  const ref = refIn(text)
  const method = methodOf(text, sender.kind, withdrawal, ref)

  const merchant = named || (withdrawal ? 'ATM withdrawal' : kind === 'income' ? 'Money received' : method === 'Card' ? cardLabel(last4) : method === 'Online' ? 'UPI payment' : 'Payment')
  const category: DefaultCategoryName =
    kind === 'income' ? (isSalaryName(text) ? SALARY_CATEGORY : INCOME_CATEGORY) : named ? guessCategoryName(named) : 'Other'

  return {
    transaction: {
      kind,
      amountMinor: amount.minor,
      currency: amount.currency,
      merchant,
      merchantKnown: named !== '',
      date: dayOf(text, input.postedAt),
      paymentMethod: method,
      ...(last4 ? { last4 } : {}),
      ...(ref ? { ref } : {}),
      category,
      sender: input.packageName,
      postedAt: input.postedAt,
    },
  }
}

/** What an unnamed spend on a card is called. Never "Card payment": that reads as paying the card's bill, which is a different thing. */
export const cardLabel = (last4?: string) => (last4 ? `Card ••${last4}` : 'Card purchase')

/** The transaction, or null. For callers that do not care why. */
export function parseNotification(input: NotificationInput): AutoTransaction | null {
  return readNotification(input).transaction ?? null
}

/** Money out or money in, from the words; null when they do not say. */
function directionOf(text: string, kind: 'upi' | 'bank' | 'sms'): 'expense' | 'income' | null {
  if (PAID_YOU.test(text)) return 'income'
  const debit = DEBIT.exec(text)
  const credit = CREDIT.exec(text)
  if (debit && credit) return credit.index < debit.index ? 'income' : 'expense'
  if (debit) return 'expense'
  if (credit) return 'income'
  // "Payment successful" with no other word: money out, but only where the app is about payments.
  if (kind !== 'sms' && WEAK_DEBIT.test(text)) return 'expense'
  return null
}

function methodOf(text: string, kind: 'upi' | 'bank' | 'sms', withdrawal: boolean, ref: string | undefined): PaymentMethod {
  if (withdrawal) return 'Cash'
  // "Bank Card 0157 … by UPI" is a card spend made through UPI: still the card.
  if (/\bcard\b|\bpos\b|\becom\b/i.test(text) && (!/\bupi\b|\bvpa\b/i.test(text) || /\bcard\s+x*\d{4}\b/i.test(text))) return 'Card'
  // A twelve-digit reference is a UPI one, even when the message does not say "UPI".
  if (/\bupi\b|\bvpa\b|\bimps\b|\bneft\b|\brtgs\b|\bwallet\b/i.test(text) || kind === 'upi' || (ref !== undefined && /^\d{12}$/.test(ref))) return 'Online'
  return ''
}
