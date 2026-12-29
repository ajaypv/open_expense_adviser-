import { describe, expect, it } from 'vitest'
import { parseFeed } from './overnight'

describe('parseFeed', () => {
  it('reads the JSON even when the small model wraps it in words', () => {
    const f = parseFeed('Here you go:\n```json\n{"headline":"Slept well","summary":"A steady day.","items":[{"title":"Sleep","text":"7h 40m, above your week.","tone":"good"},{"title":"","text":"x"},{"title":"Steps","text":"3,100 of 8,000."}],"plan":["Walk after lunch.","Drink water."],"tip":"Early night."}\n```')
    expect(f).toEqual({ headline: 'Slept well', summary: 'A steady day.', items: [{ title: 'Sleep', text: '7h 40m, above your week.', tone: 'good' }, { title: 'Steps', text: '3,100 of 8,000.', tone: 'ok' }], plan: ['Walk after lunch.', 'Drink water.'], tip: 'Early night.' })
  })
  it('gives nothing for a reply it cannot use', () => {
    expect(parseFeed('no json here')).toBeNull()
    expect(parseFeed('{"headline":"","items":[]}')).toBeNull()
    expect(parseFeed('{bad json}')).toBeNull()
  })
})
