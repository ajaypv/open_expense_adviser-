// @vitest-environment jsdom
import '../../test/dom'
import { describe, expect, it } from 'vitest'
import { HOME_MAX, QUOTES, deckFor, homeDeck, plainQuote, readPacks, todaysDeck } from './quotes'

describe('the bundled quotes', () => {
  it('are many, each with its own id and words of a size that can be drawn', () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(50)
    expect(new Set(QUOTES.map((q) => q.id)).size).toBe(QUOTES.length)
    for (const q of QUOTES) {
      expect(q.text.length).toBeGreaterThanOrEqual(12)
      expect(q.text.length).toBeLessThanOrEqual(240)
      expect(q.pack).toBeTruthy()
    }
  })

  it('include the two the app was asked to start with', () => {
    const socrates = QUOTES.find((q) => q.author === 'Socrates')
    expect(socrates?.text).toBe('It is a shame for a man to grow old without seeing the beauty or strength of which his body is capable.')
    expect(QUOTES.some((q) => q.text.startsWith('We have two lives, and the second begins when we realize we only have one'))).toBe(true)
  })

  it('has enough short ones to fill the space on Home, and Socrates among them', () => {
    expect(homeDeck('2026-12-06').length).toBeGreaterThan(40)
    expect(homeDeck('2026-12-06').every((q) => q.text.length <= HOME_MAX)).toBe(true)
    expect(QUOTES.find((q) => q.author === 'Socrates')!.text.length).toBeLessThanOrEqual(HOME_MAX)
  })
})

describe('readPacks', () => {
  it('reads every file, with or without the module wrapper, and names a pack after its file when it has no name', () => {
    const q = readPacks({
      './quotes/b.json': { default: { quotes: [{ id: 'b1', text: 'Second file, first quote here.' }] } },
      './quotes/a.json': { pack: 'Alpha', quotes: [{ id: 'a1', text: 'First file, first quote here.', author: ' Someone ' }] },
    })
    expect(q.map((x) => x.id)).toEqual(['a1', 'b1'])
    expect(q[0]).toEqual({ id: 'a1', text: 'First file, first quote here.', author: 'Someone', pack: 'Alpha' })
    expect(q[1].pack).toBe('b')
  })

  it('leaves out what is not well formed: no id, too short, too long, repeated id, not a quote list', () => {
    const q = readPacks({
      './quotes/x.json': {
        pack: 'X',
        quotes: [
          { id: 'ok', text: 'A good quote that is long enough.' },
          { id: 'ok', text: 'Same id, so left out of the list.' },
          { id: 'short', text: 'Too short' },
          { id: 'long', text: 'x'.repeat(300) },
          { text: 'No id on this one at all, so out.' },
          { id: 'num', text: 42 },
          null,
        ],
      },
      './quotes/y.json': { pack: 'Y', quotes: 'nope' },
      './quotes/z.json': null,
    })
    expect(q.map((x) => x.id)).toEqual(['ok'])
  })
})

describe('the deck of the day', () => {
  it('has every quote once, in the same order all day and a different order on another day', () => {
    const a = deckFor('2026-12-06')
    expect(a.map((q) => q.id).sort()).toEqual(QUOTES.map((q) => q.id).sort())
    expect(deckFor('2026-12-06').map((q) => q.id)).toEqual(a.map((q) => q.id))
    expect(deckFor('2026-12-07').map((q) => q.id)).not.toEqual(a.map((q) => q.id))
    expect(todaysDeck('2026-12-06').map((q) => q.id)).toEqual(a.map((q) => q.id))
  })

  it('gives the plain line of a day: the first short quote, the same every time', () => {
    const q = plainQuote('2026-12-06')
    expect(q).toEqual(homeDeck('2026-12-06')[0])
    expect(q.text.length).toBeLessThanOrEqual(HOME_MAX)
    expect(plainQuote('2026-12-06')).toEqual(q)
  })
})
