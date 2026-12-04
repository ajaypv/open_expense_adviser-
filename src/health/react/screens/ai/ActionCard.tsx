import { useState } from 'react'
import { field as baseField } from '../../../../screens/settings/parts'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import type { Action } from '../../../data/assistant'
import { HButton } from '../../ui'
import { HEADING, fieldsFor, initialValues } from './chatActions'

/** The boxes sit on a grey card, so they are the lighter surface. */
const onTile = baseField.replace('bg-surface-2', 'bg-surface')

/**
 * One thing the chat found, as boxes to change before saving: a meal, a medicine, a dose taken, or a health note. Save keeps it
 * (and says "Saved."), "Not this" drops it. Nothing is saved until Save is tapped.
 */
export function ActionCard({ action, onSave, onDismiss }: { action: Action; onSave: (type: Action['type'], values: Record<string, string>) => Promise<void>; onDismiss: () => void }) {
  const [values, setValues] = useState(() => initialValues(action))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const heading = HEADING[action.type]

  if (saved) {
    return (
      <div role="status" className="rounded-2xl bg-surface-2 p-4 text-ink">
        <p className="text-sm font-semibold text-ink-2">{heading}</p>
        <p>Saved.</p>
      </div>
    )
  }

  async function save() {
    setBusy(true)
    try {
      await onSave(action.type, values)
      haptics.tap()
      setSaved(true)
    } catch (e) {
      setBusy(false)
      toast(errText(e))
    }
  }

  return (
    <form
      aria-label={heading}
      className="flex flex-col gap-2.5 rounded-2xl bg-surface-2 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <h5 className="text-sm font-semibold text-ink-2">{heading}</h5>
      {fieldsFor(action).map((f) => {
        const set = (v: string) => setValues((cur) => ({ ...cur, [f.key]: v }))
        return (
          <label key={f.key} className="block text-sm font-medium text-ink-2">
            {f.label}
            {f.kind === 'select' ? (
              <select value={values[f.key]} onChange={(e) => set(e.target.value)} className={`mt-1 ${onTile}`}>
                {f.options!.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'}
                inputMode={f.kind === 'number' ? 'decimal' : undefined}
                value={values[f.key]}
                onChange={(e) => set(e.target.value)}
                className={`mt-1 ${onTile}`}
              />
            )}
          </label>
        )
      })}
      <div className="mt-1 flex flex-wrap gap-2">
        <HButton type="submit" disabled={busy}>
          Save
        </HButton>
        <HButton tone="soft" onClick={onDismiss}>
          Not this
        </HButton>
      </div>
    </form>
  )
}
