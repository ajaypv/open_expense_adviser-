import { useMemo, useReducer, useState, type ReactNode } from 'react'
import {
  RiAddLine, RiArrowDownSLine, RiArrowRightSLine, RiCapsuleLine, RiEditLine, RiFileList3Line,
  RiFolderOpenLine, RiHealthBookLine, RiLineChartLine, RiNotification3Line, RiTimeLine,
} from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { Button } from '@/components/motion/button/base'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { cx } from '@/utils/cx'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { syncReminders } from '../../core/reminders'
import { NATIVE } from '../../core/util'
import { findingStatus, statusWords } from '../../data/findingFlags'
import { REGION } from '../../data/nutrients'
import * as R from '../../data/records'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { MedEditor } from '../screens/more/MedEditor'
import { NoteEditor } from '../screens/more/NoteEditor'
import { RemindersCard } from '../screens/more/Reminders'
import { dateInput, fmtTime } from '../screens/more/formUtil'
import { useMinute } from '../screens/more/placesInit'
import { adherence } from '../screens/more/recordsLogic'
import { HSheet } from '../ui'
import { CheckupReminders } from './CheckupReminders'
import type { SheetViewProps } from './index'

type Editing = { kind: 'med'; item?: Partial<R.Medication> } | { kind: 'note'; item?: Partial<R.Note> } | null

const PANEL = 'rounded-3xl border border-border-button-default bg-background-primary-default'
const ACTION = 'h-auto min-h-11 whitespace-normal rounded-xl px-3 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring'
const ROW = cx(ACTION, 'group w-full justify-start gap-3 px-4 py-3 text-start text-text-primary hover:bg-background-secondary-default')
const DETAIL = 'text-caption-1-regular text-text-secondary'
const dateLabel = (date: string | number) => new Date(typeof date === 'string' ? `${date}T12:00` : date)
  .toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })

function Chevron() {
  return <RiArrowDownSLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" />
}

function AddRecords({ edit }: { edit: (value: Editing) => void }) {
  const { openSheet } = useHealthUi()
  return (
    <div role="group" aria-label="Add a record" className="grid grid-cols-2 gap-2">
      <Button variant="secondary" onClick={() => openSheet('chat', { start: 'doc' })}
        className={cx(ROW, PANEL, 'col-span-2 gap-3 bg-linear-to-br from-accent-500/10 to-transparent py-4')}>
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-btn text-btn-ink">
          <RiFolderOpenLine aria-hidden="true" className="size-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-body-semibold">Add a report</span>
          <span className={DETAIL}>Review a PDF or photo with Coach before saving.</span>
        </span>
        <RiAddLine aria-hidden="true" className="size-5 shrink-0" />
      </Button>
      {[
        { title: 'Medicine', detail: 'Or supplement', label: 'Add medicine or supplement', icon: RiCapsuleLine, tone: 'text-[var(--h-activity)]', add: () => edit({ kind: 'med' }) },
        { title: 'Health note', detail: 'Injury or condition', label: 'Add health note for an injury or condition', icon: RiHealthBookLine, tone: 'text-[var(--h-sleep)]', add: () => edit({ kind: 'note' }) },
      ].map(({ title, detail, label, icon: Icon, tone, add }) => (
        <Button key={title} variant="secondary" aria-label={label} onClick={() => { haptics.tap(); add() }}
          className={cx(ROW, PANEL, 'flex-col items-start gap-1')}>
          <span className="mb-1 flex w-full items-center justify-between">
            <Icon aria-hidden="true" className={cx('size-6', tone)} />
            <RiAddLine aria-hidden="true" className="size-5 text-text-secondary" />
          </span>
          <span className="text-body-semibold">{title}</span>
          <span className={DETAIL}>{detail}</span>
        </Button>
      ))}
    </div>
  )
}

function EditRow({ title, children, onClick }: { title: string; children: ReactNode; onClick: () => void }) {
  return (
    <li>
      <Button variant="ghost" className={ROW} onClick={() => { haptics.tap(); onClick() }}>
        <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
          <span className="text-body-medium"><span className="sr-only">Edit</span>{' '}<bdi>{title}</bdi></span>
          {children}
        </span>
        <RiArrowRightSLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary rtl:rotate-180" />
      </Button>
    </li>
  )
}

