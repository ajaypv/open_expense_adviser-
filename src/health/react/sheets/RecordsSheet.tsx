/**
 * Medicines and supplements, health notes (injuries and conditions) and reminders: what you tell the app about yourself. The same records
 * can also be added from the chat. Educational tracking only: no advice, no interaction checks.
 *
 * Opened with `openSheet('records')`. With `{ editor: 'medicine' | 'note', item?: Partial<Medication | Note> }` it opens straight on the
 * form to add one (the item pre-fills it), as the "Add a medicine" next step and the chat do.
 *
 * Drawn with the shadcn parts (Card, Badge, Button, Alert, Collapsible) and `motion`: rows come in one after another, the adherence bar of a
 * medicine fills, the stopped list opens out, and a tap on a row presses in. Rows are the whole width of the card so a thumb finds them.
 */
import { findingStatus, statusWords } from '../../data/findingFlags'
import { useReducer, useState } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { RiArrowDownSLine } from '@remixicon/react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { BTN, CARD, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { syncReminders } from '../../core/reminders'
import { REGION } from '../../data/nutrients'
import * as R from '../../data/records'
import type { Medication, Note } from '../../data/records'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { useHealth } from '../HealthProvider'
import { HSheet } from '../ui'
import { MedEditor } from '../screens/more/MedEditor'
import { NoteEditor } from '../screens/more/NoteEditor'
import { RemindersCard } from '../screens/more/Reminders'
import { Small } from '../screens/more/common'
import { fmtTime } from '../screens/more/formUtil'
import { adherence } from '../screens/more/recordsLogic'
import type { SheetViewProps } from './index'
import { CheckupReminders } from './CheckupReminders'

type Editing = { kind: 'med'; item?: Partial<Medication> & { id?: string } } | { kind: 'note'; item?: Partial<Note> & { id?: string } } | null

const EASE = [0.2, 0.8, 0.2, 1] as const
const CHIP = 'h-6 gap-1 bg-surface-2! px-2.5 text-xs font-medium text-ink-2!'

/** One record as a row the whole width of its card: an icon, the name, small badges for the details, and a chevron that says it opens. */
function Row({ i, icon, title, detail, tone, quiet, badges, children, onClick }: { i: number; icon: IconName; title: string; /** The badges as words, for a screen reader. */ detail: string; tone?: string; quiet?: boolean; badges: React.ReactNode; children?: React.ReactNode; onClick: () => void }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE, delay: Math.min(i, 6) * 0.05 } }}
      className="border-t border-line first:border-t-0"
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.985 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        aria-label={`Edit ${title}. ${detail}`}
        onClick={() => {
          haptics.tap()
          onClick()
        }}
        className={cn('flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:bg-surface-2 active:bg-surface-2', quiet && 'opacity-70')}
      >
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink" style={tone ? { color: tone } : undefined}>
          <HealthIcon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-base font-semibold text-ink">{title}</b>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">{badges}</span>
          {children}
        </span>
        <span aria-hidden="true" className="shrink-0 text-ink-2">
          <HealthIcon name="chevron" size={18} />
        </span>
      </motion.button>
    </motion.li>
  )
}

function MedRow({ m, i, quiet, edit }: { m: Medication; i: number; quiet?: boolean; edit: (m: Medication) => void }) {
  const adh = adherence(m)
  return (
    <Row
      i={i}
      icon={m.kind === 'supplement' ? 'flower' : 'pulse'}
      tone={m.kind === 'supplement' ? 'var(--h-activity)' : 'var(--h-heart)'}
      title={m.name}
      detail={[m.dose, m.times.length ? m.times.map(fmtTime).join(', ') : 'no reminder', adh ? `${adh.taken} of ${adh.due} doses this week` : ''].filter(Boolean).join(', ')}
      quiet={quiet}
      onClick={() => edit(m)}
      badges={
        <>
          {m.dose && (
            <Badge variant="secondary" className={CHIP}>
              {m.dose}
            </Badge>
          )}
          {m.times.length ? (
            m.times.map((t) => (
              <Badge key={t} variant="secondary" className={CHIP}>
                <HealthIcon name="timer" size={12} />
                {fmtTime(t)}
              </Badge>
            ))
          ) : (
            <Badge variant="outline" className="h-6 border-0 px-2.5 text-xs font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--edge)]">
              No reminder
            </Badge>
          )}
        </>
      }
    >
      {/* How many of this week's doses were taken, as words and as a bar that fills. */}
      {adh && (
        <span className="mt-2 flex items-center gap-2">
          <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <motion.span
              className="block h-full origin-left rounded-full bg-[var(--h-activity)]"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: adh.taken / adh.due }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.2 + Math.min(i, 6) * 0.05 }}
            />
          </span>
          <small className="shrink-0 text-xs text-ink-2">{`${adh.taken} of ${adh.due} doses this week`}</small>
        </span>
      )}
    </Row>
  )
}

