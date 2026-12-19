import type { Category, Transaction } from '../db/schema'
import type { MonthKey } from './aggregates'

/** A month ("2026-12") or a whole year ("2026"): what a date's start has to match. */
export type PeriodKey = MonthKey | string
const inPeriod = (txs: Transaction[], key: PeriodKey) => txs.filter((t) => t.date.startsWith(key))

/** One block of the picture: something money came from, the middle, or somewhere it went. */
export interface FlowNode {
  id: string
  label: string
  /** The whole name, when the label was shortened to fit beside the block. */
  description?: string
  /** No text beside the block (its name is in the tooltip): used for "Spent", whose text would run into the category names beside it. */
  hideLabel?: boolean
  color: string
}
export interface FlowLink {
  source: string
  target: string
  /** The real amount, in minor units: what labels and tooltips say. */
  value: number
  /** The room it takes in the picture: its amount, but never less than a readable minimum, so a small flow can still be seen and named. */
  weight: number
}

/** The least room any outcome takes, as a share of everything that went out or was kept. */
export const MIN_ROOM = 0.075

export interface CashFlow {
  nodes: FlowNode[]
  links: FlowLink[]
  receivedMinor: number
  spentMinor: number
  /** Received minus spent, never below zero: what was kept. */
  savedMinor: number
  /** Spent beyond what came in this month (paid from money left from before, or not logged). */
  shortfallMinor: number
  /** Share of what came in that was kept, as a whole percent. null when nothing came in. */
  ratePct: number | null
}

export const HUB = 'hub'
/** The middle of the right side: everything that was spent, before it divides into categories. */
export const SPENT = 'spent'
export const SAVED = 'saved'
export const EARLIER = 'earlier'
const GREEN = '#16a34a'
const SLATE = '#64748b'
const ROSE = '#e11d48'
/** Income sources, one blue each, as in the reference picture. */
const BLUES = ['#2563eb', '#38bdf8', '#06b6d4', '#6366f1']
const AMBER = '#d4881f'
const GREY = '#8b95a5'

/** A name short enough to sit beside a block on a phone: "Entertainment & Travel" becomes "Entertainment". The whole name goes in `description`. */
export function shortName(name: string, max = 10): string {
  if (name.length <= max) return name
  const head = name.split(/\s+(?:&|and|\/)\s+/i)[0].trim()
  return head && head.length < name.length ? head : name
}

const OTHER_OUT = 'out:other'
const OTHER_IN = 'in:other'

/** Totals by category, biggest first, with the small tail folded into one "Other" so the picture stays readable. */
function grouped(txs: Transaction[], cats: ReadonlyMap<number, Category>, keep: number, prefix: 'in' | 'out', otherLabel: string) {
  const by = new Map<number, number>()
  for (const t of txs) by.set(t.categoryId, (by.get(t.categoryId) ?? 0) + t.amountMinor)
  const rows = [...by].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  // One category too many is shown as itself, not as an "Other" of one.
  const shown = rows.length > keep + 1 ? rows.slice(0, keep) : rows
  const rest = rows.slice(shown.length).reduce((s, [, v]) => s + v, 0)
  const out = shown.map(([id, value]) => {
    const c = cats.get(id)
    return { id: `${prefix}:${id}`, label: c?.name ?? 'Other', color: c?.color || GREY, value }
  })
  if (rest > 0) out.push({ id: prefix === 'in' ? OTHER_IN : OTHER_OUT, label: otherLabel, color: GREY, value: rest })
  return out
}

/**
 * Where a month's money came from and where it went, for a flow picture: what came in (by source) into one block, and from it what was
 * spent (by category) and what was kept. When more went out than came in, the difference is drawn as coming from "Earlier money", so the
 * two sides always balance. Transfers are in neither list. Nothing to draw gives no links.
 */
