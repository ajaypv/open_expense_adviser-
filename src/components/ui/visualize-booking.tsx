// A month as a grid of days, each with a count of what falls on it, and the same things as a list beside or under it.
// Adapted from the "visualize booking" calendar: it takes its days and events as props and wears the app's own colours.
import React, { useId, useMemo, useState, type ReactNode } from 'react';
// `motion` is the current name of framer-motion, with the same API; the app already has it, so it is not installed twice.
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import { ChevronLeft, ChevronRight, Columns3, Grid } from 'lucide-react';

/** One thing on a day: a payment, a purchase, a dose, a workout. */
export interface CalendarEvent {
  id: string;
  title: string;
  /** Top right of its row in the list: a time, an amount. */
  meta?: string;
  /** A line under the title. */
  detail?: string;
  /** A last line, in `tone`, with `icon` before it. */
  foot?: string;
  icon?: ReactNode;
  /** A colour (any CSS colour) for the dot under its day and its last line. */
  tone?: string;
  /** What pressing it does; without it the row is just text. */
  onClick?: () => void;
}

export interface MonthBookingsProps {
  /** The month in view, "YYYY-MM". */
  month: string;
  /** Asked for when the arrows are pressed; without it the component moves between months by itself. */
  onMonthChange?: (month: string) => void;
  /** Events by day, "YYYY-MM-DD". */
  events: Record<string, CalendarEvent[]>;
  /** The first and last month the arrows go to, "YYYY-MM". */
  minMonth?: string;
  maxMonth?: string;
  /** Today, to be ringed. */
  today?: Date;
  /** The day the week starts on: 0 Sunday, 1 Monday. */
  weekStart?: 0 | 1;
  /** The heading over the list. */
  listTitle?: string;
  listHint?: string;
  /** What the list says when the month is empty. */
  emptyText?: string;
  /** What a screen reader hears for a count of things ("payments", "purchases"). */
  noun?: string;
  /** Whether the list shows to start with. */
  defaultList?: boolean;
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const parts = (month: string) => month.split('-').map(Number) as [number, number];
const shift = (month: string, by: number) => {
  const [y, m] = parts(month);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const dayLabel = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
};
const dayLong = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
};

interface Cell {
  key: string;
  day: number;
  inMonth: boolean;
}

function gridOf(month: string, weekStart: 0 | 1): Cell[] {
  const [y, m] = parts(month);
  const first = new Date(y, m - 1, 1).getDay();
  const lead = (first - weekStart + 7) % 7;
  const length = new Date(y, m, 0).getDate();
  const total = Math.ceil((lead + length) / 7) * 7;
  const cells: Cell[] = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(y, m - 1, 1 - lead + i);
    cells.push({ key: keyOf(d.getFullYear(), d.getMonth() + 1, d.getDate()), day: d.getDate(), inMonth: d.getMonth() === m - 1 });
  }
  return cells;
}

const surface = 'bg-surface shadow-[0_0_0_1px_var(--ring)]';

interface DayProps {
  cell: Cell;
  list: CalendarEvent[];
  isToday: boolean;
  selected: boolean;
  active: boolean;
  morph: string;
  noun: string;
  onHover: (key: string | null) => void;
  onPick: (key: string) => void;
}

