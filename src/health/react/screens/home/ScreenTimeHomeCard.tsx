/**
 * Home Screen Time & Digital Balance card:
 * - Compact view: today's total screen time with split target/overflow bar (vertical goal tick + amber spillover),
 *   contextual AI suggestion, and top app icon chips.
 * - Expanded sheet (portaled above bottom nav at z-[100]): Today vs Yesterday momentum,
 *   Last night before bed card, per-app limit bars with vertical aim tick & amber overflow,
 *   passive audio tagging (Spotify), and 1-tap wind-down reminder toggle.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  RiArrowRightSLine,
  RiChromeLine,
  RiCloseLine,
  RiFacebookCircleLine,
  RiGamepadLine,
  RiInstagramLine,
  RiMoonLine,
  RiNetflixLine,
  RiRedditLine,
  RiRefreshLine,
  RiSmartphoneLine,
  RiSnapchatLine,
  RiSpotifyLine,
  RiTelegramLine,
  RiTwitterXLine,
  RiWhatsappLine,
  RiYoutubeLine,
} from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { ScreenTime, screenTimeSupported } from '@/native/screenTime'
import { haptics } from '../../../core/haptics'
import { DEMO } from '../../../core/util'
import type { AppData } from '../../../data/health'
import {
  onScreenTimeCtx,
  refreshScreenTimeContext,
  screenTimeCtxOn,
  screenTimeCtxVersion,
  screenTimeLoading,
  screenTimeSnapshot,
  setScreenTimeCtxOn,
} from '../../../data/screenTimeContext'

const DAILY_LIMIT_MS = 2.5 * 3_600_000 // 2h 30m healthy default target
const BEDTIME_LIMIT_MS = 30 * 60_000 // 30m in the hour before sleep
const WINDDOWN_KEY = 'h2ai.screentime.winddown'

function fmtShort(ms: number): string {
  if (ms > 0 && ms < 60_000) return '<1m'
  const minutes = Math.round(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  const rem = minutes % 60
  if (hours === 0) return `${rem}m`
  if (rem === 0) return `${hours}h`
  return `${hours}h ${rem}m`
}

function isAudioApp(packageName: string, label: string): boolean {
  const key = `${packageName} ${label}`.toLowerCase()
  return key.includes('spotify') || key.includes('music') || key.includes('podcast') || key.includes('audible')
}

function suggestedLimitMs(durationMs: number): number {
  const mins = Math.round(durationMs / 60_000)
  if (mins <= 20) return Math.max(10, mins) * 60_000
  return Math.max(15, Math.round((mins * 0.65) / 5) * 5) * 60_000
}

function appIcon(packageName: string, label: string): typeof RiSmartphoneLine | null {
  const key = `${packageName} ${label}`.toLowerCase()
  if (key.includes('instagram')) return RiInstagramLine
  if (key.includes('youtube')) return RiYoutubeLine
  if (key.includes('whatsapp')) return RiWhatsappLine
  if (key.includes('chrome')) return RiChromeLine
  if (key.includes('spotify')) return RiSpotifyLine
  if (key.includes('reddit')) return RiRedditLine
  if (key.includes('twitter') || key.includes('com.twitter') || label.trim().toLowerCase() === 'x') {
    return RiTwitterXLine
  }
  if (key.includes('snapchat')) return RiSnapchatLine
  if (key.includes('netflix')) return RiNetflixLine
  if (key.includes('telegram')) return RiTelegramLine
  if (key.includes('facebook')) return RiFacebookCircleLine
  if (key.includes('game') || key.includes('pubg') || key.includes('clash') || key.includes('bgmi')) {
    return RiGamepadLine
  }
  return null
}

function AppIconBadge({
  packageName,
  label,
  size = 'md',
}: {
  packageName: string
  label: string
  size?: 'sm' | 'md'
}) {
  const Icon = appIcon(packageName, label)
  const boxCls = size === 'sm' ? 'size-6 rounded-lg text-[10px]' : 'size-8 rounded-xl text-[12px]'
  const iconCls = size === 'sm' ? 'size-3.5' : 'size-4'
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-ink/10 font-bold text-text-primary/85 ${boxCls}`}
    >
      {Icon ? <Icon className={iconCls} /> : label.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

function SplitLimitBar({
  value,
  limit,
  maxScale,
  ariaLabel,
}: {
  value: number
  limit: number
  maxScale: number
  ariaLabel: string
}) {
  const denom = Math.max(1, maxScale)
  const limitPct = Math.min(92, Math.max(8, (limit / denom) * 100))
  const valuePct = Math.min(100, (value / denom) * 100)
  const basePct = Math.min(valuePct, limitPct)
  const overflowPct = Math.max(0, valuePct - limitPct)

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(value / 60_000)}
      aria-valuemin={0}
      aria-valuemax={Math.round(limit / 60_000)}
      className="relative h-2 w-full overflow-hidden rounded-full bg-ink/15"
    >
      <div
        className="absolute inset-y-0 left-0 rounded-l-full"
        style={{ width: `${basePct}%`, backgroundColor: '#38BDF8' }}
      />
      {overflowPct > 0 && (
        <div
          className="absolute inset-y-0 rounded-r-full"
          style={{ left: `${limitPct}%`, width: `${overflowPct}%`, backgroundColor: '#F59E0B' }}
        />
      )}
      <span
        aria-hidden="true"
        className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-ink/85"
        style={{ left: `${limitPct}%` }}
      />
    </div>
  )
}

function readWindDown(): boolean {
  try {
    return localStorage.getItem(WINDDOWN_KEY) !== '0'
  } catch {
    return true
  }
}

export function ScreenTimeHomeCard({ data }: { data: AppData }) {
  const reduce = useReducedMotion() ?? false
  const [open, setOpen] = useState(false)
  const [windDownOn, setWindDownOn] = useState<boolean>(readWindDown)
  useSyncExternalStore(onScreenTimeCtx, screenTimeCtxVersion)

  const supported = screenTimeSupported() || DEMO
  const enabled = screenTimeCtxOn()
  const snap = screenTimeSnapshot()
  const busy = screenTimeLoading()

  useEffect(() => {
    if (screenTimeSupported() && !DEMO && enabled && !snap && !busy) {
      void refreshScreenTimeContext(data.sleep ?? [])
    }
  }, [enabled, snap, busy, data.sleep])

  const totalMs = snap?.today?.totalMs ?? 0
  const yestMs = snap?.yesterday?.totalMs ?? null
  const bedtimeMs = snap?.lastNight?.screenOnMs ?? null
  const deltaVsYest = yestMs !== null ? totalMs - yestMs : null
  const sortedApps = snap?.today?.apps
    ? snap.today.apps
        .filter((a) => a.durationMs >= 60_000)
        .slice()
        .sort((a, b) => b.durationMs - a.durationMs)
    : []
  const overDaily = totalMs > DAILY_LIMIT_MS
  const overMs = Math.max(0, totalMs - DAILY_LIMIT_MS)
  const homeBarMax = Math.max(DAILY_LIMIT_MS * 1.1, totalMs * 1.04)
  const goalPct = Math.min(92, Math.max(8, (DAILY_LIMIT_MS / Math.max(1, homeBarMax)) * 100))

  const toggleWindDown = (checked: boolean) => {
    haptics.select()
    setWindDownOn(checked)
    try {
      localStorage.setItem(WINDDOWN_KEY, checked ? '1' : '0')
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-5 transition active:scale-[0.99]">
        <button
          type="button"
          onClick={() => {
            haptics.select()
            setOpen(true)
          }}
          aria-label="Open full screen time details and app limits"
          className="w-full px-5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          {/* Header row */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
              <RiSmartphoneLine aria-hidden="true" className="size-4 text-[#38BDF8]" />
              Screen balance
            </span>
            <div className="flex items-center gap-1.5">
              {snap?.access && snap.today && (
                <span
                  className="tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                  style={{
                    color: overDaily ? '#FBBF24' : '#10B981',
                    backgroundColor: overDaily ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                  }}
                >
                  {overDaily ? `+${fmtShort(overMs)} over` : 'On target'}
                </span>
              )}
              <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
            </div>
          </div>

          {/* Primary hero readout + yesterday/bedtime micro-stats */}
          {snap?.access && snap.today ? (
            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-[28px] font-bold leading-none tracking-tight text-text-primary">
                  {fmtShort(totalMs)}
                </span>
                <span className="text-[12px] font-medium text-text-secondary">
                  / {fmtShort(DAILY_LIMIT_MS)} goal
                </span>
              </div>
              {deltaVsYest !== null && deltaVsYest !== 0 && (
                <span
                  className="tabular-nums text-[11px] font-semibold"
                  style={{ color: deltaVsYest < 0 ? '#10B981' : '#F59E0B' }}
                >
                  {deltaVsYest < 0 ? '↓' : '↑'} {fmtShort(Math.abs(deltaVsYest))} vs yest
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 text-[12px] text-text-secondary">
              {!supported ? 'Connect Android Usage Access' : 'Daily target · ' + fmtShort(DAILY_LIMIT_MS)}
            </p>
          )}

          {/* Target vs overflow bar with aligned goal marker label */}
          {snap?.access && snap.today && (
            <div className="mt-3 flex flex-col gap-1.5">
              <SplitLimitBar
                value={totalMs}
                limit={DAILY_LIMIT_MS}
                maxScale={homeBarMax}
                ariaLabel={`Screen time ${fmtShort(totalMs)} of ${fmtShort(DAILY_LIMIT_MS)} target`}
              />
              <div className="tabular-nums relative h-4 text-[10px] font-medium text-text-secondary">
                <span className="absolute left-0 top-0">0m</span>
                <span
                  className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-text-primary/80"
                  style={{ left: `${goalPct}%` }}
                >
                  Goal {fmtShort(DAILY_LIMIT_MS)}
                </span>
              </div>
            </div>
          )}

          {/* Clean monochrome top-apps grid */}
          {sortedApps.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {sortedApps.slice(0, 4).map((app) => {
                const share = totalMs > 0 ? Math.min(100, Math.round((app.durationMs / totalMs) * 100)) : 0
                return (
                  <div
                    key={app.packageName}
                    className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-background-secondary-default/60 px-3 py-2.5"
                  >
                    <AppIconBadge packageName={app.packageName} label={app.label} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="truncate text-[11px] font-semibold text-text-primary">
                          {app.label}
                        </span>
                        <span className="tabular-nums shrink-0 text-[11px] font-bold text-text-primary">
                          {fmtShort(app.durationMs)}
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-ink/12">
                        <div
                          className="h-full rounded-full bg-ink/55"
                          style={{ width: `${Math.max(8, share)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </button>
      </Card>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Screen time details"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 backdrop-blur-[4px]"
                onClick={() => setOpen(false)}
              >
                <motion.div
                  initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
                  animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={(e) => e.stopPropagation()}
                  className="health-overview ai-scope flex max-h-[86dvh] w-full max-w-xl flex-col rounded-t-[28px] border-t border-line bg-bg px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl"
                >
                  <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-ink/25" />
                  <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RiSmartphoneLine aria-hidden="true" className="size-5 text-[#38BDF8]" />
                      <span className="text-body-semibold font-bold text-text-primary">Screen balance &amp; limits</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => setOpen(false)}
                      className="flex size-9 items-center justify-center rounded-full bg-background-secondary-default text-text-primary"
                    >
                      <RiCloseLine aria-hidden="true" className="size-5" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col gap-3 overflow-y-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {/* Summary metrics + momentum vs yesterday */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-2xl bg-background-secondary-default/65 p-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Today</span>
                        <span className="tabular-nums mt-1 block text-body-semibold font-bold text-text-primary">
                          {snap?.access ? fmtShort(totalMs) : '–'}
                        </span>
                        {deltaVsYest !== null && deltaVsYest !== 0 && (
                          <span
                            className="tabular-nums mt-0.5 block text-[10px] font-semibold"
                            style={{ color: deltaVsYest < 0 ? '#10B981' : '#F59E0B' }}
                          >
                            {deltaVsYest < 0 ? '↓' : '↑'} {fmtShort(Math.abs(deltaVsYest))} vs yest
                          </span>
                        )}
                      </div>
                      <div className="rounded-2xl bg-background-secondary-default/65 p-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Yesterday</span>
                        <span className="tabular-nums mt-1 block text-body-semibold font-bold text-text-primary">
                          {yestMs !== null ? fmtShort(yestMs) : '–'}
                        </span>
                      </div>
                      <div className="rounded-2xl bg-background-secondary-default/65 p-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Target</span>
                        <span className="tabular-nums mt-1 block text-body-semibold font-bold text-[#10B981]">
                          {fmtShort(DAILY_LIMIT_MS)}
                        </span>
                      </div>
                    </div>

                    {/* Last night before bed (clear daytime framing) */}
                    {bedtimeMs !== null && (
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface/65 px-3.5 py-3">
                        <div className="flex items-center gap-2.5">
                          <RiMoonLine aria-hidden="true" className="size-4.5 text-[#818CF8]" />
                          <div className="flex flex-col leading-tight">
                            <span className="text-[12px] font-bold text-text-primary">Last night before bed</span>
                            <span className="text-[10.5px] text-text-secondary">Hour before sleep · Goal &lt;30m</span>
                          </div>
                        </div>
                        <span
                          className="tabular-nums text-[12.5px] font-bold"
                          style={{ color: bedtimeMs > BEDTIME_LIMIT_MS ? '#F59E0B' : '#10B981' }}
                        >
                          {fmtShort(bedtimeMs)}
                        </span>
                      </div>
                    )}

                    {/* Per-app breakdown with vertical aim ticks & amber overflow */}
                    {sortedApps.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-widest text-text-secondary">
                            Top apps &amp; suggested limits
                          </span>
                          <span className="text-[9.5px] font-semibold text-text-secondary">
                            │ Aim · <span className="text-[#F59E0B]">Over</span>
                          </span>
                        </div>
                        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface/60 p-3">
                          {sortedApps.slice(0, 6).map((app) => {
                            const audio = isAudioApp(app.packageName, app.label)
                            const sug = suggestedLimitMs(app.durationMs)
                            const overApp = !audio && app.durationMs > sug
                            const rowMax = Math.max(sug * 1.15, app.durationMs * 1.05)
                            return (
                              <div key={app.packageName} className="flex items-center gap-2.5">
                                <AppIconBadge packageName={app.packageName} label={app.label} size="md" />
                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                  <div className="flex items-center justify-between gap-2 text-[12px]">
                                    <span className="inline-flex min-w-0 items-center gap-1.5">
                                      <span className="truncate font-semibold text-text-primary">{app.label}</span>
                                      {audio && (
                                        <span className="shrink-0 rounded-full bg-ink/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-text-secondary">
                                          Audio
                                        </span>
                                      )}
                                    </span>
                                    <span className="tabular-nums shrink-0 text-[11px] text-text-secondary">
                                      <strong className="text-text-primary">{fmtShort(app.durationMs)}</strong>
                                      {audio ? (
                                        ' · passive'
                                      ) : overApp ? (
                                        <span className="font-semibold text-[#F59E0B]">
                                          {' · '}+{fmtShort(app.durationMs - sug)} over
                                        </span>
                                      ) : (
                                        ` · aim ${fmtShort(sug)}`
                                      )}
                                    </span>
                                  </div>
                                  {audio ? (
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-ink/15">
                                      <div className="h-full rounded-full bg-[#38BDF8]/55" style={{ width: '40%' }} />
                                    </div>
                                  ) : (
                                    <SplitLimitBar
                                      value={app.durationMs}
                                      limit={sug}
                                      maxScale={rowMax}
                                      ariaLabel={`${app.label} ${fmtShort(app.durationMs)} vs aim ${fmtShort(sug)}`}
                                    />
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-line bg-surface/40 px-4 py-4 text-center text-[12px] text-text-secondary">
                        {!supported
                          ? 'Real app usage (Instagram, YouTube, etc.) appears automatically on the Android app when Usage Access is allowed.'
                          : !enabled
                            ? 'Turn on Phone screen time sharing to load today’s apps and personalized limits.'
                            : 'Allow Usage Access in Android Settings → Special app access → Usage access.'}
                      </div>
                    )}

                    {/* 1-tap actionable wind-down toggle */}
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface/65 px-3.5 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <RiMoonLine aria-hidden="true" className="size-4.5 shrink-0 text-[#818CF8]" />
                        <div className="flex min-w-0 flex-col leading-tight">
                          <span className="text-[12px] font-bold text-text-primary">Bedtime wind-down nudge</span>
                          <span className="text-[10.5px] text-text-secondary">Reminder 45m before your sleep target</span>
                        </div>
                      </div>
                      <Switch
                        checked={windDownOn}
                        aria-label="Toggle bedtime wind-down reminder"
                        onCheckedChange={toggleWindDown}
                      />
                    </div>

                    {screenTimeSupported() && !DEMO && (
                      <div className="flex items-center gap-2 pt-1">
                        {!enabled && (
                          <Button
                            variant="primary"
                            size="sm"
                            className="flex-1 rounded-xl"
                            onClick={() => {
                              setScreenTimeCtxOn(true)
                              void refreshScreenTimeContext(data.sleep ?? [])
                            }}
                          >
                            Enable live readings
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          className="flex-1 gap-1.5 rounded-xl border border-line"
                          disabled={busy}
                          onClick={() => void refreshScreenTimeContext(data.sleep ?? [])}
                        >
                          <RiRefreshLine aria-hidden="true" className="size-4" />
                          {busy ? 'Reading…' : 'Refresh'}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="flex-1 rounded-xl border border-line"
                          onClick={() => void ScreenTime.openAccessSettings()}
                        >
                          Set app limits
                        </Button>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
