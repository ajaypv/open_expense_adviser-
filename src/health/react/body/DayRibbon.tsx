import { useState } from 'react'
import { haptics } from '../../core/haptics'
import { startOfDay } from '../../core/util'
import type { Driver } from '../../data/drivers'
import * as Food from '../../data/food'
import type { AppData } from '../../data/health'
import { fmtMinutes } from '../../data/metrics'
import type { RegionId } from '../../data/nutrients'
import { currentWalking } from '../../data/walking'
import { HealthIcon } from '../../ui/HealthIcon'

const DAY_MS = 86_400_000
const W = 360
const H = 164
const X0 = 16
const X1 = 344
const AXIS = 98
const TICKS: [number, string][] = [[0, '12a'], [6, '6a'], [12, '12p'], [18, '6p']]

/**
 * Today as a ribbon, midnight to midnight: the night's sleep as a bar along the top, steps hour by hour rising from the line, workouts just
 * under it, meals as dots, and "Now" where the day has got to. It shows what led to the way the body is: a short night, a long gap before
 * lunch. Under it, every driver as a figure that can be tapped, to bring it up on the body. Folded by default.
 */
export function DayRibbon({ data, drivers, numbers, focus, onFocus }: { data: AppData; drivers: Driver[]; numbers: Map<RegionId, number>; focus: RegionId | null; onFocus: (region: RegionId) => void }) {
  const [open, setOpen] = useState(false)
  const now = Date.now()
  const start = startOfDay(new Date(now)).getTime()
  const x = (ms: number) => X0 + Math.min(1, Math.max(0, (ms - start) / DAY_MS)) * (X1 - X0)
  const hourW = (X1 - X0) / 24

  // The night that ended today, as far as midnight (the part before it belongs to yesterday).
  const night = data.sleep.find((s) => new Date(s.end).getTime() > start)
  const sleepFrom = night ? Math.max(start, new Date(night.start).getTime()) : 0
  const sleepTo = night ? new Date(night.end).getTime() : 0

  const hourly = currentWalking()?.hourly ?? []
  const peak = Math.max(1, ...hourly.map((v) => v ?? 0))
  const workouts = data.workouts.filter((w) => new Date(w.startDate).getTime() >= start)
  const meals = Food.inRange(start, start + DAY_MS).sort((a, b) => a.at - b.at)

  const empty = !night && !hourly.some((v) => (v ?? 0) > 0) && !workouts.length && !meals.length
  const watch = drivers.filter((d) => d.tone === 'watch').length
  const summary = [
    night ? `slept ${fmtMinutes(night.asleepMinutes)}` : null,
    hourly.some((v) => (v ?? 0) > 0) ? 'steps by the hour' : null,
    workouts.length ? `${workouts.length} workout${workouts.length > 1 ? 's' : ''}` : null,
    meals.length ? `${meals.length} meal${meals.length > 1 ? 's' : ''}` : null,
  ]
    .filter(Boolean)
    .join(', ')

  // Meal names under their dots, skipping one that would land on the one before it.
  let lastLabel = -1e9
  const label = (ms: number, name: string) => {
    const at = x(ms)
    if (at - lastLabel < 56) return null
    lastLabel = at
    return { at, text: name.length > 9 ? `${name.slice(0, 8)}…` : name }
  }

  return (
    <section aria-label="Your day so far">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          haptics.select()
          setOpen((o) => !o)
        }}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-left active:opacity-80"
      >
        <span className="text-sm font-semibold text-ink">Your day so far</span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm text-ink-2">
          {watch ? `${watch} to look at` : 'All going well'}
          <HealthIcon name="chevron" size={16} className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
        </span>
      </button>

      {open && (
        <div className="mt-3">
          {empty ? (
            <p className="text-sm text-ink-2">Nothing recorded yet today. Sleep, steps and meals will fill this in as the day goes on.</p>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Today: ${summary}`} className="block h-auto w-full overflow-visible">
              <line x1={X0} x2={X1} y1={AXIS} y2={AXIS} stroke="var(--line)" strokeWidth="1.5" />
              {TICKS.map(([h, t]) => (
                <g key={t}>
                  <line x1={X0 + (h / 24) * (X1 - X0)} x2={X0 + (h / 24) * (X1 - X0)} y1={AXIS} y2={AXIS + 4} stroke="var(--line)" />
                  <text x={X0 + (h / 24) * (X1 - X0)} y={H - 2} textAnchor="middle" fontSize="11" fill="var(--ink-2)">
                    {t}
                  </text>
                </g>
              ))}

              {night && (
                <g>
                  <text x={Math.min(x(sleepFrom), W - 90)} y="16" fontSize="12" fontWeight="600" fill="var(--ink)">
                    {`Sleep ${fmtMinutes(night.asleepMinutes)}`}
                  </text>
                  <rect x={x(sleepFrom)} y="22" width={Math.max(8, x(sleepTo) - x(sleepFrom))} height="16" rx="8" fill="var(--h-sleep)" />
                </g>
              )}

              {hourly.map((v, h) =>
                v && v > 0 ? (
                  <rect key={h} x={X0 + h * hourW + 1} y={AXIS - (6 + 40 * Math.min(1, v / peak))} width={hourW - 2.5} height={6 + 40 * Math.min(1, v / peak)} rx="2.5" fill="var(--h-activity)" opacity="0.9" />
                ) : null,
              )}

              {workouts.map((w) => (
                <rect key={w.startDate} x={x(new Date(w.startDate).getTime())} y={AXIS + 8} width={Math.max(6, x(new Date(w.endDate).getTime()) - x(new Date(w.startDate).getTime()))} height="8" rx="4" fill="none" stroke="var(--h-activity)" strokeWidth="2" />
              ))}

              {meals.map((m) => {
                const l = label(m.at, m.name)
                return (
                  <g key={m.id}>
                    <circle cx={x(m.at)} cy={AXIS + 34} r="5" fill="var(--h-nutrition)" />
                    {l && (
                      <text x={l.at} y={AXIS + 56} textAnchor="middle" fontSize="11" fill="var(--ink-2)">
                        {l.text}
                      </text>
                    )}
                  </g>
                )
              })}

              <line x1={x(now)} x2={x(now)} y1="28" y2={AXIS + 40} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 3" />
              {/* Skipped in the small hours, when it would land on the word "Sleep". */}
              {(!night || x(now) > 110) && (
                <text x={Math.min(W - 18, Math.max(18, x(now)))} y="16" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">
                  Now
                </text>
              )}
            </svg>
          )}

          {/* Every driver as a figure; one tap brings it up on the body. */}
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {drivers.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-pressed={focus === d.region}
                  onClick={() => {
                    haptics.tap()
                    onFocus(d.region)
                  }}
                  className={`inline-flex min-h-9 items-center gap-1.5 text-[0.8125rem] text-ink ${focus === d.region ? 'font-semibold underline underline-offset-4' : ''}`}
                >
                  <i
                    aria-hidden="true"
                    className={`flex items-center justify-center rounded-full text-[0.6875rem] font-bold leading-none text-[var(--bg)] ${numbers.has(d.region) ? 'size-[1.125rem]' : 'size-2'} ${d.tone === 'watch' ? 'bg-[var(--pin-watch)]' : 'bg-[var(--pin-good)]'}`}
                  >
                    {numbers.get(d.region)}
                  </i>
                  <span>{`${d.title} ${d.value}`}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
