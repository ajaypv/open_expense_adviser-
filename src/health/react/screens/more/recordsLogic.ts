/** What the records sheet does besides drawing: doses taken out of doses due, and what to do after the medicines change. */
import { requestRefresh } from '../../../core/events'
import { askPermission, remindersAvailable, syncReminders } from '../../../core/reminders'
import { toast } from '../../../core/notify'
import { DAY } from '../../../core/util'
import * as R from '../../../data/records'
import type { Medication } from '../../../data/records'

/** Doses taken out of doses due over the last 7 days, or null when nothing was due. */
export function adherence(med: Medication, now = Date.now()): { taken: number; due: number } | null {
  let due = 0
  let taken = 0
  for (let i = 0; i < 7; i++) {
    const day = new Date(now - i * DAY)
    for (const d of R.dosesOn(day)) {
      if (d.med.id !== med.id || d.at > now) continue
      due++
      if (R.intakeFor(med.id, d.at)?.status === 'taken') taken++
    }
  }
  return due ? { taken, due } : null
}

/** Reminders follow the medicines: ask to be allowed to notify when a medicine has a time, then set them all again. */
export async function afterMedChange() {
  if (R.activeMedications().some((m) => m.times.length) && remindersAvailable()) {
    if (await askPermission()) await syncReminders()
    else toast('Reminders are off because notifications are not allowed.')
  } else await syncReminders()
  requestRefresh()
}