const Day: React.FC<DayProps> = ({ cell, list, isToday, selected, active, morph, noun, onHover, onPick }) => {
  if (!cell.inMonth) {
    return <div aria-hidden="true" className="h-12 rounded-2xl bg-surface-2/50" />;
  }
  const has = list.length > 0;
  const tones = list.map((e) => e.tone).filter(Boolean).slice(0, 3) as string[];
  const label = has ? `${dayLong(cell.key)}: ${list.length} ${noun}` : dayLong(cell.key);
  return (
    <button
      type="button"
      data-day={cell.key}
      aria-label={label}
      aria-pressed={has ? selected : undefined}
      disabled={!has}
      onPointerEnter={(e) => e.pointerType === 'mouse' && has && onHover(cell.key)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}
      onClick={() => has && onPick(cell.key)}
      className={`relative flex h-12 items-center justify-center rounded-2xl text-sm tabular-nums outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--ink)] ${
        has ? `${surface} cursor-pointer active:scale-95` : 'bg-surface-2/60 text-ink-2'
      } ${selected ? '!bg-surface-2 shadow-[0_0_0_2px_var(--ink)]' : ''} ${isToday && !selected ? 'shadow-[inset_0_0_0_1.5px_var(--ink)]' : ''}`}
    >
      <span className={has ? 'font-semibold text-ink' : ''}>{cell.day}</span>
      {has && !active && (
        <motion.span
          layoutId={`${morph}-${cell.key}`}
          className="absolute bottom-0.5 right-0.5 flex size-[1.125rem] items-center justify-center rounded-full bg-ink text-[10px] font-bold text-bg"
          style={{ borderRadius: 999 }}
        >
          {list.length}
        </motion.span>
      )}
      {has && tones.length > 0 && (
        <span aria-hidden="true" className="absolute bottom-1 left-1.5 flex gap-0.5">
          {tones.map((t, i) => (
            <span key={i} className="size-1.5 rounded-full" style={{ background: t }} />
          ))}
        </span>
      )}
      <AnimatePresence>
        {has && active && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.span
              layoutId={`${morph}-${cell.key}`}
              className="flex size-8 items-center justify-center bg-ink text-xs font-bold text-bg"
              style={{ borderRadius: 999 }}
            >
              {list.length}
            </motion.span>
          </span>
        )}
      </AnimatePresence>
    </button>
  );
};

