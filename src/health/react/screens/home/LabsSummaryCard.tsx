/**
 * Compact Home card showing Lab Panel completion, optimal/flagged marker bar,
 * and quick flagged marker chips from locally parsed PDFs (`h2ai.vitals.labPanels.v3`).
 * Tapping opens Vitals directly on the Labs tab.
 */
import { RiArrowRightSLine, RiFlaskLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import { DEMO } from '../../../core/util'
import { useHealthUi } from '../../HealthUi'
import { openVitalsOn } from '../VitalsMonitor'
import type { LabPanel } from '../vitals/LabsRecordsView'

const PANELS_KEY = 'h2ai.vitals.labPanels.v3'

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
  return []
}

export function LabsSummaryCard() {
  const { setTab } = useHealthUi()
  const panels = readPanels()
  const completed = panels.filter((p) => p.status === 'completed')

  // In demo mode with no saved localStorage yet, show a clean showcase summary
  const showDemoSummary = DEMO && completed.length === 0
  const totalPanels = panels.length || 7
  const doneCount = showDemoSummary ? 7 : completed.length

  let optimal = 0
  let borderline = 0
  let out = 0
  const flagged: { label: string; val: string; dir: '↑' | '↓'; isOut: boolean }[] = []

  if (showDemoSummary) {
    optimal = 22
    borderline = 2
    out = 4
    flagged.push(
      { label: 'Hb', val: '18.9', dir: '↑', isOut: true },
      { label: 'PCV', val: '55.1', dir: '↑', isOut: true },
      { label: 'LDL', val: '132', dir: '↑', isOut: false },
      { label: 'B12', val: '186', dir: '↓', isOut: false },
    )
  } else {
    for (const p of completed) {
      for (const m of p.markers) {
        if (m.status === 'optimal') optimal++
        else if (m.status === 'borderline') {
          borderline++
          if (flagged.length < 4) {
            flagged.push({
              label: m.name.split(' ')[0],
              val: String(m.value),
              dir: m.value < m.lo ? '↓' : '↑',
              isOut: false,
            })
          }
        } else {
          out++
          if (flagged.length < 4) {
            flagged.push({
              label: m.name.split(' ')[0],
              val: String(m.value),
              dir: m.status === 'low' ? '↓' : '↑',
              isOut: true,
            })
          }
        }
      }
    }
  }

  const totalFlagged = borderline + out
  const overflowCount = Math.max(0, totalFlagged - flagged.length)
  const latestDate = completed.find((p) => p.date)?.date ?? (showDemoSummary ? 'Dec 2026' : null)
  const totalMarkers = Math.max(1, optimal + borderline + out)

  const openFull = () => {
    haptics.select()
    openVitalsOn('labs')
    setTab('vitals')
  }

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4 transition active:scale-[0.99]">
      <button
        type="button"
        onClick={openFull}
        className="w-full text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label="Open Labs and Medical Records in Vitals"
      >
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-text-primary">
            <RiFlaskLine aria-hidden="true" className="size-4 text-text-secondary" />
            Labs{latestDate ? <span className="font-medium normal-case tracking-normal text-text-secondary">· {latestDate}</span> : null}
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            <Badge variant="secondary" className="tabular-nums text-[10.5px] font-bold">
              {doneCount}/{totalPanels} panels
            </Badge>
            <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-2.5 px-4">
          {doneCount > 0 ? (
            <>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-ink/15">
                <div className="h-full" style={{ width: `${(optimal / totalMarkers) * 100}%`, backgroundColor: '#10B981' }} />
                <div className="h-full" style={{ width: `${(borderline / totalMarkers) * 100}%`, backgroundColor: '#F59E0B' }} />
                <div className="h-full" style={{ width: `${(out / totalMarkers) * 100}%`, backgroundColor: '#F43F5E' }} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary">
                <span className="tabular-nums">
                  <strong className="text-text-primary">{optimal}</strong> optimal · <strong className="text-text-primary">{totalFlagged}</strong> flagged
                </span>
                {flagged.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {flagged.map((f) => (
                      <span
                        key={f.label}
                        className="tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          color: f.isOut ? '#F43F5E' : '#F59E0B',
                          backgroundColor: f.isOut ? 'rgba(244, 63, 94, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                        }}
                      >
                        {f.label} {f.val} {f.dir}
                      </span>
                    ))}
                    {overflowCount > 0 && (
                      <span className="tabular-nums rounded-full bg-background-secondary-default px-2 py-0.5 text-[10px] font-bold text-text-secondary">
                        +{overflowCount} more
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-caption-1-regular text-text-secondary">
              Upload a blood report PDF to extract panels and track flagged markers.
            </p>
          )}
        </CardContent>
      </button>
    </Card>
  )
}
