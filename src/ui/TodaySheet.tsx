import { useMemo, useState, type ReactNode } from 'react'
import {
  Briefcase, CalendarCheck, Plus, X, Car, Check, ClipboardCheck, Droplet, Dumbbell, Footprints, ListChecks, Moon, Pill, Receipt, Utensils, Wallet, Wind, type LucideIcon,
} from 'lucide-react'
import { useLedger } from '../data/useLedger'
import { formatMoney, localDateString } from '../db/money'
import { upcomingPayments } from '../insights/upcoming'
import { dayPlan, type PlanItem, type PlanKind } from '../health/data/dayPlan'
import { app } from '../health/core/store'
import { Dialog } from './Dialog'
import { paymentName, shortDay } from './upcomingText'

const KIND_ICON: Record<PlanKind, LucideIcon> = {
  meal: Utensils, water: Droplet, walk: Footprints, dose: Pill, checkin: ClipboardCheck, bed: Moon, breathe: Wind, gym: Dumbbell, office: Briefcase, commute: Car,
}

interface Row {
  id: string
  area: 'Money' | 'Health' | 'Mine'
  icon: LucideIcon
  title: string
  detail: string
  done: boolean
  /** Needs attention now: due today, late, or its time has come. */
  hot: boolean
  /** Something logged rather than something to do: listed, but not counted in the progress. */
  log?: boolean
  /** Your own to-do: it can be ticked and removed. */
  onToggle?: () => void
  onRemove?: () => void
}

interface Task { id: number; text: string; done: boolean; /** Day it was ticked (YYYY-MM-DD). */ doneOn?: string }
const KEY = 'today.tasks'
const readTasks = (): Task[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
const saveTasks = (t: Task[]) => { try { localStorage.setItem(KEY, JSON.stringify(t)) } catch { /* blocked */ } }

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function healthRows(items: PlanItem[]): Row[] {
  return items
    .filter((i) => i.kind !== 'bed' && i.kind !== 'breathe')
    .map((i) => ({
      id: `h-${i.id}`,
      area: 'Health' as const,
      icon: KIND_ICON[i.kind] ?? Check,
      title: i.title,
      detail: i.state === 'done' ? i.detail || clock(i.at) : i.state === 'missed' ? `Missed · ${clock(i.at)}` : clock(i.at),
      done: i.state === 'done',
      hot: i.state === 'now' || i.state === 'missed',
    }))
}

/** Everything for today from Money and Health in one list: what is still to do, and what is done. */
function TodayBody({ today }: { today: Date }) {
  const ledger = useLedger()
  const { currency, rates, categoryById } = ledger
  const todayKey = localDateString(today)
  const [tasks, setTasks] = useState<Task[]>(() => readTasks().filter((t) => !t.done || t.doneOn === todayKey))
  const [text, setText] = useState('')
  const update = (next: Task[]) => { setTasks(next); saveTasks(next) }
  const add = () => {
    const v = text.trim()
    if (!v) return
    update([{ id: Date.now(), text: v.slice(0, 120), done: false }, ...tasks])
    setText('')
  }

  const rows = useMemo(() => {
    const out: Row[] = []
    const dues = upcomingPayments(ledger.recurring, todayKey, 3, { currency, rates })
    for (const p of dues) {
      out.push({
        id: `m-${p.key}`,
        area: 'Money',
        icon: Receipt,
        title: `${p.kind === 'income' ? 'Receive' : 'Pay'} ${paymentName(p, categoryById.get(p.rule.categoryId)?.name)}`,
        detail: `${formatMoney(p.amountMinor, currency)} · ${p.overdue ? 'late' : p.daysLeft === 0 ? 'today' : shortDay(p.date, today)}`,
        done: false,
        hot: p.overdue || p.daysLeft === 0,
      })
    }
    for (const t of ledger.txs.filter((x) => x.date === todayKey && x.kind !== 'transfer').sort((a, b) => b.createdAt - a.createdAt)) {
      out.push({
        id: `t-${t.id}`,
        area: 'Money',
        icon: Wallet,
        title: `${t.kind === 'income' ? 'Received' : 'Spent'} ${formatMoney(t.amountMinor, currency)}`,
        detail: t.merchant || categoryById.get(t.categoryId)?.name || 'Logged',
        done: true,
        hot: false,
        log: true,
      })
    }
    return out
  }, [ledger.recurring, ledger.txs, categoryById, currency, rates, todayKey, today])

  const healthData = app.data
  const health = useMemo(() => (healthData ? healthRows(dayPlan(healthData, today.getTime())) : []), [healthData, today])
  const mine: Row[] = tasks.map((t) => ({
    id: 'u-' + t.id, area: 'Mine', icon: ListChecks, title: t.text, detail: t.done ? 'Done' : 'Your to-do', done: t.done, hot: false,
    onToggle: () => update(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done, doneOn: x.done ? undefined : todayKey } : x))),
    onRemove: () => update(tasks.filter((x) => x.id !== t.id)),
  }))
  const all = [...mine, ...rows, ...health]
  const logged = all.filter((r) => r.log)
  // Late and due-now first, then by the order they were built (health already is by time).
  const todo = all.filter((r) => !r.done).sort((a, b) => Number(b.hot) - Number(a.hot))
  const done = all.filter((r) => r.done && !r.log)
  const total = todo.length + done.length
  const pct = total ? Math.round((done.length / total) * 100) : 0

  return (
    <>
      <form className="mt-4 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="Add something to do today" aria-label="Add a to-do" enterKeyHint="done" className="min-h-11 min-w-0 flex-1 rounded-full bg-surface-2 px-4 shadow-[inset_0_0_0_1px_var(--ring)] outline-none placeholder:text-ink-2 focus-visible:shadow-[inset_0_0_0_2px_var(--ink)]" />
        <button type="submit" aria-label="Add" disabled={!text.trim()} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-btn text-btn-ink transition-transform active:scale-95 disabled:opacity-40"><Plus size={20} aria-hidden="true" /></button>
      </form>
      <div className="mt-4 rounded-3xl bg-surface-2/60 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-lg font-medium">{total === 0 ? 'Nothing planned' : todo.length === 0 ? 'All done for today' : `${todo.length} to do`}</p>
          {total > 0 && <p className="text-sm text-ink-2">{done.length} of {total} done</p>}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Done today">
          <div className="h-full rounded-full bg-btn transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <Group title="To do" empty="Nothing left. Add a to-do above, or enjoy the day." rows={todo} />
      <Group title="Done" empty="Nothing done yet today." rows={done} />
      {logged.length > 0 && <Group title="Logged today" empty="" rows={logged} />}
      {!healthData && <p className="mt-5 text-sm text-ink-2">Open Health once today to see its plan here too.</p>}
    </>
  )
}

