import { field } from '../../../../screens/settings/parts'

/** A text box, number box or choice, as in the Money forms. */
export const inputClass = `mt-1 ${field}`

/** A time of day written as the phone writes it: "9:30 AM" or "09:30". */
export const fmtTime = (hhmm: string) => new Date(2000, 0, 1, ...(hhmm.split(':').map(Number) as [number, number])).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** A date as the value of a date box ("2026-12-04"). */
export const dateInput = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
