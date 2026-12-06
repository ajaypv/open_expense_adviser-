// @vitest-environment jsdom
import '../../test/dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { HOME_MAX } from './quotes'
import { MAX_LINE, balanced, clearDayLines, listDayLines, parseDayLine, plainLine, saveDayLine, todaysLine } from './dayLine'
import { dayKey } from '../core/util'

describe('parseDayLine', () => {
  it('reads the line from JSON, with or without words round it', () => {
    expect(parseDayLine('{"line":"Your steady week is paying off."}')).toBe('Your steady week is paying off.')
    expect(parseDayLine('Here: {"line": "Your legs earned a longer walk."} ok')).toBe('Your legs earned a longer walk.')
  })

  it('takes a plain sentence when the format was ignored, without its quotation marks', () => {
    expect(parseDayLine('"Sleep well and the day pays you back."')).toBe('Sleep well and the day pays you back.')
  })

  it('refuses a line that is empty or too long to be drawn large', () => {
    expect(() => parseDayLine('{"line":""}')).toThrow()
    expect(() => parseDayLine(`{"line":"${'word '.repeat(30)}"}`)).toThrow()
    expect('x'.repeat(MAX_LINE + 1).length).toBeGreaterThan(MAX_LINE)
  })
})

describe('balanced', () => {
  it('keeps a short line on one row', () => {
    expect(balanced('Steady wins.')).toBe('Steady wins.')
  })

  it('breaks a longer line into at most three rows that lose no words', () => {
    const text = 'Your legs earned a longer walk today.'
    const rows = balanced(text).split('\n')
    expect(rows.length).toBeGreaterThan(1)
    expect(rows.length).toBeLessThanOrEqual(3)
    expect(rows.join(' ')).toBe(text)
  })
})

describe('the plain line', () => {
  beforeEach(() => localStorage.clear())

  it('is the same all day and is always a usable line', () => {
    const day = dayKey(new Date())
    expect(plainLine(day)).toBe(plainLine(day))
    expect(plainLine(day).length).toBeLessThanOrEqual(HOME_MAX)
  })

})

describe('the lines kept in the database', () => {
  beforeEach(async () => {
    await clearDayLines()
  })

  it('has no line for today to begin with, and does not take one from another day for it', async () => {
    expect(await todaysLine()).toBeNull()
    await saveDayLine({ day: '2000-01-01', at: 1, line: 'Old line from long ago.' })
    expect(await todaysLine()).toBeNull()
  })

  it('keeps today\'s line, one for the day, the later one replacing the earlier', async () => {
    const day = dayKey(new Date())
    await saveDayLine({ day, at: 1, line: 'Fresh line for today.' })
    expect((await todaysLine())?.line).toBe('Fresh line for today.')
    await saveDayLine({ day, at: 2, line: 'A second try for today.' })
    expect((await todaysLine())?.line).toBe('A second try for today.')
    expect(await listDayLines()).toHaveLength(1)
  })

  it('keeps every day\'s line and lists the newest day first, until they are cleared', async () => {
    await saveDayLine({ day: '2026-03-01', at: 1, line: 'First of the month.' })
    await saveDayLine({ day: '2026-03-03', at: 3, line: 'Third of the month.' })
    await saveDayLine({ day: '2026-03-02', at: 2, line: 'Second of the month.' })
    expect((await listDayLines()).map((l) => l.day)).toEqual(['2026-03-03', '2026-03-02', '2026-03-01'])
    await clearDayLines()
    expect(await listDayLines()).toEqual([])
  })
})
