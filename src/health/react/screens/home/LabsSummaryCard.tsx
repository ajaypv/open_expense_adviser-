/**
 * Compact Home card showing Lab Panel completion, exact 3-tier severity bar,
 * and structured flagged marker tiles pulled from the same live array and
 * `markerSeverity()` grading used by `LabsRecordsView`.
 */
import { RiArrowRightSLine, RiFlaskLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import { DEMO } from '../../../core/util'
import { useHealthUi } from '../../HealthUi'
import { openVitalsOn } from '../VitalsMonitor'
import { DEFAULT_PANELS, markerSeverity, parseLabDate, type LabMarker, type LabPanel } from '../vitals/LabsRecordsView'

const PANELS_KEY = 'h2ai.vitals.labPanels.v3'
const monthYearFmt = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' })

function readPanels(): LabPanel[] {
  try {
    const raw = localStorage.getItem(PANELS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length) return parsed as LabPanel[]
    }
  } catch {
    /* ignore */
  }
  return DEMO ? DEFAULT_PANELS : []
}

const SHORT_NAMES: Record<string, string> = {
  hb: 'Hb',
  pcv: 'PCV',
  alt: 'ALT',
  ast: 'AST',
  iron: 'Iron',
  tsat: 'TSAT',
  b12: 'B12',
  vitd: 'Vit D',
  ferritin: 'Ferritin',
  hdl: 'HDL',
  ldl: 'LDL',
  non_hdl: 'Non-HDL',
  hdl_ldl: 'HDL/LDL',
  ldl_hdl: 'LDL/HDL',
}

function shortLabel(m: LabMarker): string {
  return SHORT_NAMES[m.id] ?? m.name.split(' ')[0]
}

function statusWord(m: LabMarker): 'High' | 'Low' {
  if (m.status === 'low') return 'Low'
  if (m.status === 'high') return 'High'
  return m.value < m.lo ? 'Low' : 'High'
}

