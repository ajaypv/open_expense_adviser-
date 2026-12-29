import { useRef, useState } from 'react'
import { haptics } from '../../../core/haptics'
import { requestRefresh } from '../../../core/events'
import { toast } from '../../../core/notify'
import { REGIONS } from '../../../data/nutrients'
import type { RegionId } from '../../../data/nutrients'
import * as R from '../../../data/records'
import type { Note } from '../../../data/records'
import { HButton, HSegmented, HSheet } from '../../ui'
import { Field, Small } from './common'
import { dateInput, inputClass } from './formUtil'

/** Add or edit an injury or condition. It marks a part of the body (or none) so it shows next to the activity. */
export function NoteEditor({ note, onClose, onSaved }: { note?: Partial<Note> & { id?: string }; onClose: () => void; onSaved: () => void }) {
  const editing = !!note?.id
  const [kind, setKind] = useState<Note['kind']>(note?.kind ?? 'injury')
  const [title, setTitle] = useState(note?.title ?? '')
  const [region, setRegion] = useState<RegionId | ''>(note?.region ?? '')
  const [since, setSince] = useState(() => dateInput(note?.date ?? new Date().getTime()))
  const [until, setUntil] = useState(() => (note?.until ? dateInput(note.until) : ''))
  const [extra, setExtra] = useState(note?.notes ?? '')
  const titleBox = useRef<HTMLInputElement>(null)

  const done = () => {
    onClose()
    requestRefresh()
    onSaved()
  }

  function save() {
    const t = title.trim()
    if (!t) {
      toast('Add a short title first.')
      titleBox.current?.focus()
      return
    }
    const base = { kind, title: t, region: (region || null) as RegionId | null, date: since ? new Date(`${since}T12:00`).getTime() : Date.now(), until: until ? new Date(`${until}T12:00`).getTime() : undefined, ...(until ? { status: 'resolved' as const } : {}), notes: extra.trim() || undefined }
    if (note?.id) R.updateNote(note.id, base)
    else R.addNote({ ...base, status: 'active', source: note?.source ?? 'manual', docId: note?.docId })
    haptics.tap()
    done()
  }

  return (
    <HSheet open onClose={onClose} title={editing ? 'Edit note' : 'Add an injury or condition'}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <HSegmented
          label="Kind"
          options={[
            ['injury', 'Injury'],
            ['condition', 'Illness'],
            ['hospital', 'Hospital'],
          ]}
          value={kind}
          onChange={setKind}
        />
        <Field id="note-title" label="Title">
          <input ref={titleBox} id="note-title" type="text" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Sprained left ankle" className={inputClass} />
        </Field>
        <Field id="note-region" label="Body part">
          <select id="note-region" value={region} onChange={(e) => setRegion(e.target.value as RegionId | '')} className={inputClass}>
            <option value="">Not a specific part</option>
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="note-since" label="Since">
          <input id="note-since" type="date" value={since} onChange={(e) => setSince(e.target.value)} className={inputClass} />
        </Field>
        <Field id="note-until" label="Until (leave empty if it goes on)">
          <input id="note-until" type="date" min={since} value={until} onChange={(e) => setUntil(e.target.value)} className={inputClass} />
        </Field>
        <Field id="note-details" label="Details">
          <input id="note-details" type="text" maxLength={200} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Optional details" className={inputClass} />
        </Field>
        <Small>This marks the part on your body next to your activity. It is a note for you, not a diagnosis.</Small>

        <HButton type="submit">Save</HButton>
        {editing && (
          <div className="flex gap-2">
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                R.updateNote(note!.id!, { status: note?.status === 'resolved' ? 'active' : 'resolved' })
                done()
              }}
            >
              {note?.status === 'resolved' ? 'Mark as active' : 'Mark as resolved'}
            </HButton>
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                R.removeNote(note!.id!)
                done()
              }}
            >
              Delete
            </HButton>
          </div>
        )}
      </form>
    </HSheet>
  )
}