function Medicine({ med, onEdit }: { med: R.Medication; onEdit: () => void }) {
  const doses = med.endedAt ? null : adherence(med)
  return (
    <EditRow title={med.name} onClick={onEdit}>
      <span className={DETAIL}>
        {med.kind === 'supplement' && 'Supplement · '}
        {med.dose && <><bdi>{med.dose}</bdi> · </>}
        {med.times.length ? med.times.map(fmtTime).join(', ') : 'No reminder'}
      </span>
      {doses && (
        <span className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-background-secondary-default">
            <span className="block h-full rounded-full bg-[var(--h-activity)]" style={{ width: `${100 * doses.taken / doses.due}%` }} />
          </span>
          <span className={DETAIL}>{doses.taken} of {doses.due} taken · Last 7 days</span>
        </span>
      )}
    </EditRow>
  )
}

function DeleteConfirmation({ message, label, onDelete }: { message: string; label: string; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false)
  if (!confirming) return (
    <Button variant="ghost" className={cx(ACTION, 'text-text-secondary')} onClick={() => setConfirming(true)}>{label}</Button>
  )
  return (
    <div className="flex flex-col gap-2">
      <p role="alert" className="text-body-2-regular text-text-primary">{message} This cannot be undone.</p>
      <div className="flex gap-2">
        <Button variant="secondary" className={cx(ACTION, 'flex-1')} onClick={() => setConfirming(false)}>Keep</Button>
        <Button variant="outline" className={cx(ACTION, 'flex-1 text-text-error-primary')} onClick={onDelete}>{label}</Button>
      </div>
    </div>
  )
}

function Report({ doc, onChange }: { doc: R.Doc; onChange: () => void }) {
  const title = doc.title || doc.name
  const count = doc.findings?.length ?? 0
  const kind = R.RECORD_KINDS.find(([id]) => id === doc.kind)?.[1] ?? 'Document'
  const openOriginal = async () => {
    const blob = await R.documentFile(doc.id)
    if (!blob) return toast('The original file is not on this phone.')
    window.open(URL.createObjectURL(blob), '_blank')
  }
  const remove = async () => {
    await R.removeDocument(doc.id)
    onChange()
    toast('Record deleted.')
  }
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className={ROW}>
            <RiFileList3Line aria-hidden="true" className="size-5 shrink-0 text-[var(--h-water)]" />
            <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
              <bdi className="text-body-medium">{title}</bdi>
              <span className={DETAIL}>
                {kind} · {doc.date ? dateLabel(doc.date) : `Added ${dateLabel(doc.addedAt)}`}
              </span>
            </span>
            <Chevron />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-3 px-4 pb-4 wrap-anywhere">
          <Button variant="secondary" className={ACTION} onClick={openOriginal}>Open original</Button>
          {doc.summary && <p dir="auto" className="text-body-2-regular text-text-secondary">{doc.summary}</p>}
          {count > 0 && <h4 className="text-body-2-semibold">{count} {count === 1 ? 'result' : 'results'}</h4>}
          {count > 0 && (
            <ul aria-label="Results" className="divide-y divide-separator-border">
              {doc.findings?.map((result, index) => {
                const status = statusWords(findingStatus(result))
                return (
                  <li key={index} className="grid grid-cols-2 gap-x-2 gap-y-1 py-2 text-body-2-regular text-text-primary">
                    <bdi>{result.name}</bdi>
                    <bdi className="text-end text-body-2-semibold tabular-nums">{result.value} {result.unit}</bdi>
                    {result.range && <span className={DETAIL}>Range: {result.range}</span>}
                    {status && <span className="col-start-2 text-end text-caption-1-medium text-text-secondary">{status}</span>}
                  </li>
                )
              })}
            </ul>
          )}
          <DeleteConfirmation label="Delete report" message={`Delete “${title}” and its saved results?`} onDelete={remove} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}

