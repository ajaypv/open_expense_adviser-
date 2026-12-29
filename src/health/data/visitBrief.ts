import { findingStatus, statusWords } from './findingFlags'
import { coachMemory } from './coachMemory'
import { latestScan } from './bodyScan'
import { myAge, myHeight } from './profile'
import { activeMedications, documents, healthNotes } from './records'
import { weightEntries } from './weight'

/**
 * A one-page brief to bring to a doctor, put together by code from what the person saved in the app: medicines, conditions and hospital stays, recent
 * results (what is outside the printed range first), the latest weight and what the coach was told about their health. Every figure is copied, none is
 * worked out by an AI. It says what was saved, not what is true: a medicine that was stopped but not marked as stopped is still listed.
 */
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function visitBrief(now = new Date()): string {
  const out: string[] = [`Health brief for a visit · ${day(now.getTime())}`, 'Put together by the app from what I saved in it. It is not medical advice and may be out of date.']

  const me: string[] = []
  const age = myAge()
  if (age !== null) me.push(`Age ${age}`)
  const h = myHeight()
  if (h !== null) me.push(`height ${h} cm`)
  const w = weightEntries().slice(-1)[0]
  if (w) me.push(`weight ${w.kg} kg (${w.day})`)
  const scan = latestScan()
  if (scan?.values.bodyFat !== undefined) me.push(`body fat ${scan.values.bodyFat}% (scale, ${scan.day})`)
  if (me.length) out.push('', 'About me', `- ${me.join(', ')}`)

  const meds = activeMedications()
  out.push('', 'Medicines and supplements I take', ...(meds.length ? meds.map((m) => `- ${m.name}${m.dose ? ` ${m.dose}` : ''}${m.times.length ? `, at ${m.times.join(' and ')}` : ''}${m.kind === 'supplement' ? ' (supplement)' : ''}${m.notes ? `. ${m.notes}` : ''}`) : ['- None saved']))

  const cutoff = now.getTime() - 730 * 86_400_000
  const notes = healthNotes().filter((n) => n.status === 'active' || (n.until ?? n.date) > cutoff).sort((a, b) => b.date - a.date)
  if (notes.length) {
    out.push('', 'Conditions, injuries and hospital stays')
    for (const n of notes) out.push(`- ${n.title} (${n.kind}) · ${day(n.date)}${n.until ? ` to ${day(n.until)}` : n.status === 'active' ? ', ongoing' : ', resolved'}${n.notes ? `. ${n.notes}` : ''}`)
  }

  const records = documents().filter((d) => d.title || d.findings?.length).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.addedAt - a.addedAt).slice(0, 4)
  if (records.length) {
    out.push('', 'Recent records and results')
    for (const r of records) {
      out.push(`- ${r.date ?? day(r.addedAt)} ${r.kind ?? 'record'}: ${r.title ?? r.name}${r.summary ? `. ${r.summary}` : ''}`)
      const list = r.findings ?? []
      const off = list.filter((f) => ['low', 'high', 'marked'].includes(findingStatus(f) ?? ''))
      for (const f of off) out.push(`  • ${f.name} ${f.value}${f.unit ? ` ${f.unit}` : ''}${f.range ? ` (range ${f.range})` : ''}: ${statusWords(findingStatus(f))}`)
      if (list.length) out.push(`  (${list.length} results saved, ${list.length - off.length} not flagged)`)
    }
  }

  const told = coachMemory().filter((m) => m.kind === 'health' || m.kind === 'event')
  if (told.length) out.push('', 'Things I told my coach about my health', ...told.map((m) => `- ${m.text}${m.date ? ` (${m.date})` : ''}`))

  return out.join('\n')
}

/** The question for the on-phone model: it only suggests things to ask, from the brief, and may not add facts. */
export const questionsPrompt = (brief: string) => `Below is a person's health brief, copied from what they saved. Suggest 4 to 6 short questions they could ask their doctor at this visit, each about something in the brief (a result outside its range, a medicine, an ongoing condition). Do not diagnose, do not advise on medicines, do not add any fact that is not in the brief. Reply with ONLY JSON: {"questions":[string]}\n\n${brief.slice(0, 9000)}`

export function parseQuestions(text: string): string[] {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return []
  try {
    const o = JSON.parse(text.slice(a, b + 1))
    return (Array.isArray(o.questions) ? o.questions : []).map((q: unknown) => String(q ?? '').trim().slice(0, 200)).filter(Boolean).slice(0, 6)
  } catch {
    return []
  }
}