function NoteRow({ n, i, edit }: { n: Note; i: number; edit: (n: Note) => void }) {
  const resolved = n.status === 'resolved'
  const since = new Date(n.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <Row
      i={i}
      icon="shield"
      tone={resolved ? 'var(--ink-2)' : 'var(--h-heart)'}
      title={n.title}
      detail={`${n.region ? REGION[n.region].label : 'General'}, ${resolved ? 'resolved' : 'active'}, since ${since}`}
      quiet={resolved}
      onClick={() => edit(n)}
      badges={
        <>
          <Badge variant="secondary" className={CHIP}>
            {n.region ? REGION[n.region].label : 'General'}
          </Badge>
          <Badge variant="secondary" className={cn(CHIP, !resolved && 'bg-[color-mix(in_oklab,var(--h-heart)_16%,transparent)]! text-ink!')}>
            {resolved ? 'Resolved' : 'Active'}
          </Badge>
          <small className="text-xs text-ink-2">{`Since ${since}`}</small>
        </>
      }
    />
  )
}

/** A saved document as the record the coach reads: its title, date and summary, and the results copied from it. The original file can be opened or deleted here. */
function RecordRow({ d, onChange }: { d: R.Doc; onChange: () => void }) {
  const when = d.date ? new Date(`${d.date}T12:00`).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : new Date(d.addedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <li className="border-t border-line px-4 py-3 first:border-t-0">
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none flex-col justify-center">
          <b className="text-base font-medium text-ink">{d.title ?? d.name}</b>
          <small className="text-sm text-ink-2">{`${R.RECORD_KINDS.find(([k]) => k === d.kind)?.[1] ?? 'Document'} · ${when}${d.findings?.length ? ` · ${d.findings.length} results` : ''}`}</small>
        </summary>
        {d.summary && <p className="mt-2 text-base text-ink">{d.summary}</p>}
        {!!d.findings?.length && (
          <ul aria-label="Results" className="mt-2 grid gap-1 text-sm text-ink">
            {d.findings.map((f, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>{f.name}</span>
                <span className="tabular-nums text-ink-2">{`${f.value}${f.unit ? ` ${f.unit}` : ''}${f.range ? ` (${f.range})` : ''}${statusWords(findingStatus(f)) ? ` · ${statusWords(findingStatus(f))}` : ''}`}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex gap-2">
          <Button
            variant="secondary"
            className={cn(BTN, 'min-h-11')}
            onClick={async () => {
              const blob = await R.documentFile(d.id)
              if (blob) window.open(URL.createObjectURL(blob), '_blank')
              else toast('The original file is not on this phone.')
            }}
          >
            Open original
          </Button>
          <Button
            variant="secondary"
            className={cn(BTN, 'min-h-11')}
            onClick={() => {
              haptics.tap()
              void R.removeDocument(d.id).then(() => {
                onChange()
                toast('Record deleted. The coach no longer sees it.')
              })
            }}
          >
            Delete
          </Button>
        </div>
      </details>
    </li>
  )
}

/** A card with a title, how many it holds, and the list or the words that say what to do when it is empty. */
function Section({ icon, title, count, empty, children }: { icon: IconName; title: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <Card className={cn(CARD, 'gap-0 overflow-hidden pb-0')}>
      <CardHeader className="px-4 pb-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
            <HealthIcon name={icon} size={18} />
          </span>
          <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">{title}</h2>
          {count > 0 && (
            <Badge variant="secondary" className="h-6 min-w-6 justify-center bg-surface-2! px-2 text-xs font-semibold text-ink!">
              {count}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-0">
        {count === 0 ? (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="px-4 pb-4">
            <p className="rounded-2xl bg-surface-2 px-4 py-4 text-ink-2">{empty}</p>
          </motion.div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}

export default function RecordsSheet({ onClose, props }: SheetViewProps) {
  useHealth() // the lists are read again when a medicine or a note changes elsewhere (a dose answered, something added in the chat)
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const [editing, setEditing] = useState<Editing>(() => {
    if (props.editor === 'medicine') return { kind: 'med', item: props.item as Partial<Medication> | undefined }
    if (props.editor === 'note') return { kind: 'note', item: props.item as Partial<Note> | undefined }
    return null
  })
  const [confirming, setConfirming] = useState(false)
  const [stoppedOpen, setStoppedOpen] = useState(false)

  const meds = R.medications().filter((m) => !m.endedAt)
  const stopped = R.medications().filter((m) => m.endedAt)
  const notes = R.healthNotes()
  const trends = R.labTrends(R.documents())
  const editMed = (m?: Medication) => setEditing({ kind: 'med', item: m })
  const editNote = (n?: Note) => setEditing({ kind: 'note', item: n })
  const next = R.nextDose()
  const now = Date.now()

  return (
    <HSheet open onClose={onClose} title="Medicines and notes" variant="page">
      <MotionConfig reducedMotion="user">
        <div className="ai-scope flex flex-col gap-3">
          {/* The next dose, so the first thing on the page is what is coming up. */}
          {next && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
              <Card className={SOFT_CARD}>
                <CardContent className="flex items-center gap-3 px-4">
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
                    <HealthIcon name="timer" size={20} />
                  </span>
                  <p className="min-w-0 flex-1 text-ink">
                    <span className="block text-sm text-ink-2">{next.at < now ? 'Dose waiting' : 'Next dose'}</span>
                    <b className="block truncate font-semibold">{next.med.name}</b>
                  </p>
                  <b className="num shrink-0 text-ink">{new Date(next.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b>
                </CardContent>
              </Card>
            </motion.div>
          )}

          <Section icon="pulse" title="Medicines and supplements" count={meds.length} empty="Nothing added yet. Add what you take to track doses and get reminders.">
            <ul aria-label="Medicines and supplements">
              {meds.map((m, i) => (
                <MedRow key={m.id} m={m} i={i} edit={editMed} />
              ))}
            </ul>
          </Section>
          <Button className={cn(BTN, 'w-full')} onClick={() => { haptics.tap(); editMed() }}>
            <HealthIcon name="plus" size={18} />
            Add medicine or supplement
          </Button>

          {stopped.length > 0 && (
            <Collapsible open={stoppedOpen} onOpenChange={setStoppedOpen} className={cn(SOFT_CARD, 'gap-0 overflow-hidden py-0')}>
              <CollapsibleTrigger className="group flex min-h-12 w-full items-center gap-2 px-4 text-left font-medium text-ink-2 outline-none focus-visible:bg-surface">
                <span className="flex-1">{`Stopped (${stopped.length})`}</span>
                <span aria-hidden="true" className="transition-transform duration-200 group-data-[state=open]:rotate-90 motion-reduce:transition-none">
                  <HealthIcon name="chevron" size={18} />
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down motion-reduce:animate-none">
                <ul aria-label="Stopped medicines" className="bg-surface">
                  {stopped.map((m, i) => (
                    <MedRow key={m.id} m={m} i={i} quiet edit={editMed} />
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}

          <div className="mt-3" />
          <Section icon="shield" title="Injuries and conditions" count={notes.length} empty="Nothing noted. Notes mark the affected part on your body.">
            <ul aria-label="Injuries and conditions">
              {notes.map((n, i) => (
                <NoteRow key={n.id} n={n} i={i} edit={editNote} />
              ))}
            </ul>
          </Section>
          <Button variant="secondary" className={cn(BTN, 'w-full')} onClick={() => { haptics.tap(); editNote() }}>
            <HealthIcon name="plus" size={18} />
            Add injury or condition
          </Button>

          <div className="mt-3" />
          <Section icon="shield" title="Saved records" count={R.documents().length} empty="No documents saved yet. Send a prescription or lab report to your coach and save it: the coach keeps what it says here.">
            <ul aria-label="Saved records">
              {[...R.documents()].reverse().map((d) => (
                <RecordRow key={d.id} d={d} onChange={bump} />
              ))}
            </ul>
          </Section>

          <section aria-label="Lab trends" className="flex flex-col gap-2 rounded-3xl border border-border-button-default p-4">
            <h2 className="text-title-3-semibold text-text-primary">Lab trends</h2>
            {trends.length === 0 ? (
              <p className="text-body-2-regular text-text-secondary">Save two dated reports with numeric results for the same test and unit to see a trend.</p>
            ) : <>
              {trends.map((trend) => (
                <Collapsible key={`${trend.label}-${trend.unit}`} defaultOpen={trends.length === 1} className="border-t border-separator-border">
                  <h3>
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="group h-auto min-h-14 w-full justify-between gap-2 whitespace-normal px-1 text-start text-body-2-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                        <span className="min-w-0 wrap-anywhere">{trend.label} ({trend.unit})</span>
                        <span className="ms-auto text-caption-1-medium text-text-secondary tabular-nums">
                          Latest: {trend.points.at(-1)?.value}
                        </span>
                        <RiArrowDownSLine aria-hidden="true" className="size-5 shrink-0 group-aria-expanded:rotate-180" />
                      </Button>
                    </CollapsibleTrigger>
                  </h3>
                  <CollapsibleContent>
                    <LineChart categories={trend.points.map((point) => point.date)} series={[{ id: trend.label, name: trend.label, color: 'var(--chart-1)', values: trend.points.map((point) => point.value) }]}
                      label={`${trend.label} in ${trend.unit}`} formatValue={(value) => `${value} ${trend.unit}`} curve="linear">
                      <LineChartPlot height={160} showGrid={false} /><LineChartTooltip />
                    </LineChart>
                  </CollapsibleContent>
                </Collapsible>
              ))}
              <p className="text-caption-1-regular text-text-secondary">For tracking only, not a medical interpretation. Discuss results with your clinician.</p>
            </>}
          </section>

          <CheckupReminders />
          <div className="mt-3" />
          <RemindersCard />

          <div className="px-1 pb-6">
            {confirming ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
                <Alert className="grid-cols-1 gap-3 rounded-2xl border-0 bg-surface-2! text-ink">
                  <AlertDescription className="text-base text-ink">Delete every medicine, dose record, note and saved document on this phone? This cannot be undone.</AlertDescription>
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      className={cn(BTN, 'flex-1 px-3')}
                      onClick={() => {
                        R.removeAllHealthRecords()
                        void syncReminders()
                        requestRefresh()
                        setConfirming(false)
                        bump()
                        toast('Deleted.')
                      }}
                    >
                      Delete everything
                    </Button>
                    <Button variant="secondary" className={cn(BTN, 'flex-1 px-3')} onClick={() => setConfirming(false)}>
                      Keep
                    </Button>
                  </div>
                </Alert>
              </motion.div>
            ) : (
              <Button
                variant="ghost"
                className={cn(BTN, 'w-full text-ink-2')}
                onClick={() => {
                  if (!R.medications().length && !R.healthNotes().length && !R.documents().length) {
                    toast('Nothing to delete.')
                    return
                  }
                  setConfirming(true)
                }}
              >
                Delete all medicines, notes and documents
              </Button>
            )}
            <div className="mt-3">
              <Small>These stay on this phone. The app does not give medical advice.</Small>
            </div>
          </div>
        </div>
      </MotionConfig>

      {editing?.kind === 'med' && <MedEditor med={editing.item} onClose={() => setEditing(null)} onSaved={bump} />}
      {editing?.kind === 'note' && <NoteEditor note={editing.item} onClose={() => setEditing(null)} onSaved={bump} />}
    </HSheet>
  )
}
