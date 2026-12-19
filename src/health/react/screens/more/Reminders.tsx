import { useEffect, useReducer, useState } from 'react'
import { TimeField } from '../../../../ui/TimeField'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { askPermission, exactAllowed, openExactSettings, permissionState, prefs, remindersAvailable, savePrefs, syncReminders } from '../../../core/reminders'
import type { ReminderPrefs } from '../../../core/reminders'
import { useHealth } from '../../HealthProvider'
import { HCard, HCardHead } from '../../ui'
import { Small, Switch } from './common'

type Perm = Awaited<ReturnType<typeof permissionState>>

/**
 * Local reminders: a notification for each medicine at the times set on it (with Taken, Snooze and Skip on the notification), nudges at the
 * person's usual times for meals, water, a walk, the check-in and bed (or, instead, up to three fixed ones to log a meal). They are made on
 * the phone and work in the Android app; in a browser the card says so.
 */
export function RemindersCard() {
  const { version } = useHealth()
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const [state, setState] = useState<{ perm: Perm; exact: boolean } | null>(null)
  const p = prefs()
  const on = remindersAvailable()

  // What Android says about notifications and exact alarms, read again whenever a reminder is switched on or off.
  useEffect(() => {
    if (!on) return
    let gone = false
    void Promise.all([permissionState(), exactAllowed()]).then(([perm, exact]) => {
      if (!gone) setState({ perm, exact })
    })
    return () => {
      gone = true
    }
  }, [on, p.meds, p.meals, p.coach, version])

  const change = (next: ReminderPrefs) => {
    savePrefs(next)
    bump()
    void syncReminders()
    requestRefresh()
  }

  // Switching one on asks for permission first, from this tap, which says why.
  const turn = async (key: 'meds' | 'meals' | 'coach', value: boolean) => {
    haptics.tap()
    if (value && !(await askPermission())) {
      toast('Allow notifications for this app in Android settings first.')
      bump()
      return
    }
    // The two meal nudges are one or the other: choosing the fixed ones turns the usual-times ones off.
    change({ ...prefs(), [key]: value, ...(key === 'meals' && value ? { coach: false } : {}), ...(key === 'coach' && value ? { meals: false } : {}) })
  }

  const setSlot = (id: string, patch: Partial<ReminderPrefs['slots'][number]>) => change({ ...p, slots: p.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)) })

  return (
    <HCard>
      <HCardHead icon="timer" label="Reminders" />
      {!on ? (
        <p className="mt-2 text-ink-2">Reminders work in the Android app. In a browser they are not available.</p>
      ) : (
        <>
          <div className="mt-1 flex flex-col divide-y divide-line">
            <Switch
              label="Medicine and supplement doses"
              detail="A notification at each time you set, with Taken, Snooze and Skip"
              checked={p.meds}
              onChange={(v) => void turn('meds', v)}
            />
            <Switch
              label="Nudges at your usual times"
              detail="A meal when you usually eat, a glass of water, your walk, the evening check-in and winding down. Worked out from your own days, and left out once done."
              checked={p.coach}
              onChange={(v) => void turn('coach', v)}
            />
            <Switch
              label="Fixed meal nudges"
              detail={p.coach ? 'Not needed: the nudges above already cover your meals' : 'Up to three a day, skipped when you already logged a meal'}
              checked={p.meals && !p.coach}
              onChange={(v) => void turn('meals', v)}
            />
          </div>
          {p.meals && !p.coach && (
            <ul aria-label="Meal reminder times" className="mt-3 flex flex-col gap-2">
              {p.slots.map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <Switch label={`${s.label} reminder on`} labelHidden checked={s.on} onChange={(v) => setSlot(s.id, { on: v })} />
                  <span className="min-w-0 flex-1 font-medium text-ink" aria-hidden="true">
                    {s.label}
                  </span>
                  <label htmlFor={`slot-${s.id}`} className="sr-only">{`${s.label} reminder time`}</label>
                  <TimeField id={`slot-${s.id}`} title={`${s.label} reminder time`} value={s.time} onChange={(v) => setSlot(s.id, { time: v })} className="min-h-11 w-36 rounded-xl bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)] px-3.5" />
                </li>
              ))}
            </ul>
          )}
          {state && (
            <div className="mt-3 flex flex-col gap-1">
              {state.perm === 'denied' ? (
                <Small>Notifications are blocked for this app. Turn them on in Android settings to get reminders.</Small>
              ) : state.perm === 'prompt' ? (
                <Small>Notifications are not allowed yet. Android will ask when you switch a reminder on.</Small>
              ) : (
                state.perm === 'granted' && <Small>Notifications are allowed.</Small>
              )}
              {state.perm !== 'denied' && !state.exact && (p.meds || p.meals || p.coach) && (
                <Small>
                  {'Android may deliver reminders a few minutes late. '}
                  <button type="button" onClick={() => void openExactSettings()} className="font-medium text-ink underline underline-offset-2">
                    Allow exact alarms
                  </button>
                </Small>
              )}
            </div>
          )}
        </>
      )}
    </HCard>
  )
}
