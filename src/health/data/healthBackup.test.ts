import { describe, expect, it } from 'vitest'
import { HEALTH_BACKUP_APP, isBackedUpKey, mergeValue, parseHealthBackup } from './healthBackup'

describe('what goes in the file', () => {
  it('keeps this app’s data but never the AI keys or what is made again', () => {
    expect(isBackedUpKey('h2ai.meds.v1')).toBe(true)
    expect(isBackedUpKey('h2ai.gemini.key')).toBe(false)
    expect(isBackedUpKey('h2ai.gateway.key')).toBe(false)
    expect(isBackedUpKey('h2ai.summary')).toBe(false)
    expect(isBackedUpKey('something.else')).toBe(false)
  })
})

describe('parseHealthBackup', () => {
  const file = (o: object) => JSON.stringify({ app: HEALTH_BACKUP_APP, version: 1, exportedAt: '2026-12-29T00:00:00Z', local: {}, docs: [], tables: {}, ...o })
  it('accepts a good file and drops keys that are not this app’s', () => {
    const r = parseHealthBackup(file({ local: { 'h2ai.meds.v1': '[]', 'h2ai.gemini.key': 'secret', other: 'x', 'h2ai.food.v1': 5 } }))
    expect(r.ok && Object.keys(r.backup.local)).toEqual(['h2ai.meds.v1'])
  })
  it('refuses other files and newer versions', () => {
    expect(parseHealthBackup('nope').ok).toBe(false)
    expect(parseHealthBackup(JSON.stringify({ app: 'other' })).ok).toBe(false)
    expect(parseHealthBackup(file({ version: 9 })).ok).toBe(false)
  })
})

describe('mergeValue', () => {
  it('joins lists by id and keeps what is here on a clash', () => {
    const here = JSON.stringify([{ id: 'a', n: 1 }])
    const file = JSON.stringify([{ id: 'a', n: 2 }, { id: 'b', n: 3 }])
    expect(JSON.parse(mergeValue(here, file))).toEqual([{ id: 'a', n: 1 }, { id: 'b', n: 3 }])
  })
  it('adds the days a log lacks and keeps its own', () => {
    expect(JSON.parse(mergeValue('{"d1":1}', '{"d1":9,"d2":2}'))).toEqual({ d1: 1, d2: 2 })
  })
  it('takes the file’s value when there is none here, and leaves a plain value alone', () => {
    expect(mergeValue(null, '5')).toBe('5')
    expect(mergeValue('2000', '2500')).toBe('2000')
  })
})
