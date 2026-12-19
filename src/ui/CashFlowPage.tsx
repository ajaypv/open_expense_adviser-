import { useEffect, useMemo, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { SankeyChart } from '../components/charts/sankey-chart'
import { SankeyChartPlot } from '../components/charts/sankey-chart/plot'
import { SankeyChartTooltip } from '../components/charts/sankey-chart/tooltip'
import { useDisplay } from '../data/display'
import type { useLedger } from '../data/useLedger'
import { formatMoney, formatMoneyCompact, localDateString } from '../db/money'
import { monthLabel, monthOf, type MonthKey } from '../insights/aggregates'
import { buildCashFlow, buildYearFlow, SAVED, SPENT, type CashFlow, type MonthLine } from '../insights/cashFlow'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { MonthSwitcher } from './MonthSwitcher'
import { VerticalFlow } from './VerticalFlow'

type Ledger = ReturnType<typeof useLedger>

interface Props {
  open: boolean
  onClose: () => void
  ledger: Ledger
  today: Date
  /** The month the app is showing; the page starts on it and the person can move to another. */
  month: MonthKey
}

const card = 'rounded-3xl bg-surface shadow-[0_0_0_1px_var(--ring)]'

function Figure({ label, value, short, tone }: { label: string; value: string; /** The amount in short form, used on the narrowest phones where the whole one would be cut off. */ short: string; tone?: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-2xl bg-surface-2 px-3 py-3">
      <p className="truncate text-xs text-ink-2">{label}</p>
      <p className="type-figure mt-0.5 whitespace-nowrap text-[1.125rem] min-[380px]:text-[1.25rem]" style={tone ? { color: tone } : undefined}>
        <span className="min-[380px]:hidden">{short}</span>
        <span className="hidden min-[380px]:inline">{value}</span>
      </p>
    </div>
  )
}

/**
 * The month in one picture (a Sankey): what came in on the left, the money in the middle, and on the right where it went: each spending
 * category, and what was kept. Under the title a month switcher, over the chart the three figures in plain words. Everything is worked out on the phone from
 * what has been logged; money moved between your own accounts is in neither side.
 */
export function CashFlowPage({ open, onClose, ledger, today, month: initial }: Props) {
  useDisplay() // amounts are masked or regrouped by display settings
  const [month, setMonth] = useState<MonthKey>(initial)
  const [span, setSpan] = useState<'month' | 'year'>('month')
  // Across: the sideways chart. Down: the same flow running down the page.
  const [dir, setDir] = useState<'across' | 'down'>('across')
  // Each time the page opens it starts on the month the app is showing.
  useEffect(() => {
    if (open) {
      setMonth(initial)
      setSpan('month')
    }
  }, [open, initial])
  const currentMonth = localDateString(today).slice(0, 7)
  const { expenses, income, categoryById, currency } = ledger
  const money = (m: number) => formatMoney(m, currency)
  // The three tiles are narrow: a long amount is shown short (₹2.2L) so it is not cut off.
  const fig = (m: number) => (money(m).length > 7 ? formatMoneyCompact(m, currency) : money(m))
  const short = (m: number) => formatMoneyCompact(m, currency)
  const activeMonths = useMemo(() => new Set([...expenses, ...income].map((t) => monthOf(t.date))), [expenses, income])
  const year = month.slice(0, 4)
  const period = span === 'year' ? year : month
  // A year runs from January to the last month shown: this one for this year, December for an earlier one.
  const lastMonth = year === currentMonth.slice(0, 4) ? Number(currentMonth.slice(5)) : 12
  const flow: CashFlow & { months?: MonthLine[] } = useMemo(
    () => (span === 'year' ? buildYearFlow(expenses, income, categoryById, year, lastMonth) : buildCashFlow(expenses, income, categoryById, period)),
    [span, expenses, income, categoryById, year, lastMonth, period],
  )
  const moveYear = (d: number) => setMonth(`${Number(year) + d}-${month.slice(5)}`)
  // The small ones are too thin to read in the picture, so each place the money went is also listed with its amount and share.
  const where = useMemo(() => {
    const base = flow.receivedMinor + flow.shortfallMinor
    const color = new Map(flow.nodes.map((n) => [n.id, n] as const))
    return flow.links
      .filter((l) => l.source === SPENT || l.target === SAVED)
      .reduce<typeof flow.links>((all, l) => {
        // Saved can come from many months: one row for all of it.
        const same = all.find((x) => x.target === l.target)
        if (same) same.value += l.value
        else all.push({ ...l })
        return all
      }, [])
      .map((l) => ({ id: l.target, label: color.get(l.target)?.description ?? color.get(l.target)?.label ?? '', color: color.get(l.target)?.color ?? '#8b95a5', value: l.value, share: base > 0 ? Math.round((l.value / base) * 100) : 0 }))
  }, [flow])
  const name = span === 'year' ? (year === currentMonth.slice(0, 4) ? `${year} so far` : year) : monthLabel(month)
  const empty = flow.links.length === 0

  // Over: in a month, spending went past income. In a year, some months kept money and others went over, so each is said.
  const over = flow.shortfallMinor > 0 && flow.savedMinor === 0
  const summary = empty
    ? ''
    : span === 'year'
      ? `${flow.savedMinor > 0 ? `The months that saved put away ${money(flow.savedMinor)}` : 'No month kept money'}${flow.shortfallMinor > 0 ? `; ${flow.savedMinor > 0 ? 'the others' : 'they'} went ${money(flow.shortfallMinor)} over what came in` : ''}.`
      : over
        ? `You spent ${money(flow.spentMinor)}, ${money(flow.shortfallMinor)} more than came in${flow.receivedMinor > 0 ? ` (${money(flow.receivedMinor)})` : ''}.`
        : `You kept ${money(flow.savedMinor)} of the ${money(flow.receivedMinor)} that came in${flow.ratePct !== null ? `, ${flow.ratePct}%` : ''}.`

  const spanTabs = (
    <Tabs<string> variant="pill" value={span} onValueChange={(v) => setSpan(v as 'month' | 'year')} className="ai-scope">
      <TabsList aria-label="Period shown">
        <TabsTrigger value="month" className="min-h-10 px-4 text-sm">
          Month
        </TabsTrigger>
        <TabsTrigger value="year" className="min-h-10 px-4 text-sm">
          Year
        </TabsTrigger>
      </TabsList>
    </Tabs>
  )

  const dirTabs = (
    <Tabs<string> variant="pill" value={dir} onValueChange={(v) => setDir(v as 'across' | 'down')} className="ai-scope">
      <TabsList aria-label="Direction of the flow">
        <TabsTrigger value="across" className="min-h-10 px-3 text-sm">
          Across
        </TabsTrigger>
        <TabsTrigger value="down" className="min-h-10 px-3 text-sm">
          Down
        </TabsTrigger>
      </TabsList>
    </Tabs>
  )

  return (
    <Dialog open={open} onClose={onClose} labelledBy="flow-title" variant="page">
      <div className="mx-auto w-full max-w-xl px-5 pb-[max(3rem,env(safe-area-inset-bottom))]">
        <header className="sticky top-0 z-10 -mx-5 flex items-center justify-between gap-3 bg-bg/80 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md">
          <div className="min-w-0">
            <h2 id="flow-title" className="type-title">
              Money flow
            </h2>
            <p className="truncate text-xs text-ink-2">Income, spending and savings</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2">
            <Icon name="close" />
          </button>
        </header>

        {open && (
          <div className="mt-2">
            {span === 'month' ? (
              <MonthSwitcher month={month} currentMonth={currentMonth} onChange={setMonth} activeMonths={activeMonths} />
            ) : (
              <div className="flex items-center justify-between gap-3 py-1">
                <p className="type-title">{year}</p>
                <div className="flex items-center rounded-full bg-surface shadow-[0_0_0_1px_var(--ring)]">
                  <button type="button" onClick={() => moveYear(-1)} aria-label="Previous year" className="flex size-11 items-center justify-center rounded-full hover:bg-surface-2">
                    <Icon name="chevLeft" size={20} />
                  </button>
                  <button type="button" onClick={() => moveYear(1)} disabled={Number(year) >= Number(currentMonth.slice(0, 4))} aria-label="Next year" className="flex size-11 items-center justify-center rounded-full hover:bg-surface-2 disabled:opacity-30">
                    <Icon name="chevRight" size={20} />
                  </button>
                </div>
              </div>
            )}

            {empty ? (
              <section className={`${card} mt-4 p-5`}>
                <div className="mb-3">{spanTabs}</div>
                <p className="text-lg font-medium">{`Nothing logged in ${name}.`}</p>
                <p className="mt-1 text-ink-2">Log what comes in and what you spend, and the flow draws itself here.</p>
              </section>
            ) : (
              <>
                <section aria-label={`${name} in figures`} className="mt-4 flex gap-2">
                  <Figure label="Came in" value={fig(flow.receivedMinor)} short={short(flow.receivedMinor)} tone="var(--success)" />
                  <Figure label="Spent" value={fig(flow.spentMinor)} short={short(flow.spentMinor)} />
                  <Figure label={over ? 'Over by' : 'Saved'} value={fig(over ? flow.shortfallMinor : flow.savedMinor)} short={short(over ? flow.shortfallMinor : flow.savedMinor)} tone={over ? 'var(--danger)' : 'var(--success)'} />
                </section>
                <p className="mt-3 text-[0.9375rem] text-ink" aria-live="polite">
                  {summary}
                </p>

                {/* In the app's own colours, so it is light on a light theme and dark on a dark one (the label outline matches the card). */}
                <section className="ai-scope -mx-2 mt-4 rounded-3xl bg-surface p-2 shadow-[0_0_0_1px_var(--ring)]" style={{ ['--background' as string]: 'var(--surface)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {spanTabs}
                    {dirTabs}
                  </div>
                  {dir === 'down' ? (
                    <VerticalFlow key={`${period}-down`} label={`Money flow for ${name}`} nodes={flow.nodes} links={flow.links} formatValue={(v) => formatMoneyCompact(v, currency)} />
                  ) : (
                  <SankeyChart
                    key={period}
                    label={`Money flow for ${name}`}
                    nodes={flow.nodes}
                    links={flow.links}
                    formatValue={(v) => formatMoneyCompact(v, currency)}
                    nodePadding={18}
                    nodeWidth={14}
                    className="mt-3"
                  >
                    <SankeyChartPlot className="h-[28rem] min-w-[17rem]" showValues />
                    <SankeyChartTooltip />
                  </SankeyChart>
                  )}
                </section>
                {flow.months && flow.months.length > 0 && (
                  <section aria-label={`${year} month by month`} className={`${card} mt-4 p-5`}>
                    <h3 className="text-[0.9375rem] font-medium text-ink-2">Month by month</h3>
                    <ul className="mt-2 flex flex-col divide-y divide-line">
                      {flow.months.map((m) => (
                        <li key={m.month} className="flex min-h-14 items-center justify-between gap-3 py-2">
                          <div className="min-w-0">
                            <p className="font-medium">{m.name}</p>
                            <p className="text-sm text-ink-2">{`${money(m.receivedMinor)} in · ${money(m.spentMinor)} out`}</p>
                          </div>
                          <b className="num shrink-0 text-right font-semibold" style={{ color: m.savedMinor > 0 ? 'var(--success)' : undefined }}>
                            {m.savedMinor > 0 ? `+${money(m.savedMinor)}` : m.spentMinor > m.receivedMinor ? `−${money(m.spentMinor - m.receivedMinor)}` : money(0)}
                          </b>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-ink-2">The last figure is what that month kept (+) or went over by (−).</p>
                  </section>
                )}
                <section aria-label={`Where ${name} went`} className={`${card} mt-4 p-5`}>
                  <h3 className="text-[0.9375rem] font-medium text-ink-2">Where it went</h3>
                  <ul className="mt-2 flex flex-col divide-y divide-line">
                    {where.map((r) => (
                      <li key={r.id} className="flex min-h-11 items-center gap-3 py-2">
                        <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: r.color }} />
                        <span className="min-w-0 flex-1 truncate">{r.label}</span>
                        <span className="text-sm text-ink-2">{r.share === 0 && r.value > 0 ? '<1%' : `${r.share}%`}</span>
                        <b className="num w-24 text-right font-semibold">{money(r.value)}</b>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-ink-2">Shares are of the money that came in.</p>
                </section>
                <p className="mt-3 text-sm text-ink-2">
                  Tap a block or a band for its amount. Small categories are folded into “Other”.
                  {flow.shortfallMinor > 0 && ' “Earlier money” is what covered the part of spending that this month’s income did not.'}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
