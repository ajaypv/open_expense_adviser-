import { describe, expect, it } from 'vitest'
import { mergeReplies } from './assistant'
import type { Reply } from './assistant'
import { parseQuestions, visitBrief } from './visitBrief'

describe('parseQuestions', () => {
  it('reads the questions and drops the rest', () => {
    expect(parseQuestions('Sure: {"questions":["Is my haemoglobin a concern?"," ",7]}')).toEqual(['Is my haemoglobin a concern?', '7'])
    expect(parseQuestions('nothing')).toEqual([])
  })
})

describe('visitBrief', () => {
  it('says plainly when nothing is saved', () => {
    const t = visitBrief(new Date('2026-12-29T10:00:00Z'))
    expect(t).toContain('2026-12-29')
    expect(t).toContain('None saved')
    expect(t).toContain('not medical advice')
  })
})

describe('mergeReplies', () => {
  const rec = (findings: { name: string; value: string }[], summary = '') => ({ type: 'add_record' as const, title: 'CBC', kind: 'lab' as const, date: '2026-12-01', summary, findings })
  it('makes one record from every page, once for a result printed twice, and adds the page note', () => {
    const a: Reply = { reply: 'A blood count.', actions: [rec([{ name: 'Hb', value: '18.9' }]), { type: 'add_note', kind: 'condition', title: 'Fever', region: null, since: '', until: '', notes: '' }] }
    const b: Reply = { reply: 'More of it.', actions: [rec([{ name: 'Hb', value: '18.9' }, { name: 'PCV', value: '55.1' }], 'Counts.'), { type: 'add_note', kind: 'condition', title: 'fever', region: null, since: '', until: '', notes: '' }] }
    const m = mergeReplies([a, b], 2, 5)
    const records = m.actions.filter((x) => x.type === 'add_record')
    expect(records).toHaveLength(1)
    expect(records[0].type === 'add_record' && records[0].findings.map((f) => f.name)).toEqual(['Hb', 'PCV'])
    expect(m.actions.filter((x) => x.type === 'add_note')).toHaveLength(1)
    expect(m.reply).toContain('Only the first 2 of 5 pages were read.')
  })
})