const MonthBookings = React.forwardRef<HTMLDivElement, MonthBookingsProps>(function MonthBookings(
  {
    month: monthProp,
    onMonthChange,
    events,
    minMonth,
    maxMonth,
    today = new Date(),
    weekStart = 1,
    listTitle = 'This month',
    listHint,
    emptyText = 'Nothing this month.',
    noun = 'things',
    defaultList = true,
    className,
  },
  ref,
) {
  const morph = useId().replace(/:/g, '');
  const [own, setOwn] = useState(monthProp);
  const month = onMonthChange ? monthProp : own;
  const [withList, setWithList] = useState(defaultList);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const active = hovered ?? selected;

  const goTo = (m: string) => {
    setSelected(null);
    setHovered(null);
    if (onMonthChange) onMonthChange(m);
    else setOwn(m);
  };

  const todayKey = keyOf(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const cells = useMemo(() => gridOf(month, weekStart), [month, weekStart]);
  const [y, m] = parts(month);
  const title = new Date(y, m - 1, 1).toLocaleDateString([], { month: 'long' });
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + ((weekStart + i) % 7)).toLocaleDateString([], { weekday: 'short' })), [weekStart]);

  // The days of the month that have something, the day under the finger or chosen first, the rest in order.
  const groups = useMemo(() => {
    const keys = cells.filter((c) => c.inMonth && events[c.key]?.length).map((c) => c.key);
    if (active && keys.includes(active)) return [active, ...keys.filter((k) => k !== active)];
    return keys;
  }, [cells, events, active]);
  const total = groups.reduce((n, k) => n + events[k].length, 0);

  return (
    <LayoutGroup id={morph}>
      <div ref={ref} className={`w-full ${className ?? ''}`}>
        <div className={`${surface} rounded-3xl p-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 truncate text-[1.5rem] font-semibold leading-tight tracking-tight text-ink">
              {title} <span className="font-normal text-ink-2">{y}</span>
            </h2>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="The month before"
                disabled={!!minMonth && month <= minMonth}
                onClick={() => goTo(shift(month, -1))}
                className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-ink active:opacity-70 disabled:opacity-35"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="The month after"
                disabled={!!maxMonth && month >= maxMonth}
                onClick={() => goTo(shift(month, 1))}
                className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-ink active:opacity-70 disabled:opacity-35"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={withList}
                aria-label="Show the list under the calendar"
                onClick={() => setWithList((v) => !v)}
                className="relative ml-1 flex items-center gap-2.5 rounded-xl bg-surface-2 px-2 py-1.5 text-ink-2"
              >
                <Columns3 className="relative z-[2] size-5" aria-hidden="true" />
                <Grid className="relative z-[2] size-5" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 left-0 h-[82%] w-8 rounded-lg bg-surface shadow-[0_0_0_1px_var(--ring)] transition-transform duration-300"
                  style={{ transform: withList ? 'translateY(-50%) translateX(calc(100% + 4px))' : 'translateY(-50%) translateX(2px)' }}
                />
              </button>
            </div>
          </div>

          <div aria-hidden="true" className="mt-3 grid grid-cols-7 gap-1.5">
            {weekdays.map((d, i) => (
              <div key={i} className="rounded-lg bg-surface-2 py-1 text-center text-[11px] font-medium text-ink-2">
                {d}
              </div>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-1.5">
            {cells.map((c) => (
              <Day
                key={c.key}
                cell={c}
                list={events[c.key] ?? []}
                isToday={c.key === todayKey}
                selected={selected === c.key}
                active={active === c.key}
                morph={morph}
                noun={noun}
                onHover={setHovered}
                onPick={(k) => setSelected((cur) => (cur === k ? null : k))}
              />
            ))}
          </div>
        </div>

        {withList && (
          <motion.div className="mt-4" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <div className="mb-2 px-1">
              <h3 className="text-[1.125rem] font-semibold text-ink">{listTitle}</h3>
              {listHint && <p className="text-[0.9375rem] text-ink-2">{listHint}</p>}
            </div>
            {total === 0 ? (
              <p className="px-1 text-[1rem] leading-relaxed text-ink-2">{emptyText}</p>
            ) : (
              <motion.div layout className={`${surface} max-h-[26rem] overflow-y-auto rounded-2xl`}>
                <AnimatePresence initial={false}>
                  {groups.map((k) => (
                    <motion.section
                      key={k}
                      layout
                      aria-label={dayLong(k)}
                      className={`border-b border-line last:border-b-0 ${active === k ? 'bg-surface-2/60' : ''}`}
                    >
                      <p className="px-3.5 pt-2.5 text-[0.8125rem] font-semibold text-ink-2">{`${dayLabel(k)} · ${events[k].length}`}</p>
                      <ul>
                        {events[k].map((e, i) => {
                          const body = (
                            <>
                              <span className="flex items-baseline justify-between gap-3">
                                <span className="min-w-0 truncate text-[1.0625rem] font-semibold text-ink">{e.title}</span>
                                {e.meta && <span className="shrink-0 text-[0.9375rem] font-semibold tabular-nums text-ink">{e.meta}</span>}
                              </span>
                              {e.detail && <span className="block truncate text-[0.9375rem] text-ink-2">{e.detail}</span>}
                              {e.foot && (
                                <span className="mt-0.5 flex items-center gap-1 text-[0.875rem] font-medium" style={{ color: e.tone ?? 'var(--ink-2)' }}>
                                  {e.icon}
                                  {e.foot}
                                </span>
                              )}
                            </>
                          );
                          return (
                            <motion.li
                              key={e.id}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.2, delay: Math.min(i, 6) * 0.04 }}
                            >
                              {e.onClick ? (
                                <button type="button" onClick={e.onClick} className="block w-full px-3.5 py-2 text-left active:bg-surface-2">
                                  {body}
                                </button>
                              ) : (
                                <div className="px-3.5 py-2">{body}</div>
                              )}
                            </motion.li>
                          );
                        })}
                      </ul>
                    </motion.section>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    </LayoutGroup>
  );
});
MonthBookings.displayName = 'MonthBookings';

export default MonthBookings;