export function buildCashFlow(expenses: Transaction[], income: Transaction[], categories: ReadonlyMap<number, Category>, month: PeriodKey, opts: { spend?: number; sources?: number } = {}): CashFlow {
  const spendRows = grouped(inPeriod(expenses, month), categories, opts.spend ?? 6, 'out', 'Other spending')
  const inRows = grouped(inPeriod(income, month), categories, opts.sources ?? 3, 'in', 'Other income')
  const receivedMinor = inRows.reduce((s, r) => s + r.value, 0)
  const spentMinor = spendRows.reduce((s, r) => s + r.value, 0)
  const savedMinor = Math.max(0, receivedMinor - spentMinor)
  const shortfallMinor = Math.max(0, spentMinor - receivedMinor)

  const nodes: FlowNode[] = []
  const links: FlowLink[] = []
  if (receivedMinor + shortfallMinor <= 0) return { nodes, links, receivedMinor, spentMinor, savedMinor, shortfallMinor, ratePct: null }

  // Room: every outcome (a category, or Saved) gets at least MIN_ROOM of the whole, so the small ones are not slivers, and what is spent and what
  // goes into the middle add up to the same room going in and coming out (the bands must balance at every block).
  const floor = (spentMinor + savedMinor) * MIN_ROOM
  const roomOf = (v: number) => Math.max(v, floor)
  const spendRoom = spendRows.map((r) => roomOf(r.value))
  const spentRoom = spendRoom.reduce((x, y) => x + y, 0)
  const savedRoom = savedMinor > 0 ? roomOf(savedMinor) : 0
  const hubRoom = spentRoom + savedRoom
  const sources = [...inRows.map((r) => ({ id: r.id, label: r.label, value: r.value })), ...(shortfallMinor > 0 ? [{ id: EARLIER, label: 'Earlier money', value: shortfallMinor }] : [])]
  const sourceRoom = sources.map((r) => roomOf(r.value))
  const sourceSum = sourceRoom.reduce((x, y) => x + y, 0)

  sources.forEach((r, i) => {
    const earlier = r.id === EARLIER
    nodes.push({ id: r.id, label: earlier ? r.label : shortName(r.label), color: earlier ? AMBER : BLUES[i % BLUES.length], ...(!earlier && shortName(r.label) !== r.label && { description: r.label }) })
    links.push({ source: r.id, target: HUB, value: r.value, weight: (sourceRoom[i] / sourceSum) * hubRoom })
  })
  nodes.push({ id: HUB, label: 'Money in', color: SLATE })
  if (spentMinor > 0) {
    nodes.push({ id: SPENT, label: 'Spent', color: ROSE, hideLabel: true })
    links.push({ source: HUB, target: SPENT, value: spentMinor, weight: spentRoom })
  }
  spendRows.forEach((r, i) => {
    nodes.push({ id: r.id, label: shortName(r.label), color: r.color, ...(shortName(r.label) !== r.label && { description: r.label }) })
    links.push({ source: SPENT, target: r.id, value: r.value, weight: spendRoom[i] })
  })
  if (savedMinor > 0) {
    nodes.push({ id: SAVED, label: 'Saved', color: GREEN })
    links.push({ source: HUB, target: SAVED, value: savedMinor, weight: savedRoom })
  }
  return { nodes, links, receivedMinor, spentMinor, savedMinor, shortfallMinor, ratePct: receivedMinor > 0 ? Math.round(((receivedMinor - spentMinor) / receivedMinor) * 100) : null }
}

/** One month of a year's picture, for the list under it. */
export interface MonthLine {
  month: MonthKey
  /** Short name, "Jan". */
  name: string
  receivedMinor: number
  spentMinor: number
  /** Kept that month: received minus spent, never below zero. */
  savedMinor: number
}

