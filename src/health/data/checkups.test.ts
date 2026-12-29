// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { checkupRules, checkups, checkupsApplied, markCheckupsApplied, saveCheckups } from './checkups'

afterEach(() => {
  localStorage.removeItem('h2ai.checkups.v1')
  localStorage.removeItem('h2ai.checkups.applied.v1')
})

describe('check-up reminders', () => {
  it('creates two annual calendar rules for six-month recurrence across a year', () => {
    const items = checkups().map((item) => item.kind === 'dentist' ? { ...item, enabled: true, month: 12, day: 28 } : item)
    expect(checkupRules(items)).toMatchObject([{ month: 11, day: 28 }, { month: 5, day: 28 }])
    saveCheckups(items)
    expect(checkupsApplied(items)).toBe(false)
    markCheckupsApplied(items)
    expect(checkupsApplied(checkups())).toBe(true)
  })

  it('rejects invalid dates rather than normalizing them', () => {
    const items = checkups().map((item) => ({ ...item, day: 31 }))
    expect(() => saveCheckups(items)).toThrow('invalid')
  })
})
