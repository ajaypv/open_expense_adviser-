import { useRef, useState } from 'react'
import { TimeField } from '../../../../ui/TimeField'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import * as R from '../../../data/records'
import type { Medication } from '../../../data/records'
import { HealthIcon } from '../../../ui/HealthIcon'
import { HButton, HSegmented, HSheet } from '../../ui'
import { Field, Small } from './common'
import { inputClass } from './formUtil'
import { afterMedChange } from './recordsLogic'

const MAX_TIMES = 6

/** Add or edit a medicine or supplement: what it is, the dose, the times of day to be reminded, and a note. */
export function MedEditor({ med, onClose, onSaved }: { med?: Partial<Medication> & { id?: string }; onClose: () => void; onSaved: () => void }) {
  const editing = !!med?.id
  const [kind, setKind] = useState<Medication['kind']>(med?.kind ?? 'medicine')
  const [name, setName] = useState(med?.name ?? '')
  const [dose, setDose] = useState(med?.dose ?? '')
  const [notes, setNotes] = useState(med?.notes ?? '')
  const [times, setTimes] = useState<string[]>([...(med?.times ?? [])])
  const nameBox = useRef<HTMLInputElement>(null)

  const done = () => {
    onClose()
    void afterMedChange()
    onSaved()
  }

  function save() {
    const n = name.trim()
    if (!n) {
      toast('Add a name first.')
      nameBox.current?.focus()
      return
    }
    const clean = [...new Set(times.filter(Boolean))].sort()
    const base = { name: n, kind, dose: dose.trim(), times: clean, notes: notes.trim() || undefined }
    if (med?.id) R.updateMedication(med.id, base)
    else R.addMedication({ ...base, source: med?.source ?? 'manual', docId: med?.docId })
    haptics.tap()
    done()
  }

  return (
    <HSheet open onClose={onClose} title={editing ? 'Edit medicine or supplement' : 'Add medicine or supplement'}>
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
            ['medicine', 'Medicine'],
            ['supplement', 'Supplement'],
          ]}
          value={kind}
          onChange={setKind}
        />
        <Field id="med-name" label="Name">
          <input ref={nameBox} id="med-name" type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Vitamin D" className={inputClass} />
        </Field>
        <Field id="med-dose" label="Dose">
          <input id="med-dose" type="text" maxLength={60} value={dose} onChange={(e) => setDose(e.target.value)} placeholder="For example: 1000 IU, 1 tablet" className={inputClass} />
        </Field>

        <div role="group" aria-labelledby="med-times-label">
          <span id="med-times-label" className="text-sm font-medium text-ink-2">
            Reminders
          </span>
          <ul className="mt-1 flex flex-col gap-2">
            {times.map((t, i) => (
              <li key={i} className="flex items-center gap-2">
                <label htmlFor={`med-time-${i}`} className="sr-only">
                  {`Reminder time ${i + 1}`}
                </label>
                <TimeField
                  id={`med-time-${i}`}
                  title={`Reminder time ${i + 1}`}
                  value={t}
                  onChange={(v) => setTimes((cur) => cur.map((x, j) => (j === i ? v : x)))}
                  className="min-h-12 flex-1 rounded-xl bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)] px-3.5"
                />
                <button
                  type="button"
                  aria-label={`Remove time ${i + 1}`}
                  onClick={() => setTimes((cur) => cur.filter((_, j) => j !== i))}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink active:opacity-70"
                >
                  <HealthIcon name="close" size={18} />
                </button>
              </li>
            ))}
          </ul>
          {times.length < MAX_TIMES && (
            <button
              type="button"
              onClick={() => setTimes((cur) => [...cur, cur.length ? '20:00' : '08:00'])}
              className="mt-2 min-h-11 rounded-full bg-surface-2 px-5 font-medium text-ink active:opacity-80"
            >
              {times.length ? 'Add another time' : 'Add a daily reminder time'}
            </button>
          )}
        </div>

        <Field id="med-note" label="Note">
          <input id="med-note" type="text" maxLength={160} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional: with food, from my doctor…" className={inputClass} />
        </Field>
        <Small>The app only keeps track of what you tell it. It does not give medical advice, and it never tells you to start, stop or change a medicine.</Small>

        <HButton type="submit">Save</HButton>
        {editing && (
          <div className="flex gap-2">
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                R.updateMedication(med!.id!, { endedAt: med?.endedAt ? undefined : Date.now() })
                done()
              }}
            >
              {med?.endedAt ? 'Mark as taking again' : 'Mark as stopped'}
            </HButton>
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                R.removeMedication(med!.id!)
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
