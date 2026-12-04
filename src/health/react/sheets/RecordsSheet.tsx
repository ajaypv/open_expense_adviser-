/**
 * Medicines and supplements, health notes (injuries and conditions) and reminders: what you tell the app about yourself. The same records
 * can also be added from the chat. Educational tracking only: no advice, no interaction checks.
 *
 * Opened with `openSheet('records')`. With `{ editor: 'medicine' | 'note', item?: Partial<Medication | Note> }` it opens straight on the
 * form to add one (the item pre-fills it), as the "Add a medicine" next step and the chat do.
 */
import { useReducer, useState } from 'react'
import { requestRefresh } from '../../core/events'
import { toast } from '../../core/notify'
import { syncReminders } from '../../core/reminders'
import { REGION } from '../../data/nutrients'
import * as R from '../../data/records'
import type { Medication, Note } from '../../data/records'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { useHealth } from '../HealthProvider'
import { HButton, HCard, HCardHead, HSheet } from '../ui'
import { MedEditor } from '../screens/more/MedEditor'
import { NoteEditor } from '../screens/more/NoteEditor'
import { RemindersCard } from '../screens/more/Reminders'
import { Small } from '../screens/more/common'
import { fmtTime } from '../screens/more/formUtil'
import { adherence } from '../screens/more/recordsLogic'
import type { SheetViewProps } from './index'

type Editing = { kind: 'med'; item?: Partial<Medication> & { id?: string } } | { kind: 'note'; item?: Partial<Note> & { id?: string } } | null

function Row({ icon, title, sub, onClick }: { icon: IconName; title: string; sub: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" aria-label={`Edit ${title}. ${sub}`} onClick={onClick} className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:opacity-70">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
          <HealthIcon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-ink">
            {title}
          </b>
          <span className="block text-sm text-ink-2">{sub}</span>
        </span>
        <span aria-hidden="true" className="text-ink-2">
          <HealthIcon name="more" size={20} />
        </span>
      </button>
    </li>
  )
}

function medRow(m: Medication, edit: (m: Medication) => void) {
  const adh = adherence(m)
  const sub = [m.dose, m.times.length ? m.times.map(fmtTime).join(', ') : 'no reminder', adh ? `${adh.taken} of ${adh.due} doses this week` : ''].filter(Boolean).join(' · ')
  return <Row key={m.id} icon={m.kind === 'supplement' ? 'flower' : 'pulse'} title={m.name} sub={sub} onClick={() => edit(m)} />
}

function noteRow(n: Note, edit: (n: Note) => void) {
  const region = n.region ? REGION[n.region].label : 'General'
  const since = new Date(n.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  return <Row key={n.id} icon="shield" title={n.title} sub={`${region} · since ${since}${n.status === 'resolved' ? ' · resolved' : ''}`} onClick={() => edit(n)} />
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

  const meds = R.medications().filter((m) => !m.endedAt)
  const stopped = R.medications().filter((m) => m.endedAt)
  const notes = R.healthNotes()
  const editMed = (m?: Medication) => setEditing({ kind: 'med', item: m })
  const editNote = (n?: Note) => setEditing({ kind: 'note', item: n })

  return (
    <HSheet open onClose={onClose} title="Medicines and notes" variant="page">
      <div className="flex flex-col gap-3">
        <HCard>
          <HCardHead icon="pulse" label="Medicines and supplements" />
          {meds.length ? (
            <ul aria-label="Medicines and supplements" className="mt-1 divide-y divide-line">
              {meds.map((m) => medRow(m, editMed))}
            </ul>
          ) : (
            <p className="mt-2 text-ink-2">Nothing added yet. Add what you take to track doses and get reminders.</p>
          )}
          <HButton className="mt-3 w-full" onClick={() => editMed()}>
            Add medicine or supplement
          </HButton>
          {stopped.length > 0 && (
            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer font-medium text-ink-2">{`Stopped (${stopped.length})`}</summary>
              <ul aria-label="Stopped medicines" className="divide-y divide-line">
                {stopped.map((m) => medRow(m, editMed))}
              </ul>
            </details>
          )}
        </HCard>

        <HCard>
          <HCardHead icon="shield" label="Injuries and conditions" />
          {notes.length ? (
            <ul aria-label="Injuries and conditions" className="mt-1 divide-y divide-line">
              {notes.map((n) => noteRow(n, editNote))}
            </ul>
          ) : (
            <p className="mt-2 text-ink-2">Nothing noted. Notes mark the affected part on your body.</p>
          )}
          <HButton tone="soft" className="mt-3 w-full" onClick={() => editNote()}>
            Add injury or condition
          </HButton>
        </HCard>

        <RemindersCard />

        <div className="px-1 pb-6">
          {confirming ? (
            <div role="alert" className="flex flex-col gap-2">
              <p className="text-ink">Delete every medicine, dose record, note and saved document on this phone? This cannot be undone.</p>
              <div className="flex gap-2">
                <HButton
                  className="flex-1"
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
                </HButton>
                <HButton tone="soft" className="flex-1" onClick={() => setConfirming(false)}>
                  Keep
                </HButton>
              </div>
            </div>
          ) : (
            <HButton
              tone="soft"
              className="w-full"
              onClick={() => {
                if (!R.medications().length && !R.healthNotes().length && !R.documents().length) {
                  toast('Nothing to delete.')
                  return
                }
                setConfirming(true)
              }}
            >
              Delete all medicines, notes and documents
            </HButton>
          )}
          <div className="mt-3">
            <Small>These stay on this phone. The app does not give medical advice.</Small>
          </div>
        </div>
      </div>

      {editing?.kind === 'med' && <MedEditor med={editing.item} onClose={() => setEditing(null)} onSaved={bump} />}
      {editing?.kind === 'note' && <NoteEditor note={editing.item} onClose={() => setEditing(null)} onSaved={bump} />}
    </HSheet>
  )
}