function Reports({ docs, onChange }: { docs: R.Doc[]; onChange: () => void }) {
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const term = query.trim().toLowerCase()
  const matches = docs.filter((doc) => !term || [doc.title, doc.name, doc.date].some((value) => value?.toLowerCase().includes(term))
    || doc.findings?.some((result) => result.name.toLowerCase().includes(term))).reverse()
  const trends = useMemo(() => R.labTrends(docs), [docs])
  return (
    <>
      <section className={cx(PANEL, 'flex flex-col pt-4')}>
        <h3 className="px-4 text-body-semibold">Reports &amp; documents</h3>
        {(docs.length > 3 || query) && (
          <div className="px-4 pt-2">
            <Input type="search" aria-label="Search reports" placeholder="Search by report or test" value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              className="min-h-11 rounded-xl border-border-button-default text-body-regular focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
          </div>
        )}
        {matches.length === 0 && <p role="status" className="p-4 text-body-2-regular text-text-secondary">No matching reports.</p>}
        <ul aria-label="Saved reports" className="divide-y divide-separator-border">
          {(all || term ? matches : matches.slice(0, 3)).map((doc) => <Report key={doc.id} doc={doc} onChange={onChange} />)}
        </ul>
        {!term && docs.length > 3 && (
          <Button variant="ghost" aria-expanded={all} className={ACTION} onClick={() => setAll(!all)}>
            {all ? 'Show fewer reports' : `Show all ${docs.length} reports`}
          </Button>
        )}
      </section>
      {trends.length > 0 ? (
        <section aria-label="Lab trends" className={cx(PANEL, 'p-4')}>
          <h3 className="flex items-center gap-2 text-body-semibold"><RiLineChartLine aria-hidden="true" className="size-5" />Lab trends</h3>
          {trends.map(({ label, unit, points }) => (
            <Collapsible key={`${label}-${unit}`} defaultOpen={trends.length === 1} className="border-b border-separator-border last-of-type:border-0">
              <CollapsibleTrigger asChild>
                <Button variant="ghost" className={cx(ROW, 'min-h-14 gap-2 px-0')}>
                  <span className="min-w-0 flex-1 wrap-anywhere">{label} ({unit})</span>
                  <span className="text-caption-1-medium text-text-secondary tabular-nums">Latest: {points.at(-1)?.value}</span>
                  <Chevron />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <LineChart categories={points.map((point) => dateLabel(point.date))}
                  series={[{ id: label, name: label, color: 'var(--chart-1, var(--h-water))', values: points.map((point) => point.value) }]}
                  label={`${label} in ${unit}`} formatValue={(value) => `${value} ${unit}`} curve="linear">
                  <LineChartPlot height={144} showGrid={false} /><LineChartTooltip />
                </LineChart>
              </CollapsibleContent>
            </Collapsible>
          ))}
          <p className={DETAIL}>Discuss results with your clinician.</p>
        </section>
      ) : docs.some((doc) => doc.kind === 'lab') && (
        <p className={DETAIL}>Lab trends appear when two dated reports include numbers for the same test and unit.</p>
      )}
    </>
  )
}

