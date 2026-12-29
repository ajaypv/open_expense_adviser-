/**
 * What each thing the chat can record asks for, and how it is saved once the person has checked it. The chat never saves by itself:
 * every action is a card of boxes to change, with Save and "Not this".
 */
import { requestRefresh } from '../../../core/events'
import { askPermission, syncReminders } from '../../../core/reminders'
import type { Action } from '../../../data/assistant'
import { MEMORY_KINDS, addMemory } from '../../../data/coachMemory'
import type { MemoryKind } from '../../../data/coachMemory'
import * as Food from '../../../data/food'
import { readNutritionFields } from '../../../data/nutritionExtras'
import { gatewayKey } from '../../../data/gemini'
import { REGIONS } from '../../../data/nutrients'
import type { RegionId } from '../../../data/nutrients'
import * as R from '../../../data/records'
import { RECORD_KINDS } from '../../../data/records'

export const FREE_TIER_NOTICE =
  'What you type and any file you add is sent to Google Gemini using your own API key. On the free tier, Google may use it to improve its products. Add only what you are comfortable sharing.'

/** What the person is told about where their words and files go: with a gateway key it is the gateway, and a failing model may be replaced by one from another company. */
export const aiNotice = () =>
  gatewayKey.get()
    ? 'What you type and any file you add is sent to the Vercel AI Gateway and the model company behind it, using your own key. If a model fails, another one (Google, OpenAI or Anthropic) may be tried with the same message. Add only what you are comfortable sharing.'
    : FREE_TIER_NOTICE

export const MAX_FILE = 10 * 1024 * 1024

export interface Field {
  key: string
  label: string
  kind: 'text' | 'number' | 'select' | 'date' | 'area'
  options?: [string, string][]
}

export function fieldsFor(a: Action): Field[] {
  switch (a.type) {
    case 'log_meal':
      return [
        { key: 'name', label: 'Meal', kind: 'text' },
        { key: 'calories', label: 'Calories', kind: 'number' },
        { key: 'protein', label: 'Protein g', kind: 'number' },
        { key: 'carbs', label: 'Carbs g', kind: 'number' },
        { key: 'fat', label: 'Fat g', kind: 'number' },
      ]
    case 'add_medication':
      return [
        { key: 'name', label: 'Name', kind: 'text' },
        { key: 'kind', label: 'Type', kind: 'select', options: [['medicine', 'Medicine'], ['supplement', 'Supplement']] },
        { key: 'dose', label: 'Dose', kind: 'text' },
        { key: 'timesText', label: 'Times (24 h, comma separated)', kind: 'text' },
        { key: 'notes', label: 'Note', kind: 'text' },
      ]
    case 'remember':
      return [
        { key: 'kind', label: 'About', kind: 'select', options: MEMORY_KINDS.map((k): [string, string] => [k.id, k.label]) },
        { key: 'text', label: 'The coach will remember', kind: 'text' },
        { key: 'date', label: 'Day (optional; a reminder is notified at 9 am that day)', kind: 'date' },
      ]
    case 'add_record':
      return [
        { key: 'title', label: 'Title', kind: 'text' },
        { key: 'kind', label: 'Type', kind: 'select', options: RECORD_KINDS },
        { key: 'date', label: 'Date on the document', kind: 'date' },
        { key: 'summary', label: 'What it says', kind: 'area' },
        { key: 'findingsText', label: 'Results (one a line: name: value unit (range) low/high/marked)', kind: 'area' },
      ]
    case 'mark_dose_taken':
      return [{ key: 'name', label: 'Medicine', kind: 'text' }]
    case 'add_note':
      return [
        { key: 'title', label: 'Title', kind: 'text' },
        { key: 'kind', label: 'Type', kind: 'select', options: [['injury', 'Injury'], ['condition', 'Condition / illness'], ['hospital', 'Hospital stay']] },
        { key: 'region', label: 'Body part', kind: 'select', options: [['', 'Not a specific part'], ...REGIONS.map((r): [string, string] => [r.id, r.label])] },
        { key: 'since', label: 'Since', kind: 'date' },
        { key: 'until', label: 'Until (empty if it goes on)', kind: 'date' },
        { key: 'notes', label: 'Details', kind: 'text' },
      ]
  }
}

export const HEADING: Record<Action['type'], string> = {
  log_meal: 'Log a meal',
  add_medication: 'Add to medicines',
  mark_dose_taken: 'Mark dose as taken',
  add_note: 'Add a health note',
  remember: 'Remember about you',
  add_record: 'Keep as a health record',
}

