import { useLiveQuery } from 'dexie-react-hooks'
import { Inbox, Maximize2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Button } from '../components/motion/button/base'
import { attachLocation, FRESH_MS } from '../data/location'
import { defaultCardStyle } from '../db/cardStyles'
import { formatMoney, localDateString } from '../db/money'
import { purgeTransaction } from '../db/repo'
import { db, type Category } from '../db/schema'
import { haptics } from '../health/core/haptics'
import type { Spot } from '../insights/places'
import { isNativeApp } from '../native/platform'
import { categoryIcon } from '../ui/categoryIcon'
import { CreditCardArt } from '../ui/CreditCardArt'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { useToast } from '../ui/toast'
import { dismissReview, resolveReview, seedDemoReview, useReviewQueue, type ReviewItem } from './reviewQueue'
import { rankCategories, suggestCategory } from './reviewSuggest'

const SpendMap = lazy(() => import('../ui/SpendMap').then((m) => ({ default: m.SpendMap })))

const noop = () => undefined
/** How many categories show before "More". */
const FEW = 5

/** "Today", "Yesterday", or the day. */
function dayLabel(date: string): string {
  const now = new Date()
  if (date === localDateString(now)) return 'Today'
  if (date === localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday'
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/**
 * Which card or account it was, as the cards on Home are drawn: a small card for a card (its look is given by its digits, as a card's is by its
 * number), a bank mark for an account, with the last four digits. Nothing when the message gave none.
 */
function Source({ method, last4 }: { method: string; last4?: string }) {
  if (!last4) return null
  return (
    <span className="inline-flex items-center gap-1.5">
      {method === 'Card' ? (
        <CreditCardArt type={defaultCardStyle(Number(last4) || 0)} company="" width={38} className="shrink-0" />
      ) : (
        <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2">
          <Icon name="bank" size={14} />
        </span>
      )}
      <span className="tabular-nums">•• {last4}</span>
    </span>
  )
}

/** One payment, on its own: what it is first, then what it probably was, the answers, and last a small map that opens full screen. */
function ReviewCard({
  item,
  position,
  total,
  categories,
  history,
  onStep,
}: {
  item: ReviewItem
  position: number
  total: number
  categories: Category[]
  history: Awaited<ReturnType<typeof loadHistory>>
  onStep: (by: number) => void
}) {
  const toast = useToast()
  const suggestion = useMemo(() => suggestCategory(item, history, categories), [item, history, categories])
  const [chosen, setChosen] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const [full, setFull] = useState(false)
  const categoryId = chosen ?? suggestion.categoryId
  const category = categories.find((c) => c.id === categoryId)
  const ranked = useMemo(() => rankCategories(history, categories, suggestion.categoryId), [history, categories, suggestion.categoryId])
  const shown = all ? ranked : ranked.slice(0, FEW)
  const money = formatMoney(item.amountMinor, item.currency)

  // The place as a spot, so the map is the one the Map tab uses; its pin takes the colour and icon of the category being picked.
  const spot: Spot | null = useMemo(
    () =>
      item.place
        ? { key: item.id, lat: item.place.lat, lon: item.place.lon, count: 1, totalMinor: item.amountMinor, name: item.merchant, color: category?.color ?? '#3b86e8', categoryName: category?.name, ids: [] }
        : null,
    [item, category],
  )

  async function log(kind: 'expense' | 'income') {
    haptics.select()
    // Money in is filed under Income; the picker is for money out.
    const id = await resolveReview(item, kind, kind === 'expense' ? categoryId : undefined)
    // Where it happened, only when this is still the moment (the phone's position now is the place only then).
    if (!item.place && Date.now() - item.postedAt < FRESH_MS) void attachLocation(id)
    toast({ message: `Logged ${money} as ${kind === 'income' ? 'money in' : `money out${category ? `, ${category.name}` : ''}`}`, actionLabel: 'Undo', onAction: () => void purgeTransaction(id), icon: 'list' })
  }

  return (
    <article aria-label={`Payment ${position} of ${total}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl font-semibold leading-none tracking-tight tabular-nums">{money}</p>
          <p className={`mt-1.5 truncate ${item.merchantKnown ? 'font-medium' : 'text-ink-2'}`}>{item.merchantKnown ? item.merchant : 'Unknown payee'}</p>
        </div>
        {total > 1 && (
          <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="Move between payments">
            <button type="button" aria-label="Previous payment" onClick={() => onStep(-1)} className="flex size-10 items-center justify-center rounded-full active:bg-surface-2">
              <Icon name="chevLeft" size={18} />
            </button>
            <span className="min-w-8 text-center text-sm tabular-nums text-ink-2">
              {position}/{total}
            </span>
            <button type="button" aria-label="Next payment" onClick={() => onStep(1)} className="flex size-10 items-center justify-center rounded-full active:bg-surface-2">
              <Icon name="chevRight" size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
        <Source method={item.paymentMethod} last4={item.last4} />
        <span>{dayLabel(item.date)}</span>
        {item.paymentMethod && <span>{item.paymentMethod === 'Online' ? 'UPI' : item.paymentMethod}</span>}
      </div>

      <div role="radiogroup" aria-label="Category" className="mt-4 flex flex-wrap gap-2">
        {shown.map((c) => {
          const on = c.id === categoryId
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                haptics.select()
                setChosen(c.id)
              }}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium outline-none transition-transform focus-visible:ring-2 active:scale-95 ${
                on ? 'bg-btn text-btn-ink' : 'bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)]'
              }`}
            >
              <span style={on ? undefined : { color: c.color }} className="flex">
                <Icon name={categoryIcon(c.name)} size={15} />
              </span>
              {c.name}
            </button>
          )
        })}
        {ranked.length > FEW && (
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="inline-flex min-h-10 items-center rounded-full px-2.5 text-sm font-medium text-ink-2">
            {all ? 'Less' : `+${ranked.length - FEW}`}
          </button>
        )}
      </div>
      {/* Said only when it rests on what the person did before; a guess needs no words. */}
      {suggestion.known && chosen === null && <p className="mt-2 text-xs text-ink-2">{suggestion.reason}</p>}

      <div className="ai-scope mt-4 grid grid-cols-2 gap-2">
        <Button type="button" size="lg" onClick={() => void log('expense')}>
          Money out
        </Button>
        <Button type="button" size="lg" variant="secondary" onClick={() => void log('income')}>
          Money in
        </Button>
      </div>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => void dismissReview(item.id)} className="min-h-10 rounded-full px-2 text-sm text-ink-2 underline">
          Not a payment
        </button>
        {total > 1 && (
          <button type="button" onClick={() => onStep(1)} className="min-h-10 rounded-full px-2 text-sm text-ink-2">
            Later
          </button>
        )}
      </div>

      {spot && (
        <>
          <div className="relative mt-2">
            <Suspense fallback={<div className="h-24 rounded-[1.75rem] bg-surface-2" />}>
              <SpendMap spots={[spot]} currency={item.currency} picked={null} onPick={noop} height="h-24" controls={false} />
            </Suspense>
            <button
              type="button"
              aria-label="Open the map full screen"
              onClick={() => setFull(true)}
              className="absolute right-2 top-2 z-10 flex size-10 items-center justify-center rounded-full bg-surface/90 shadow-[0_0_0_1px_var(--ring)] backdrop-blur active:scale-95"
            >
              <Maximize2 size={18} aria-hidden="true" />
            </button>
          </div>
          <Dialog open={full} onClose={() => setFull(false)} labelledBy={`map-${item.id}`} variant="page">
            <div className="relative h-dvh w-full">
              <h2 id={`map-${item.id}`} className="sr-only">
                Where it happened
              </h2>
              {full && (
                <Suspense fallback={null}>
                  <SpendMap page spots={[spot]} currency={item.currency} picked={null} onPick={noop} />
                </Suspense>
              )}
              <button
                type="button"
                aria-label="Close the map"
                onClick={() => setFull(false)}
                className="absolute left-3 top-3 z-10 flex size-11 items-center justify-center rounded-full bg-surface/90 shadow-[0_0_0_1px_var(--ring)] backdrop-blur active:scale-95"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
          </Dialog>
        </>
      )}
    </article>
  )
}