export default function RecordsSheet({ onClose, props }: SheetViewProps) {
  useHealth()
  const fade = useScrollFade()
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const [editing, setEditing] = useState<Editing>(() => {
    if (props.editor === 'medicine') return { kind: 'med', item: props.item as Partial<R.Medication> | undefined }
    if (props.editor === 'note') return { kind: 'note', item: props.item as Partial<R.Note> | undefined }
    return null
  })
  const meds = R.activeMedications()
  const stopped = R.medications().filter((med) => med.endedAt)
  const notes = R.healthNotes()
  const docs = R.documents()
  const now = useMinute()
  const next = R.nextDose(now)
  const medicineRow = (med: R.Medication) => <Medicine key={med.id} med={med} onEdit={() => setEditing({ kind: 'med', item: med })} />
  const removeAll = () => {
    R.removeAllHealthRecords()
    void syncReminders()
    requestRefresh()
    bump()
    toast('Deleted.')
  }

  return (
    <DirectionProvider locale="en-US">
      <HSheet open onClose={onClose} title="Health records" variant="page" fill className="ai-scope">
        <div className="relative min-h-0 flex-1">
          <div role="region" aria-label="Health records" tabIndex={0} onScroll={fade.onScroll}
            className="relative h-full overflow-y-auto overscroll-contain pb-6 text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
            <div className="flex flex-col gap-4">
              {next && (
                <Button variant="secondary" className={cx(ROW, PANEL)} onClick={() => setEditing({ kind: 'med', item: next.med })}>
                  <RiTimeLine aria-hidden="true" className="size-5 shrink-0 text-[var(--h-activity)]" />
                  <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
                    <span className={DETAIL}>{next.at < now ? 'Not logged' : 'Next dose'}</span>
                    <bdi className="text-body-semibold">{next.med.name}</bdi>
                  </span>
                  <span className="text-end tabular-nums">
                    <span className={cx(DETAIL, 'block')}>{dateInput(next.at) === dateInput(now) ? 'Today' : 'Tomorrow'}</span>
                    {new Date(next.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </span>
                  <span className="sr-only">Edit schedule</span>
                  <RiEditLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
                </Button>
              )}
              <AddRecords edit={setEditing} />
              {docs.length > 0 && <Reports docs={docs} onChange={bump} />}
              {meds.length + stopped.length > 0 && (
                <section className={cx(PANEL, 'pt-4')}>
                  <h3 className="px-4 text-body-semibold">Medicines &amp; supplements</h3>
                  {meds.length > 0 && <ul aria-label="Medicines and supplements" className="divide-y divide-separator-border">{meds.map(medicineRow)}</ul>}
                  {stopped.length > 0 && (
                    <Collapsible>
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" className={cx(ROW, 'justify-between text-text-secondary')}>Stopped ({stopped.length})<Chevron /></Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <ul aria-label="Stopped medicines" className="divide-y divide-separator-border">{stopped.map(medicineRow)}</ul>
                      </CollapsibleContent>
                    </Collapsible>
                  )}
                </section>
              )}
              {notes.length > 0 && (
                <section className={cx(PANEL, 'pt-4')}>
                  <h3 className="px-4 text-body-semibold">Health notes</h3>
                  <ul aria-label="Injuries and conditions" className="divide-y divide-separator-border">
                    {notes.slice().reverse().map((note) => (
                      <EditRow key={note.id} title={note.title} onClick={() => setEditing({ kind: 'note', item: note })}>
                        <span className={DETAIL}>
                          <span>{note.region ? REGION[note.region].label : 'General'}</span> · <span>{note.status === 'resolved' ? 'Resolved' : 'Active'}</span>
                          {' · '}<span>Since {dateLabel(note.date)}</span>
                        </span>
                      </EditRow>
                    ))}
                  </ul>
                </section>
              )}
              {NATIVE ? (
                <Collapsible>
                  <CollapsibleTrigger asChild>
                    <Button variant="secondary" className={cx(ROW, PANEL, 'min-h-14')}>
                      <RiNotification3Line aria-hidden="true" className="size-5 shrink-0" />
                      <span className="flex-1">Reminders &amp; check-ups</span><Chevron />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent forceMount className="flex flex-col gap-3 pt-3 data-[state=closed]:hidden">
                    <RemindersCard />
                    <CheckupReminders />
                  </CollapsibleContent>
                </Collapsible>
              ) : (
                <p className="flex items-center gap-3 px-2 text-body-2-regular text-text-secondary">
                  <RiNotification3Line aria-hidden="true" className="size-5 shrink-0" />Medicine and check-up reminders are available in the Android app.
                </p>
              )}
              <p className={cx(DETAIL, 'text-center')}>Saved on this device. For tracking, not medical advice.</p>
              {meds.length + stopped.length + notes.length + docs.length > 0 && (
                <DeleteConfirmation label="Delete all records" message="Delete all medicines, dose logs, notes and documents on this device?" onDelete={removeAll} />
              )}
            </div>
          </div>
          <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default" />
        </div>
        {editing?.kind === 'med' && <MedEditor med={editing.item} onClose={() => setEditing(null)} onSaved={bump} />}
        {editing?.kind === 'note' && <NoteEditor note={editing.item} onClose={() => setEditing(null)} onSaved={bump} />}
      </HSheet>
    </DirectionProvider>
  )
}