export function LabsSummaryCard() {
  const { setTab } = useHealthUi()
  const panels = readPanels()
  const completed = panels.filter((p) => p.status === 'completed')
  const totalPanels = panels.length || DEFAULT_PANELS.length
  const doneCount = completed.length

  let optimal = 0
  let borderline = 0
  let critical = 0
  const flaggedAll: {
    id: string
    label: string
    val: string
    unit: string
    word: 'High' | 'Low'
    sev: 'borderline' | 'critical'
  }[] = []

  for (const p of completed) {
    for (const m of p.markers) {
      const sev = markerSeverity(m)
      if (sev === 'optimal') {
        optimal++
      } else {
        if (sev === 'critical') critical++
        else borderline++
        flaggedAll.push({
          id: m.id,
          label: shortLabel(m),
          val: Number.isInteger(m.value) ? String(m.value) : String(Math.round(m.value * 10) / 10),
          unit: m.unit,
          word: statusWord(m),
          sev,
        })
      }
    }
  }

  // Prioritize critical markers first so severe items are never hidden behind overflow
  const flaggedSorted = flaggedAll
    .slice()
    .sort((a, b) => Number(b.sev === 'critical') - Number(a.sev === 'critical'))
  const shown = flaggedSorted.slice(0, 4)
  const overflow = flaggedSorted.slice(4)

  const dates = completed
    .map((p) => parseLabDate(p.date))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => b.getTime() - a.getTime())
  const hasMixedDates = new Set(completed.map((p) => p.date).filter(Boolean)).size > 1
  const latestDateLabel = dates.length
    ? `${hasMixedDates ? 'Latest: ' : ''}${monthYearFmt.format(dates[0])}`
    : null

  const totalMarkers = Math.max(1, optimal + borderline + critical)
  const optimalPct = Math.round((optimal / totalMarkers) * 100)

  const openFull = () => {
    haptics.select()
    openVitalsOn('labs')
    setTab('vitals')
  }

  const overflowNames = overflow
    .slice(0, 2)
    .map((f) => f.label)
    .join(', ')

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-5 transition active:scale-[0.99]">
      <button
        type="button"
        onClick={openFull}
        className="w-full text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label="Open Labs and Medical Records in Vitals"
      >
        <CardHeader className="items-center gap-2 px-5 pb-3.5">
          <CardTitle className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-line/70 bg-ink/[0.06] text-text-secondary"
            >
              <RiFlaskLine className="size-3.5" />
            </span>
            <span>
              Labs
              {latestDateLabel ? (
                <span className="ml-1.5 font-medium normal-case tracking-normal text-text-secondary">
                  · {latestDateLabel}
                </span>
              ) : null}
            </span>
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            <Badge
              variant="secondary"
              className="tabular-nums rounded-full bg-ink/[0.07] px-2.5 py-0.5 text-[10.5px] font-bold text-text-primary"
            >
              {doneCount}/{totalPanels} panels
            </Badge>
            <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-5">
          {doneCount > 0 ? (
            <>
              {/* Summary line mapped directly to the bar segments below */}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11.5px]">
                <span className="tabular-nums inline-flex flex-wrap items-center gap-1.5 text-text-secondary">
                  <span>
                    <strong className="font-semibold text-text-primary">{optimal}</strong> optimal
                  </span>
                  {borderline > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <i aria-hidden="true" className="size-1.5 rounded-full bg-[#F59E0B]" />
                        <strong className="font-semibold text-text-primary">{borderline}</strong> borderline
                      </span>
                    </>
                  )}
                  {critical > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <i aria-hidden="true" className="size-1.5 rounded-full bg-[#F43F5E]" />
                        <strong className="font-semibold text-text-primary">{critical}</strong> out of range
                      </span>
                    </>
                  )}
                </span>
                <span className="tabular-nums text-[11px] font-bold text-[#10B981]">
                  {optimalPct}% optimal
                </span>
              </div>

              {/* Exact proportional 3-segment bar matching exact counts */}
              <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-ink/10">
                {optimal > 0 && (
                  <div
                    className="h-full rounded-l-full"
                    style={{ width: `${(optimal / totalMarkers) * 100}%`, backgroundColor: '#10B981' }}
                  />
                )}
                {borderline > 0 && (
                  <div
                    className={`h-full ${critical === 0 ? 'rounded-r-full' : ''}`}
                    style={{ width: `${(borderline / totalMarkers) * 100}%`, backgroundColor: '#F59E0B' }}
                  />
                )}
                {critical > 0 && (
                  <div
                    className="h-full rounded-r-full"
                    style={{ width: `${(critical / totalMarkers) * 100}%`, backgroundColor: '#F43F5E' }}
                  />
                )}
              </div>

              {/* Elevated 2×2 structured biomarker pills (left-aligned labels, right-aligned values + status) */}
              {shown.length > 0 && (
                <div className="flex flex-col gap-2 pt-0.5">
                  <div className="grid grid-cols-2 gap-2">
                    {shown.map((f) => {
                      const accent = f.sev === 'critical' ? '#FB7185' : '#FBBF24'
                      return (
                        <div
                          key={f.id}
                          className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-line/70 bg-ink/[0.06] px-3 py-2.5"
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <i
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: accent }}
                            />
                            <span className="truncate text-[11.5px] font-semibold text-text-secondary">
                              {f.label}
                            </span>
                          </span>
                          <span className="tabular-nums inline-flex shrink-0 items-baseline gap-1 text-[13px] font-bold text-text-primary">
                            {f.val}
                            <span className="text-[10px] font-semibold" style={{ color: accent }}>
                              {f.word}
                            </span>
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {overflow.length > 0 && (
                    <div className="flex min-h-9 items-center justify-center gap-1 rounded-xl border border-dashed border-line/70 bg-ink/[0.03] px-3 text-[11px] font-semibold text-text-secondary">
                      <span className="tabular-nums">
                        +{overflow.length} more flagged
                        {overflowNames ? ` (${overflowNames}${overflow.length > 2 ? ', …' : ''})` : ''}
                      </span>
                      <RiArrowRightSLine aria-hidden="true" className="size-3.5 shrink-0 rtl:rotate-180" />
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="rounded-2xl bg-ink/[0.05] px-3.5 py-3 text-[12px] text-text-secondary">
              Upload a blood report PDF to extract panels and track flagged markers.
            </p>
          )}
        </CardContent>
      </button>
    </Card>
  )
}