const loadHistory = () => db.transactions.filter((t) => t.deletedAt === undefined && t.kind === 'expense').toArray()

/**
 * The payments the reader found but could not place (the message did not say money out or in), one at a time. Used in the sheet opened from
 * Home and on the auto-log page of Settings.
 */
export function ReviewList() {
  const items = useReviewQueue()
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const history = useLiveQuery(loadHistory, [])
  const [index, setIndex] = useState(0)
  if (!items || items.length === 0 || !categories || !history) return null

  const at = Math.min(index, items.length - 1)
  const step = (by: number) => setIndex((at + by + items.length) % items.length)
  return <ReviewCard key={items[at].id} item={items[at]} position={at + 1} total={items.length} categories={categories} history={history} onStep={step} />
}

/**
 * In the header of Home, next to the profile button: a round button with the number of payments waiting to be settled; touching it opens them one
 * by one in a sheet. Nothing at all when there are none, so the header is only ever busier when there is something to do.
 */
export function ReviewButton() {
  const items = useReviewQueue()
  const [open, setOpen] = useState(false)
  // `?reviewdemo` in a browser fills the list with samples, to try this screen without waiting for a bank message.
  useEffect(() => {
    if (!isNativeApp() && new URLSearchParams(location.search).has('reviewdemo')) void seedDemoReview()
  }, [])
  const n = items?.length ?? 0
  if (n === 0 && !open) return null
  return (
    <>
      {n > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={n === 1 ? '1 payment needs your review' : `${n} payments need your review`}
          aria-haspopup="dialog"
          className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink shadow-[inset_0_0_0_1px_var(--ring)] transition-transform active:scale-95"
        >
          <Inbox size={19} strokeWidth={1.9} aria-hidden="true" />
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-critical px-1 text-[0.6875rem] font-bold leading-none text-white tabular-nums shadow-[0_0_0_2px_var(--bg)]">
            {n}
          </span>
        </button>
      )}
      <Dialog open={open && n > 0} onClose={() => setOpen(false)} labelledBy="review-title">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="review-title" className="text-lg font-semibold">
            Needs your review
          </h2>
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex size-10 items-center justify-center rounded-full active:bg-surface-2">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto">
          <ReviewList />
        </div>
      </Dialog>
    </>
  )
}
