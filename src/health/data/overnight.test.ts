import { describe, expect, it } from 'vitest'
import { parseFeed } from './overnight'

describe('parseFeed', () => {
  it('reads the JSON even when the small model wraps it in words', () => {
    const f = parseFeed('Here you go:\n```json\n{"headline":"Slept well","items":[{"title":"Sleep","text":"7h 40m, above your week."},{"title":"","text":"x"}],"tip":"Walk after lunch."}\n```')
    expect(f).toEqual({ headline: 'Slept well', items: [{ title: 'Sleep', text: '7h 40m, above your week.' }], tip: 'Walk after lunch.' })
  })
  it('gives nothing for a reply it cannot use', () => {
    expect(parseFeed('no json here')).toBeNull()
    expect(parseFeed('{"headline":"","items":[]}')).toBeNull()
    expect(parseFeed('{bad json}')).toBeNull()
  })
})
