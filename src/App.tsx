import { flushSync } from 'react-dom'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { markIntroSeen, markVersionSeen, startupNotice, useIntroSeen, useOnboarded, useSeenVersion } from './data/appState'
import type { LedgerTx } from './data/buildLedger'
import { useDisplay } from './data/display'
import { attachLocation } from './data/location'
import { useSuggestionPlacement } from './data/preferences'
import { useLedger } from './data/useLedger'
import { useNearby } from './data/useNearby'
import { useToday } from './data/useToday'
import { formatMoney, localDateString } from './db/money'
import {
  addPerson,
  addTransaction,
  categoryIdByName,
  purgeTransaction,
  purgeTransactions,
  purgeExpiredTrash,
  requestPersistentStorage,
  updateTransaction,
} from './db/repo'
import type { Goal, Recurring, Transaction } from './db/schema'
import { monthOf, type MonthKey } from './insights/aggregates'
import { monthRange } from './insights/filters'
import { accountOrDefault, pullAccount } from './ingest/accountWords'
import { learnedAccountId, learnedCategoryId, learnedPaymentMethod } from './ingest/learn'
import { isCard } from './insights/cards'
import { describeDay, parseMany } from './ingest/localParser'
import { suggest, type Suggestion } from './insights/suggestions'
import type { SettingsPage } from './screens/Settings'
import { useWidgetSnapshot } from './widget/useWidgetSnapshot'
import { usePwa } from './pwa/usePwa'
import { APP_VERSION } from './pwa/version'
import { useReminders } from './reminders/useReminders'
import { Activity } from './screens/Activity'
import { Home } from './screens/Home'
import { LockScreen } from './security/LockScreen'
import { useLockState, watchVisibility } from './security/lock'
import { useTheme } from './theme/useTheme'
import { AccountSheet } from './ui/AccountSheet'
import { AddSheet } from './ui/AddSheet'
import { QuickAdd, type QuickEntry } from './ui/QuickAdd'
import { useBackClose } from './ui/backStack'
import { spendIcon } from './ui/categoryIcon'
import { BottomNav, TAB_LABELS, TAB_ORDER, type Tab } from './ui/BottomNav'
import { openHomeOn, showHomeView } from './ui/homeView'
import { ChatBar } from './ui/ChatBar'
import { GoalMoneySheet, GoalSheet } from './ui/GoalSheets'
import { CardsSheet } from './ui/CardsSheet'
import { GoalsOverview } from './ui/GoalsOverview'
import { RuleSheet } from './ui/RuleSheet'
import { AiSheet } from './ui/AiSheet'
import { YearReels } from './ui/YearReels'
import { yearsWithSpending } from './insights/story'
import { PlanAheadPage } from './ui/PlanAheadPage'
import { UpcomingSheet } from './ui/UpcomingSheet'
import { PwaBanner } from './ui/PwaBanner'
import { ScreenSkeleton } from './ui/ScreenSkeleton'
import { SuggestionList } from './ui/SuggestionList'
import { ToastProvider, useToast } from './ui/toast'
import { AppModeProvider, useAppMode } from './ui/appMode'
import { Intro } from './ui/Intro'
import { Welcome } from './ui/Welcome'
import { WhatsNew } from './ui/WhatsNew'

const NO_SUGGESTIONS: Suggestion[] = []

// Insights (with its charts) and Settings (with its ten sections) are a large share of the code and are not
// needed to draw Home, so they are fetched when first wanted, and in the idle moment after the first screen.
const loadInsights = () => import('./screens/Insights').then((m) => ({ default: m.Insights }))
const loadSettings = () => import('./screens/Settings').then((m) => ({ default: m.Settings }))
const Insights = lazy(loadInsights)
const Settings = lazy(loadSettings)
// The Health side (Health Connect, its screens and the 3D body) is only fetched the first time Health is switched on.
const HealthApp = lazy(() => import('./health/react/HealthApp'))

interface StartupProps {
  onReady?: () => void
}

export default function App({ onReady }: StartupProps) {
  return (
    <ToastProvider>
      <AppModeProvider>
        <Gate onReady={onReady} />
      </AppModeProvider>
    </ToastProvider>
  )
}

/**
 * With the app lock on, nothing but the PIN screen is rendered until it is unlocked, so there is
 * nothing on screen (and nothing queried) for someone else to see.
 */