/** The boxes' first values, from what the AI proposed. */
export function initialValues(a: Action): Record<string, string> {
  const src = a as unknown as Record<string, unknown>
  const out: Record<string, string> = {}
  for (const f of fieldsFor(a)) {
    out[f.key] = f.key === 'findingsText' ? R.findingsToText((a as Extract<Action, { type: 'add_record' }>).findings) : f.key === 'timesText' ? (a as Extract<Action, { type: 'add_medication' }>).times.join(', ') : String(src[f.key] ?? '')
  }
  if (a.type === 'log_meal') {
    // the time the meal was eaten: what the person said, else now
    const d = new Date()
    out.when = a.when || `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return out
}

/** Save one checked action. Throws a sentence the person can read ("Add a name first.") when a box is missing. */
export async function commitAction(type: Action['type'], v: Record<string, string>, opts: { docId?: string; via?: 'photo' }) {
  const { docId, via } = opts
  const source = docId ? 'document' : 'chat'
  const need = (x: string, what: string) => {
    if (!x.trim()) throw new Error(`Add ${what} first.`)
    return x.trim()
  }
  if (type === 'log_meal') {
    // the time the person said it was eaten, today; a time still to come means now
    const t = /^(\d{1,2}):(\d{2})$/.exec(v.when ?? '')
    const eaten = t ? new Date().setHours(Number(t[1]), Number(t[2]), 0, 0) : NaN
    const at = Number.isFinite(eaten) && eaten <= Date.now() ? eaten : Date.now()
    const ultraProcessed = v.ultraProcessed === 'yes' || v.ultraProcessed === 'no' ? v.ultraProcessed : ''
    const nutrition = readNutritionFields({ fiber: v.fiber ?? '', addedSugar: v.addedSugar ?? '', ultraProcessed })
    Food.addFood({ at, name: need(v.name, 'a name'), kcal: Number(v.calories) || 0, protein: Number(v.protein) || 0, carbs: Number(v.carbs) || 0, fat: Number(v.fat) || 0, ...nutrition, source: via ?? 'chat' })
  } else if (type === 'remember') {
    const kind = MEMORY_KINDS.some((k) => k.id === v.kind) ? (v.kind as MemoryKind) : 'lifestyle'
    if (kind === 'reminder' && !v.date) throw new Error('Pick the day to be reminded.')
    addMemory(kind, need(v.text, 'a line'), v.date || undefined)
    if (kind === 'reminder') {
      await askPermission()
      await syncReminders()
    }
  } else if (type === 'add_record') {
    // the file was kept just before (see CoachChat); what it says is kept with it, as a record the coach can read
    if (!docId) throw new Error('The document could not be kept. Try again.')
    R.updateDocument(docId, { title: need(v.title, 'a title'), kind: RECORD_KINDS.some(([k]) => k === v.kind) ? (v.kind as R.RecordKind) : 'other', date: v.date || undefined, summary: v.summary.trim(), findings: R.parseFindings(v.findingsText ?? '') })
  } else if (type === 'add_medication') {
    const times = [...new Set((v.timesText ?? '').split(/[,\s]+/).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).map((t) => t.padStart(5, '0')))].sort()
    R.addMedication({ name: need(v.name, 'a name'), kind: v.kind === 'supplement' ? 'supplement' : 'medicine', dose: v.dose.trim(), times, notes: v.notes.trim() || undefined, source, docId })
    await syncReminders()
  } else if (type === 'mark_dose_taken') {
    const name = need(v.name, 'a name').toLowerCase()
    const med = R.activeMedications().find((m) => m.name.toLowerCase().includes(name) || name.includes(m.name.toLowerCase()))
    if (!med) throw new Error('No medicine with that name. Add it first.')
    const now = Date.now()
    const due = R.dosesOn(new Date(now)).filter((d) => d.med.id === med.id)
    const nearest = (a: { at: number }, b: { at: number }) => Math.abs(a.at - now) - Math.abs(b.at - now)
    const pick = due.filter((d) => !R.intakeFor(med.id, d.at)).sort(nearest)[0] ?? [...due].sort(nearest)[0]
    R.logIntake(med.id, pick?.at ?? now, 'taken')
  } else {
    R.addNote({
      kind: v.kind === 'condition' ? 'condition' : v.kind === 'hospital' ? 'hospital' : 'injury',
      title: need(v.title, 'a title'),
      region: (v.region || null) as RegionId | null,
      date: v.since ? new Date(`${v.since}T12:00`).getTime() : Date.now(),
      until: v.until ? new Date(`${v.until}T12:00`).getTime() : undefined,
      status: v.until ? 'resolved' : 'active',
      notes: v.notes.trim() || undefined,
      source,
      docId,
    })
  }
  requestRefresh()
}