export interface YearFlow extends CashFlow {
  /** Each month from January to the last one shown that had anything logged, in order. */
  months: MonthLine[]
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The least room a month's band takes, as a share of everything spent and kept in the year. */
const MIN_MONTH_ROOM = 0.02

/**
 * A year as a flow by month: each month (January up to `lastMonth`, usually this month) on the left, with what it brought in splitting into
 * what it covered of the spending and what it kept; all the spending then divides into categories. A month that spent more than came in has
 * the difference drawn from "Earlier money". The amounts are real; room is given as in `buildCashFlow` so small months and categories stay
 * visible. `months` has the same figures as a list.
 */
export function buildYearFlow(expenses: Transaction[], income: Transaction[], categories: ReadonlyMap<number, Category>, year: string, lastMonth = 12, opts: { spend?: number } = {}): YearFlow {
  const yearSpend = expenses.filter((t) => t.date.startsWith(year))
  const months: MonthLine[] = []
  for (let m = 1; m <= Math.min(12, Math.max(1, lastMonth)); m++) {
    const key = `${year}-${String(m).padStart(2, '0')}`
    const receivedMinor = inPeriod(income, key).reduce((s, t) => s + t.amountMinor, 0)
    const spentMinor = inPeriod(yearSpend, key).reduce((s, t) => s + t.amountMinor, 0)
    if (receivedMinor + spentMinor <= 0) continue
    months.push({ month: key, name: MONTH_NAMES[m - 1], receivedMinor, spentMinor, savedMinor: Math.max(0, receivedMinor - spentMinor) })
  }
  const shown = new Set(months.map((m) => m.month))
  const spendRows = grouped(yearSpend.filter((t) => shown.has(t.date.slice(0, 7))), categories, opts.spend ?? 6, 'out', 'Other spending')
  const receivedMinor = months.reduce((s, m) => s + m.receivedMinor, 0)
  const spentMinor = spendRows.reduce((s, r) => s + r.value, 0)
  const covered = months.map((m) => Math.min(m.receivedMinor, m.spentMinor))
  const shortfallMinor = months.reduce((s, m) => s + Math.max(0, m.spentMinor - m.receivedMinor), 0)
  const savedMinor = months.reduce((s, m) => s + m.savedMinor, 0)
  const ratePct = receivedMinor > 0 ? Math.round(((receivedMinor - spentMinor) / receivedMinor) * 100) : null
  const nodes: FlowNode[] = []
  const links: FlowLink[] = []
  if (spentMinor + savedMinor <= 0) return { nodes, links, receivedMinor, spentMinor, savedMinor, shortfallMinor, ratePct, months }

  const total = spentMinor + savedMinor
  const catFloor = total * MIN_ROOM
  const catRoom = spendRows.map((r) => Math.max(r.value, catFloor))
  const catRoomSum = catRoom.reduce((x, y) => x + y, 0)
  const savedTarget = savedMinor > 0 ? Math.max(savedMinor, catFloor) : 0
  const g = total * MIN_MONTH_ROOM
  // Month bands, with a minimum each; then the sides that must balance are scaled so what goes into Spent equals what comes out of it.
  const toSpent = covered.map((_c, i) => (covered[i] > 0 ? Math.max(covered[i], g) : 0))
  const earlierRoom = shortfallMinor > 0 ? Math.max(shortfallMinor, g) : 0
  const spentIn = toSpent.reduce((x, y) => x + y, 0) + earlierRoom
  const kSpent = spentIn > 0 ? catRoomSum / spentIn : 1
  const toSaved = months.map((m) => (m.savedMinor > 0 ? Math.max(m.savedMinor, g) : 0))
  const savedIn = toSaved.reduce((x, y) => x + y, 0)
  const kSaved = savedIn > 0 ? savedTarget / savedIn : 1

  months.forEach((m, i) => {
    nodes.push({ id: `m:${m.month}`, label: m.name, color: BLUES[i % BLUES.length] })
    if (covered[i] > 0) links.push({ source: `m:${m.month}`, target: SPENT, value: covered[i], weight: toSpent[i] * kSpent })
    if (m.savedMinor > 0) links.push({ source: `m:${m.month}`, target: SAVED, value: m.savedMinor, weight: toSaved[i] * kSaved })
  })
  if (shortfallMinor > 0) {
    nodes.push({ id: EARLIER, label: 'Earlier money', color: AMBER })
    links.push({ source: EARLIER, target: SPENT, value: shortfallMinor, weight: earlierRoom * kSpent })
  }
  nodes.push({ id: SPENT, label: 'Spent', color: ROSE, hideLabel: true })
  spendRows.forEach((r, i) => {
    nodes.push({ id: r.id, label: shortName(r.label), color: r.color, ...(shortName(r.label) !== r.label && { description: r.label }) })
    links.push({ source: SPENT, target: r.id, value: r.value, weight: catRoom[i] })
  })
  if (savedMinor > 0) nodes.push({ id: SAVED, label: 'Saved', color: GREEN })
  return { nodes, links, receivedMinor, spentMinor, savedMinor, shortfallMinor, ratePct, months }
}