function Group({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <section className="mt-5" aria-label={title}>
      <h3 className="text-sm font-medium text-ink-2">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-ink-2">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--ring)] rounded-3xl bg-surface-2/60">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <button
                type="button"
                disabled={!r.onToggle}
                onClick={r.onToggle}
                aria-label={r.onToggle ? (r.done ? 'Mark not done: ' : 'Mark done: ') + r.title : undefined}
                className={[
                  'flex size-9 shrink-0 items-center justify-center rounded-full',
                  r.done ? 'bg-btn text-btn-ink' : r.hot ? 'bg-surface text-ink shadow-[0_0_0_2px_var(--ink)]' : 'bg-surface text-ink-2 shadow-[0_0_0_1px_var(--ring)]',
                ].join(' ')}
              >
                {r.done ? <Check size={17} /> : <r.icon size={17} />}
              </button>
              <span className="min-w-0 flex-1">
                <span className={['block truncate', r.done ? 'text-ink-2' : 'font-medium'].join(' ')}>{r.title}</span>
                <span className="block truncate text-sm text-ink-2">{r.detail}</span>
              </span>
              {r.onRemove && <button type="button" onClick={r.onRemove} aria-label={'Remove ' + r.title} className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-2 active:opacity-60"><X size={16} aria-hidden="true" /></button>}
              <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-xs text-ink-2 shadow-[0_0_0_1px_var(--ring)]">{r.area}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The round button for the middle of the header: a calendar with today's date, which opens the day's to-do list from Money and Health together. */
export function TodayButton(): ReactNode {
  const [open, setOpen] = useState(false)
  const today = new Date()
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(today)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Today, ${date}`}
        aria-haspopup="dialog"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink shadow-[inset_0_0_0_1px_var(--ring)] transition-transform active:scale-95 [@media(hover:hover)]:hover:bg-surface-2/80"
      >
        <CalendarCheck size={19} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} labelledBy="today-title">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="today-title" className="type-headline">Today</h2>
            <p className="text-ink-2">{date}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded-full bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">Close</button>
        </div>
        {open && <TodayBody today={today} />}
      </Dialog>
    </>
  )
}
