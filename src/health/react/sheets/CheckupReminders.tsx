import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { Input } from '@/components/ui/input'
import { Switch } from '../screens/more/common'
import { askPermission } from '../../core/reminders'
import { syncCheckups } from '../../core/checkupReminders'
import { errText, NATIVE } from '../../core/util'
import { CHECKUP_NAMES, checkups, checkupsApplied, invalidateCheckupsApplied, markCheckupsApplied, saveCheckups, validCheckup, type Checkup, type CheckupKind } from '../../data/checkups'

export function CheckupReminders() {
  return (
    <section aria-label="Recurring check-up reminders" className="flex flex-col gap-3 rounded-3xl border border-border-button-default p-4">
      <h2 className="text-title-3-semibold text-text-primary">Check-up reminders</h2>
      {NATIVE ? <Schedule /> : <p className="text-caption-1-regular text-text-secondary">Set blood test, dental and eye reminders in the Android app.</p>}
    </section>
  )
}

function Schedule() {
  const [saved, setSaved] = useState(() => {
    try { return { items: checkups(), error: '' } }
    catch (e) { return { items: [], error: `Could not read check-up settings: ${errText(e)}` } }
  })
  const [items, setItems] = useState<Checkup[]>(saved.items)
  const [error, setError] = useState(saved.error)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const valid = items.every(validCheckup)
  const change = (kind: CheckupKind, patch: Partial<Checkup>) => {
    setItems((current) => current.map((item, index) => {
      if (item.kind !== kind) return item
      const base = patch.enabled === false && !validCheckup(item) ? saved.items[index] : item
      return { ...base, ...patch }
    }))
    setStatus('')
    setError('')
  }
  const save = async () => {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      if (items.some((item) => item.enabled) && !(await askPermission())) throw new Error('Notification permission was not granted.')
      saveCheckups(items)
      setSaved({ items, error: '' })
      invalidateCheckupsApplied()
      await syncCheckups(items)
      markCheckupsApplied(items)
      setStatus('Reminder settings saved.')
    } catch (e) {
      setError(`Could not apply reminders: ${errText(e)}`)
    } finally { setBusy(false) }
  }
  return (
    <>
      <p className="text-body-2-regular text-text-secondary">Optional alerts at 9 am. Choose a schedule with your clinician.</p>
      {items.map((item) => (
        <fieldset key={item.kind} disabled={busy} aria-label={CHECKUP_NAMES[item.kind]} className="flex min-w-0 flex-col gap-2 border-t border-separator-border pt-1">
          <Switch label={`${CHECKUP_NAMES[item.kind]} reminder`} disabled={busy} checked={item.enabled} onChange={(enabled) => change(item.kind, { enabled })} />
          {item.enabled && <>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">Month (1–12)
                <Input type="number" inputMode="numeric" min={1} max={12} value={item.month || ''} onChange={(e) => change(item.kind, { month: Number(e.target.value) })} className="min-h-11 rounded-xl border-border-button-default bg-transparent text-body-regular text-text-primary" />
              </label>
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">Day (1–28)
                <Input type="number" inputMode="numeric" min={1} max={28} value={item.day || ''} onChange={(e) => change(item.kind, { day: Number(e.target.value) })} className="min-h-11 rounded-xl border-border-button-default bg-transparent text-body-regular text-text-primary" />
              </label>
            </div>
            <div role="group" aria-label={`${CHECKUP_NAMES[item.kind]} interval`} className="grid grid-cols-2 gap-2">
              {([6, 12] as const).map((months) => <Button key={months} type="button" variant={item.intervalMonths === months ? 'primary' : 'outline'} aria-pressed={item.intervalMonths === months} onClick={() => change(item.kind, { intervalMonths: months })} className="h-auto min-h-11 whitespace-normal rounded-xl border-border-button-default px-2 text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">{months === 6 ? 'Every 6 months' : 'Yearly'}</Button>)}
            </div>
          </>}
        </fieldset>
      ))}
      {!valid && <p role="alert" className="text-caption-1-regular text-text-error-primary">Choose a month from 1 to 12 and a day from 1 to 28 so the date exists every month.</p>}
      <Button type="button" disabled={busy || items.length === 0 || !valid} onClick={() => void save()} className="min-h-12 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">{busy ? 'Saving…' : 'Save reminder settings'}</Button>
      {valid && (items !== saved.items || items.some((item) => item.enabled)) && !busy && !error && !status && <AppliedStatus items={items} />}
      {error && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
      {status && <p role="status" className="text-caption-1-regular text-text-secondary">{status}</p>}
    </>
  )
}

function AppliedStatus({ items }: { items: Checkup[] }) {
  let applied: boolean
  try {
    applied = checkupsApplied(items)
  } catch (e) {
    return <p role="alert" className="text-caption-1-regular text-text-error-primary">Could not verify reminder settings: {errText(e)}</p>
  }
  return applied ? null : <p className="text-caption-1-regular text-text-secondary">Save to apply your changes.</p>
}