function Gate({ onReady }: StartupProps) {
  const lock = useLockState()
  useEffect(() => watchVisibility(), [])
  useEffect(() => {
    if (lock.locked) onReady?.()
  }, [lock.locked, onReady])
  const { mode } = useAppMode()
  if (lock.locked) return <LockScreen />
  // The app lock above covers both sides: nothing of Health is drawn behind it either.
  if (mode === 'health') {
    return (
      <Suspense fallback={<ScreenSkeleton label="Health" />}>
        <HealthApp onReady={onReady} />
      </Suspense>
    )
  }
  return <Shell onReady={onReady} />
}

type Sheet = { open: boolean; editing: LedgerTx | null; prefill: Suggestion | null; startKind: Transaction['kind'] }
/** `n` changes each time a goal sheet opens, so its form starts fresh from the goal it was opened for. */
type GoalSheetState = { open: boolean; goal: Goal | null; n: number }

function Shell({ onReady }: StartupProps) {
  const pwa = usePwa()
  const ledger = useLedger()
  // Where the Windows Widgets Board can show the app's widget, keep its figures current. Nothing on a phone.
  useWidgetSnapshot(ledger)
  const theme = useTheme()
  const toast = useToast()
  useDisplay() // the suggestion row shows amounts, so redraw when display settings change

  const today = useToday()
  const currentMonth = localDateString(today).slice(0, 7)

  const [tab, setTab] = useState<Tab>('home')
  const [month, setMonth] = useState<MonthKey>(currentMonth)
  // The chat bar owns what is being typed. This only carries text pushed in from outside
  // (an example chip); a new `n` remounts the bar with that text.
  const [draft, setDraft] = useState({ text: '', n: 0 })
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null)
  // The dates Activity opens on when a category is picked from Home: the month Home was showing.
  const [activityRange, setActivityRange] = useState<{ from: string; to: string; kind?: 'expense' } | null>(null)
  const monthRef = useRef(month)
  monthRef.current = month
  const [sheet, setSheet] = useState<Sheet>({ open: false, editing: null, prefill: null, startKind: 'expense' })
  // The quick way to add an expense; the count starts it afresh each time it is opened, so nothing typed last time is left in it.
  const [quick, setQuick] = useState({ open: false, n: 0 })
  const [goalsOpen, setGoalsOpen] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)
  const [goalSheet, setGoalSheet] = useState<GoalSheetState>({ open: false, goal: null, n: 0 })
  // Upcoming payments are a sheet, and adding or changing one is a second sheet on top of it.
  const [upcomingOpen, setUpcomingOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [reelsOpen, setReelsOpen] = useState(false)
  const [ruleSheet, setRuleSheet] = useState<{ open: boolean; rule: Recurring | null; n: number }>({ open: false, rule: null, n: 0 })
  const [moneySheet, setMoneySheet] = useState<GoalSheetState>({ open: false, goal: null, n: 0 })

  // The user chooses where suggestions appear (or turns them off) in Settings.
  const placement = useSuggestionPlacement()
  // Where they are right now, if they have turned location on: merchants paid near here rank higher.
  const here = useNearby(sheet.open)

  // Regulars that fit the current weekday, time of day, date and place. Recomputed when the data
  // changes, when a new day starts, and each time the form opens (so the time of day is current).
  // Not computed at all while suggestions are off.
  const suggestions = useMemo(
    () => (placement === 'off' ? NO_SUGGESTIONS : suggest(ledger.txs, new Date(), 8, undefined, here ?? undefined)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sheet.open only forces a fresh clock reading
    [ledger.txs, today, sheet.open, placement, here],
  )

  // The form has a tab for each kind, so each gets its own best picks. Taking them from the list above
  // would leave "Received" empty whenever the top few are all expenses.
  const sheetSuggestions = useMemo(
    () =>
      placement === 'off'
        ? NO_SUGGESTIONS
        : [...suggest(ledger.txs, new Date(), 4, 'expense', here ?? undefined), ...suggest(ledger.txs, new Date(), 4, 'income', here ?? undefined)],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sheet.open only forces a fresh clock reading
    [ledger.txs, today, sheet.open, placement, here],
  )

  useEffect(() => {
    void requestPersistentStorage()
    void purgeExpiredTrash() // anything deleted more than 30 days ago goes for good
  }, [])

  // The browser tab, history and screen readers all announce the title, so it names the screen that is open.
  useEffect(() => {
    document.title = tab === 'home' ? 'Expense Tracker' : `${TAB_LABELS[tab]} - Expense Tracker`
  }, [tab])

  // Fetch the other screens in the idle moment after the first one is up, so opening a tab is instant.
  useEffect(() => {
    const fetchScreens = () => {
      void loadInsights()
      void loadSettings()
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(fetchScreens, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(fetchScreens, 1500)
    return () => window.clearTimeout(id)
  }, [])

  // Reminders to log, budget alerts, and the number on the app icon.
  const showMessage = useCallback((message: string) => toast({ message }), [toast])
  const { logNudge } = useReminders(ledger, showMessage)

  // First launch asks three optional questions; after an update, what is new is shown once.
  const onboarded = useOnboarded()
  const seenVersion = useSeenVersion()
  const introSeen = useIntroSeen()
  const ready = !ledger.loading && onboarded !== undefined && seenVersion !== undefined && introSeen !== undefined
  useEffect(() => {
    if (ready) onReady?.()
  }, [ready, onReady])
  const notice = startupNotice({
    loading: ledger.loading,
    hasData: ledger.txs.length > 0 || ledger.trash.length > 0,
    onboarded,
    seenVersion,
    version: APP_VERSION,
  })
  const [whatsNewByHand, setWhatsNewByHand] = useState(false)
  const showWhatsNew = useCallback(() => setWhatsNewByHand(true), [])
  const closeWhatsNew = useCallback(() => {
    setWhatsNewByHand(false)
    void markVersionSeen(APP_VERSION)
  }, [])

  // The estimated balance starts hidden. It stays revealed across tabs, but is hidden again
  // whenever the app goes to the background (switching apps, locking the phone).
  const [balanceShown, setBalanceShown] = useState(false)
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') setBalanceShown(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])

  // Publish the chat bar + nav height so floating UI (the toast) always sits just above it,
  // even when the chat box grows to several lines.
  const bottomStack = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = bottomStack.current
    if (!el) return
    const publish = () => document.documentElement.style.setProperty('--stack-h', `${el.offsetHeight}px`)
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  /**
   * Switch tabs with a directional slide where View Transitions are available. Reading the
   * current tab from a ref keeps this function's identity stable, so memoized children that
   * receive handlers built on it don't re-render.
   */
  const tabRef = useRef(tab)
  // A page of Settings to open straight onto, for a button elsewhere that says "set your balance". It lasts only for that visit.
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null)
  const go = useCallback((next: Tab) => {
    const current = tabRef.current
    if (next === current) return
    if (current === 'settings') setSettingsPage(null)
    // Whatever was picked on the way into Activity stays behind when it is left, so coming back starts fresh.
    if (current === 'activity') {
      setCategoryFilter(null)
      setActivityRange(null)
    }
    const direction = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(current) ? 'forward' : 'backward'
    const update = () => {
      tabRef.current = next
      flushSync(() => setTab(next))
    }
    if (!document.startViewTransition) return update()
    document.startViewTransition({ update, types: [direction] } as unknown as () => void)
  }, [])

  // Swiping along the bottom bar moves between Home's two pages, which sit like the pages of a phone's home screen: to the right for
  // the timeline, which is on the left, and to the left for the overview. From another screen it opens Home on that page. It never goes
  // to Activity, Insights or Settings; those are for tapping.
  // A page is shown on the pager if there is one on screen. If there is not (Home is another screen, or is still loading), the request is
  // left for the pager about to be built, which opens on it.
  const showHomePage = useCallback(
    (page: 'timeline' | 'overview') => {
      if (tabRef.current === 'home') {
        if (!showHomeView(page)) openHomeOn(page)
        return
      }
      openHomeOn(page)
      go('home')
    },
    [go],
  )
  const swipeBar = useCallback((direction: 'left' | 'right') => showHomePage(direction === 'right' ? 'timeline' : 'overview'), [showHomePage])

  // On any tab but Home, the phone's back button goes to Home rather than out of the app.
  useBackClose(tab !== 'home', () => go('home'))

  // The input bar reads the latest data through refs, so its handler keeps the same identity and the
  // bar doesn't re-render every time a transaction is added.
  const dataRef = useRef({ txs: ledger.txs, categoryById: ledger.categoryById, people: ledger.people, accounts: ledger.accounts })
  dataRef.current = { txs: ledger.txs, categoryById: ledger.categoryById, people: ledger.people, accounts: ledger.accounts }
  const currency = ledger.currency

  // Which account the next entries from the bar go on. Null leaves it to the name (the account usually used for it) or the first account.
  // It is for this visit only, so a card chosen once is not still chosen tomorrow.
  const [payWith, setPayWith] = useState<number | null>(null)
  const payWithRef = useRef<number | null>(null)
  payWithRef.current = payWith
  const activeAccounts = useMemo(() => ledger.accounts.filter((a) => !a.archived), [ledger.accounts])
  // An account to change or choose for an entry that was just added: where it was paid from, or which card a bill payment is for.
  const [accountPick, setAccountPick] = useState<{ txId: number; mode: 'account' | 'bill' } | null>(null)

  /** The account for an entry from the bar or the quick sheet: the one typed or chosen, else the one usually used for the name. */
  const accountFor = useCallback((merchant: string, kind: Transaction['kind'], typed: number | null): number | null => {
    const { txs, accounts } = dataRef.current
    const inUse = new Set(accounts.filter((a) => !a.archived).map((a) => a.id))
    if (inUse.size < 2) return null
    const chosen = typed ?? (payWithRef.current !== null && inUse.has(payWithRef.current) ? payWithRef.current : null)
    return chosen ?? learnedAccountId(merchant, kind, txs, inUse)
  }, [])

  /** Turns a card bill that was logged as spending into a payment of the card: money moved to it, not spent a second time. */
  const makeBillPayment = useCallback(
    async (txId: number, cardId: number) => {
      const { txs, accounts } = dataRef.current
      const before = txs.find((t) => t.id === txId)
      const card = accounts.find((a) => a.id === cardId)
      if (!before || !card) return
      const from = before.accountId ?? accountOrDefault(null, accounts.filter((a) => !isCard(a)))?.id
      await updateTransaction(txId, {
        kind: 'transfer', toAccountId: cardId, ...(from !== undefined ? { accountId: from } : {}), merchant: '', note: before.note || 'Card bill', paymentMethod: '',
        categoryId: await categoryIdByName('Other'),
      })
      toast({
        message: `Recorded as a payment of ${card.name}. It is not counted as spending.`,
        actionLabel: 'Undo',
        icon: 'card',
        onAction: () =>
          void updateTransaction(txId, {
            kind: before.kind, toAccountId: undefined, accountId: before.accountId, merchant: before.merchant, note: before.note, paymentMethod: before.paymentMethod, categoryId: before.categoryId,
          }),
      })
    },
    [toast],
  )

  const logFromChat = useCallback(
    async (text: string): Promise<boolean> => {
      // "on rupay" or "by card" says which account it was paid from; those words are not part of the name.
      const typed = pullAccount(text, dataRef.current.accounts)
      const entries = parseMany(typed.text, new Date(), dataRef.current.people)
      if (entries.length === 0) {
        toast({ message: 'I couldn’t find an amount. Try “450 lunch at Cafe”.' })
        return false
      }
      const { txs, categoryById, accounts } = dataRef.current
      const ids: number[] = []
      const paidFrom: (number | null)[] = []
      let sent = 0
      let lastName = ''
      let lastCategoryId = 0
      for (const parsed of entries) {
        // Your own choice for a merchant beats the keyword guess.
        const learned = parsed.kind === 'expense' ? learnedCategoryId(parsed.merchant, txs, categoryById) : null
        const categoryId = learned ?? (await categoryIdByName(parsed.categoryName))
        lastName = categoryById.get(categoryId)?.name ?? parsed.categoryName
        lastCategoryId = categoryId
        // Money sent to someone ("@Shweta 500"): they are remembered, and the payment is marked not received yet.
        const sentTo = parsed.person ? await addPerson(parsed.person.name) : undefined
        const accountId = accountFor(sentTo ? sentTo.name : parsed.merchant, parsed.kind, typed.accountId)
        paidFrom.push(accountId)
        const id = await addTransaction({
          kind: parsed.kind,
          amountMinor: parsed.amountMinor,
          currency: parsed.currency ?? currency,
          categoryId,
          merchant: sentTo ? sentTo.name : parsed.merchant,
          note: parsed.note ?? '',
          ...(sentTo ? { personId: sentTo.id, delivery: 'sent' as const } : {}),
          date: parsed.date,
          // What was typed ("by upi") wins; otherwise how you usually pay for this name.
          paymentMethod: parsed.paymentMethod || learnedPaymentMethod(parsed.merchant, parsed.kind, txs),
          ...(accountId !== null ? { accountId } : {}),
          source: 'chat',
        })
        void attachLocation(id) // no-op unless the user turned location recording on
        ids.push(id)
        if (parsed.kind === 'expense') sent += parsed.amountMinor
      }
      // Show the month the entry landed in so the user sees it appear.
      setMonth(monthOf(entries[0].date))
      // Undoing something just added removes it, rather than leaving a copy in the trash.
      const undo = () => void (ids.length === 1 ? purgeTransaction(ids[0]) : purgeTransactions(ids))
      if (entries.length > 1) {
        toast({ message: `Added ${entries.length} transactions${sent ? `, ${formatMoney(sent, currency)} spent` : ''}`, actionLabel: 'Undo', onAction: undo, icon: 'list' })
      } else {
        const only = entries[0]
        const money = formatMoney(only.amountMinor, only.currency ?? currency)
        const when = describeDay(only.date)
        // With more than one account, say which one it went on, and offer to change it.
        const active = accounts.filter((a) => !a.archived)
        const account = active.length > 1 ? accountOrDefault(paidFrom[0], active) : undefined
        // A card bill typed as spending is the one thing that would be counted twice; offer to make it a payment of the card.
        const cards = active.filter(isCard)
        const cardBill = only.kind === 'expense' && !only.person && lastName === 'Credit Card' && cards.length > 0 && account !== undefined && !isCard(account)
        toast({
          message:
            (only.kind === 'income' ? `Received ${money}` : only.person ? `Sent ${money} to ${only.person.name}` : `Added ${money} to ${lastName}`) +
            (when ? `, ${when}` : '') +
            (account ? `, on ${account.name}` : ''),
          actionLabel: 'Undo',
          onAction: undo,
          // A guess that fell through to Other is the one most worth correcting, and the correction is what gets learned.
          ...(only.kind === 'expense' && !only.person && lastName === 'Other'
            ? {
                secondaryLabel: 'Change',
                onSecondary: () => {
                  const added = dataRef.current.txs.find((t) => t.id === ids[0])
                  if (added) setSheet({ open: true, editing: added, prefill: null, startKind: 'expense' })
                },
              }
            : cardBill
              ? {
                  secondaryLabel: 'Bill payment',
                  onSecondary: () => (cards.length === 1 ? void makeBillPayment(ids[0], cards[0].id) : setAccountPick({ txId: ids[0], mode: 'bill' })),
                  holdMs: 8000,
                }
              : account
                ? { secondaryLabel: 'Account', onSecondary: () => setAccountPick({ txId: ids[0], mode: 'account' }) }
                : {}),
          // Where the money went: the category's own icon and colour, or an arrow in for money received.
          icon: only.kind === 'income' ? 'arrowDown' : only.person ? 'person' : spendIcon(only.merchant, lastName),
          color: only.kind === 'income' ? 'var(--good-text)' : categoryById.get(lastCategoryId)?.color,
        })
      }
      return true
    },
    [currency, toast, accountFor, makeBillPayment],
  )

  // Stable handlers: the screens and the chat bar are memoized and skip renders they don't need.
  const openAdd = useCallback(
    (kind: Transaction['kind'] = 'expense') => setSheet({ open: true, editing: null, prefill: null, startKind: kind }),
    [],
  )
  // The plus on the input bar, and every "add" on a screen, open the quick way to add an expense; the full form is under its "More options".
  const openAddDefault = useCallback(() => setQuick((q) => ({ open: true, n: q.n + 1 })), [])
  const closeQuick = useCallback(() => setQuick((q) => ({ ...q, open: false })), [])
  const moreOptions = useCallback(() => {
    setQuick((q) => ({ ...q, open: false }))
    openAdd('expense')
  }, [openAdd])
  // What goes in the chips, most used first, so the likely one is within reach.
  const quickCategories = useMemo(() => {
    const used = new Map<number, number>()
    for (const t of ledger.expenses) used.set(t.categoryId, (used.get(t.categoryId) ?? 0) + 1)
    return [...ledger.expenseCategories].sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0))
  }, [ledger.expenses, ledger.expenseCategories])
  const learnedFor = useCallback((merchant: string) => learnedCategoryId(merchant, dataRef.current.txs, dataRef.current.categoryById), [])
  const saveQuick = useCallback(
    async (e: QuickEntry) => {
      const { txs, categoryById } = dataRef.current
      try {
        const id = await addTransaction({
          kind: 'expense',
          amountMinor: e.amountMinor,
          currency,
          categoryId: e.categoryId,
          merchant: e.merchant,
          note: '',
          date: e.date,
          // How you usually pay for this name, as when it is typed in the bar.
          paymentMethod: e.merchant ? learnedPaymentMethod(e.merchant, 'expense', txs) : '',
          ...(accountFor(e.merchant, 'expense', null) !== null ? { accountId: accountFor(e.merchant, 'expense', null)! } : {}),
          source: 'manual',
        })
        void attachLocation(id) // no-op unless the user turned location recording on
        setMonth(monthOf(e.date)) // show the month it landed in
        const cat = categoryById.get(e.categoryId)
        const when = describeDay(e.date)
        toast({
          message: `Added ${formatMoney(e.amountMinor, currency)} to ${cat?.name ?? 'Other'}${when ? `, ${when}` : ''}`,
          actionLabel: 'Undo',
          onAction: () => void purgeTransaction(id),
          icon: spendIcon(e.merchant, cat?.name),
          color: cat?.color,
        })
      } catch (err) {
        toast({ message: err instanceof Error ? err.message : 'Couldn’t add that. Try again.' })
        throw err
      }
    },
    [currency, toast],
  )
  const openEdit = useCallback((tx: LedgerTx) => setSheet({ open: true, editing: tx, prefill: null, startKind: 'expense' }), [])
  const openSuggestion = useCallback((s: Suggestion) => setSheet({ open: true, editing: null, prefill: s, startKind: s.kind }), [])

  // The plus on a suggestion: today's date, the usual amount, category and way of paying, saved at once. The toast says
  // what was added and offers Undo, which removes it rather than leaving a copy in the trash.
  const addSuggestion = useCallback(
    async (s: Suggestion) => {
      const { categoryById } = dataRef.current
      const date = localDateString()
      try {
        const id = await addTransaction({
          kind: s.kind,
          amountMinor: s.amountMinor,
          currency,
          categoryId: s.categoryId,
          merchant: s.merchant,
          note: '',
          date,
          paymentMethod: s.paymentMethod,
          source: 'manual',
        })
        void attachLocation(id) // no-op unless the user turned location recording on
        const cat = categoryById.get(s.categoryId)
        const received = s.kind === 'income'
        const money = formatMoney(s.amountMinor, currency)
        toast({
          message: received ? `Received ${money} from ${s.merchant}` : `Added ${s.merchant}, ${money}`,
          actionLabel: 'Undo',
          onAction: () => void purgeTransaction(id),
          icon: received ? 'arrowDown' : spendIcon(s.merchant, cat?.name),
          color: received ? 'var(--good-text)' : cat?.color,
        })
      } catch (err) {
        toast({ message: err instanceof Error ? err.message : 'Couldn’t add that. Try again.' })
        throw err
      }
    },
    [currency, toast],
  )
  const closeSheet = useCallback(() => setSheet((s) => ({ ...s, open: false })), [])

  const newGoal = useCallback(() => setGoalSheet((s) => ({ open: true, goal: null, n: s.n + 1 })), [])
  const editGoal = useCallback((goal: Goal) => setGoalSheet((s) => ({ open: true, goal, n: s.n + 1 })), [])
  const openGoals = useCallback(() => setGoalsOpen(true), [])
  // The round button at the top of a screen: Settings as it is, on its list of pages, not on a page of it.
  const openSettingsList = useCallback(() => {
    setSettingsPage(null)
    go('settings')
  }, [go])
  const closeGoals = useCallback(() => setGoalsOpen(false), [])
  const openCards = useCallback(() => setCardsOpen(true), [])
  const closeCards = useCallback(() => setCardsOpen(false), [])
  const closeGoalSheet = useCallback(() => setGoalSheet((s) => ({ ...s, open: false })), [])
  const goalMoney = useCallback((goal: Goal) => setMoneySheet((s) => ({ open: true, goal, n: s.n + 1 })), [])
  const closeMoneySheet = useCallback(() => setMoneySheet((s) => ({ ...s, open: false })), [])

  // A home-screen shortcut ("Add expense", "Add received") opens the form straight away.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('add')
    if (wanted === 'expense' || wanted === 'income') {
      openAdd(wanted)
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [openAdd])

  const pickCategory = useCallback(
    (id: number) => {
      setCategoryFilter(id)
      setActivityRange(monthRange(monthRef.current))
      go('activity')
    },
    [go],
  )
  // A figure on Home (Today, Yesterday, Last 7 days) counts what was spent, so its transactions are the spending in that period.
  const pickPeriod = useCallback(
    (range: { from: string; to: string }) => {
      setCategoryFilter(null)
      setActivityRange({ ...range, kind: 'expense' })
      go('activity')
    },
    [go],
  )
  const seeAll = useCallback(() => {
    setCategoryFilter(null)
    setActivityRange(null)
    go('activity')
  }, [go])
  // Every button elsewhere that leads to Settings is about money (a balance, a budget), so it opens that page.
  const openSettings = useCallback(() => {
    setSettingsPage('money')
    go('settings')
  }, [go])
  const openInsights = useCallback(() => go('insights'), [go])
  const openUpcoming = useCallback(() => setUpcomingOpen(true), [])
  const openPlan = useCallback(() => setPlanOpen(true), [])
  const closePlan = useCallback(() => setPlanOpen(false), [])
  const openAi = useCallback(() => setAiOpen(true), [])
  const openReels = useCallback(() => setReelsOpen(true), [])
  const closeReels = useCallback(() => setReelsOpen(false), [])
  // The reels button is there once there is some spending to tell a story about.
  const reelsReady = useMemo(() => yearsWithSpending(ledger.expenses).length > 0, [ledger.expenses])
  const closeAi = useCallback(() => setAiOpen(false), [])
  const closeUpcoming = useCallback(() => setUpcomingOpen(false), [])
  const newRule = useCallback(() => setRuleSheet((s) => ({ open: true, rule: null, n: s.n + 1 })), [])
  const editRule = useCallback((rule: Recurring) => setRuleSheet((s) => ({ open: true, rule, n: s.n + 1 })), [])
  const closeRule = useCallback(() => setRuleSheet((s) => ({ ...s, open: false })), [])
  const toggleBalance = useCallback(() => setBalanceShown((s) => !s), [])
  const fillChat = useCallback((text: string) => setDraft((d) => ({ text, n: d.n + 1 })), [])

  return (
    <div className="mx-auto flex h-dvh w-full max-w-xl flex-col pt-[env(safe-area-inset-top)] md:max-w-2xl">
      <PwaBanner pwa={pwa} />

      <main
        className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
        style={{ viewTransitionName: 'tab' }}
      >
        {tab === 'home' && (
          <Home
            ledger={ledger}
            month={month}
            onMonth={setMonth}
            today={today}
            onPickCategory={pickCategory}
            onExample={fillChat}
            onOpenSettings={openSettings}
            onOpenAppSettings={openSettingsList}
            onOpenReels={reelsReady ? openReels : undefined}
            onSeeAll={seeAll}
            balanceShown={balanceShown}
            onToggleBalance={toggleBalance}
            suggestions={placement === 'home' ? suggestions : NO_SUGGESTIONS}
            onSuggestion={openSuggestion}
            onQuickAddSuggestion={addSuggestion}
            onOpenAi={openAi}
            logNudge={logNudge}
            onAdd={openAddDefault}
            onOpenGoals={openGoals}
            onOpenCards={openCards}
            onOpenUpcoming={openUpcoming}
            onOpenPlan={openPlan}
            onPickPeriod={pickPeriod}
            onOpenInsights={openInsights}
          />
        )}
        {tab === 'activity' && (
          <Activity ledger={ledger} today={today} categoryFilter={categoryFilter} onCategoryFilter={setCategoryFilter} initialRange={activityRange} onEdit={openEdit} onOpenSettings={openSettingsList} onOpenReels={reelsReady ? openReels : undefined} />
        )}
        {tab === 'insights' && (
          <Suspense fallback={<ScreenSkeleton label="Insights" />}>
            <Insights ledger={ledger} month={month} onMonth={setMonth} today={today} onOpenSettings={openSettings} onOpenAppSettings={openSettingsList} onOpenReels={reelsReady ? openReels : undefined} onPickCategory={pickCategory} onOpenUpcoming={openUpcoming} onOpenAi={openAi} />
          </Suspense>
        )}
        {tab === 'settings' && (
          <Suspense fallback={<ScreenSkeleton label="Settings" />}>
            <Settings
              ledger={ledger}
              theme={theme.pref}
              onTheme={theme.setPref}
              palette={theme.palette}
              onPalette={theme.setPalette}
              updateReady={pwa.updateReady}
              onApplyUpdate={pwa.applyUpdate}
              onCheckUpdate={pwa.checkNow}
              onShowWhatsNew={showWhatsNew}
              onOpenUpcoming={openUpcoming}
              initialPage={settingsPage}
            />
          </Suspense>
        )}
      </main>

      <div ref={bottomStack}>
        <div className="group pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2 short:pt-1">
          {/* Regulars for right now, one swipe away. Hidden only while the chat box itself has focus
              (the keyboard is up) and on short screens. Not group-focus-within: focusing a chip would
              then hide the row mid-tap and swallow the tap. */}
          {placement === 'input' && suggestions.length > 0 && (
            <section aria-label="Suggested for now" className="mb-2 group-has-[textarea:focus]:hidden short:hidden">
              <SuggestionList
                items={suggestions}
                categoryById={ledger.categoryById}
                currency={ledger.currency}
                onPick={openSuggestion}
                tone="page"
                className="-mx-3 scroll-px-3 px-3 [mask-image:linear-gradient(to_right,black_calc(100%-1.25rem),transparent)]"
              />
            </section>
          )}
          <ChatBar key={draft.n} initialText={draft.text} onSubmit={logFromChat} onOpenForm={openAddDefault} people={ledger.people} accounts={activeAccounts} payWith={payWith} onPayWith={setPayWith} />
        </div>
        <BottomNav current={tab} onSelect={go} goals={ledger.goals} onOpenGoals={openGoals} onSwipe={swipeBar} />
      </div>

      <AddSheet
        open={sheet.open}
        editing={sheet.editing}
        categories={ledger.categories}
        accounts={ledger.accounts}
        people={ledger.people}
        currency={ledger.currency}
        suggestions={sheetSuggestions}
        showSuggestions={placement !== 'off'}
        prefill={sheet.prefill}
        startKind={sheet.startKind}
        onClose={closeSheet}
      />

      <AccountSheet
        open={accountPick !== null}
        onClose={() => setAccountPick(null)}
        title={accountPick?.mode === 'bill' ? 'Which card is it for?' : 'Paid from'}
        value={accountPick?.mode === 'account' ? (ledger.txs.find((t) => t.id === accountPick.txId)?.accountId ?? activeAccounts[0]?.id ?? null) : null}
        options={(accountPick?.mode === 'bill' ? activeAccounts.filter(isCard) : activeAccounts).map((a) => ({ value: a.id as number | null, label: a.name, detail: isCard(a) ? 'Credit card' : undefined }))}
        onPick={(id) => {
          const pick = accountPick
          if (!pick || id === null) return
          if (pick.mode === 'bill') void makeBillPayment(pick.txId, id)
          else {
            const name = ledger.accounts.find((a) => a.id === id)?.name ?? ''
            void updateTransaction(pick.txId, { accountId: id }).then(() => toast({ message: `Moved to ${name}`, icon: 'card' }))
          }
        }}
      />

      <QuickAdd key={`quick-${quick.n}`} open={quick.open} onClose={closeQuick} categories={quickCategories} currency={ledger.currency} today={today} onSave={saveQuick} learned={learnedFor} onMore={moreOptions} />

      <CardsSheet open={cardsOpen} onClose={closeCards} ledger={ledger} today={today} onEdit={openEdit} />

      <GoalsOverview
        open={goalsOpen}
        onClose={closeGoals}
        goals={ledger.goals}
        currency={ledger.currency}
        today={today}
        onNew={newGoal}
        onEdit={editGoal}
        onAddMoney={goalMoney}
      />
      <AiSheet open={aiOpen} onClose={closeAi} ledger={ledger} month={month} today={today} />
      <YearReels open={reelsOpen} onClose={closeReels} ledger={ledger} today={today} />
      <PlanAheadPage open={planOpen} onClose={closePlan} ledger={ledger} today={today} onAdd={newRule} onEdit={editRule} onManage={openUpcoming} />
      <UpcomingSheet open={upcomingOpen} onClose={closeUpcoming} ledger={ledger} today={today} onAdd={newRule} onEdit={editRule} />
      <RuleSheet key={`rule-${ruleSheet.n}`} open={ruleSheet.open} rule={ruleSheet.rule} categories={ledger.categories} accounts={ledger.accounts} currency={ledger.currency} today={today} onClose={closeRule} />
      <GoalSheet key={`goal-${goalSheet.n}`} open={goalSheet.open} goal={goalSheet.goal} today={today} onClose={closeGoalSheet} />
      <GoalMoneySheet key={`money-${moneySheet.n}`} open={moneySheet.open} goal={moneySheet.goal} currency={ledger.currency} onClose={closeMoneySheet} />

      {/* The branded welcome and optional notification setup come before the three questions. */}
      <Intro open={notice === 'welcome' && introSeen === false} onDone={() => void markIntroSeen()} theme={theme.pref} onTheme={theme.setPref} />
      <Welcome open={notice === 'welcome' && introSeen === true} currency={ledger.currency} accounts={ledger.accounts} />
      <WhatsNew open={notice === 'whats-new' || whatsNewByHand} onClose={closeWhatsNew} />
    </div>
  )
}
