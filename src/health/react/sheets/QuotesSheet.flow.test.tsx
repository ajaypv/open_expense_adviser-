// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayKey } from '../../core/util'
import { setNotifier } from '../../core/notify'
import { gatewayKey } from '../../data/gemini'
import { clearSounds } from '../../data/quoteSound'
import { QUOTES, todaysDeck } from '../../data/quotes'
import QuotesSheet, { DWELL_MS } from './QuotesSheet'

const toasts: string[] = []
const played = { urls: [] as string[], paused: 0 }

class FakeAudio {
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public src: string) {
    played.urls.push(src)
  }
  play() {
    return Promise.resolve()
  }
  pause() {
    played.paused++
  }
}
const ok = () => vi.fn(async () => new Response(JSON.stringify({ audio: btoa('ID3sound') }), { status: 200 }))
const sent = (spy: ReturnType<typeof ok>) => spy.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string).text as string)

beforeEach(async () => {
  toasts.length = 0
  played.urls = []
  played.paused = 0
  gatewayKey.clear()
  localStorage.clear()
  await clearSounds()
  setNotifier((n) => toasts.push(n.message))
  vi.stubGlobal('Audio', FakeAudio)
  let n = 0
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:sound-${++n}`, revokeObjectURL: () => {} }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const deck = () => todaysDeck(dayKey(new Date()))
const open = (props: Record<string, unknown> = {}) => render(<QuotesSheet onClose={() => {}} props={props} />)

describe('QuotesSheet', () => {
  it('lists every quote, one to a screen, starting with the day’s line when it was opened from one', () => {
    open({ line: 'Your steady week is paying off.', id: 'day' })
    expect(screen.getByRole('heading', { name: 'Motivation' })).toBeInTheDocument()
    const slides = screen.getAllByRole('region', { name: /^Quote \d+ of \d+$/ })
    expect(slides).toHaveLength(QUOTES.length + 1)
    expect(slides[0]).toHaveTextContent('Your steady week is paying off.')
    expect(slides[0]).toHaveTextContent('Today')
    expect(slides[1]).toHaveTextContent(deck()[0].text)
  })

  it('has no line slide when opened without a line, and shows an author after a dash', () => {
    open()
    const slides = screen.getAllByRole('region', { name: /^Quote \d+ of \d+$/ })
    expect(slides).toHaveLength(QUOTES.length)
    const socrates = slides.find((s) => s.textContent?.includes('beauty or strength'))!
    expect(socrates).toHaveTextContent('— Socrates')
  })

  it('does not show the same words twice when the line of the day is one of the quotes', () => {
    open({ line: QUOTES[0].text, id: 'day' })
    expect(screen.getAllByRole('region', { name: /^Quote \d+ of \d+$/ })).toHaveLength(QUOTES.length)
  })

  it('turns the voice off and on from the header, and remembers it', () => {
    const { unmount } = open()
    const btn = screen.getByRole('button', { name: 'Turn the voice off' })
    expect(btn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(btn)
    expect(screen.getByRole('button', { name: 'Turn the voice on' })).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('h2ai.quotes.voice')).toBe('0')
    unmount()
    open()
    expect(screen.getByRole('button', { name: 'Turn the voice on' })).toBeInTheDocument()
  })

  it('says a key is needed when the voice is on and there is none, and sends nothing', () => {
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    open()
    expect(screen.getByText(/Add your AI Gateway key under More/)).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reads the quote in front aloud once it has stayed there a moment, and not before', async () => {
    gatewayKey.set('vck_test')
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    open({ line: 'Your steady week is paying off.', id: 'day' })
    // The real clock: the sound is kept in a database that does not run on a pretend one.
    await act(async () => void (await new Promise((r) => setTimeout(r, DWELL_MS - 300))))
    expect(fetchSpy).not.toHaveBeenCalled()
    await waitFor(() => expect(played.urls).toHaveLength(1), { timeout: 3000 })
    expect(sent(fetchSpy)).toEqual(['Your steady week is paying off.'])
  })

  it('does not read by itself with the voice off, but the Listen button reads and then stops it', async () => {
    gatewayKey.set('vck_test')
    localStorage.setItem('h2ai.quotes.voice', '0')
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    open({ line: 'Your steady week is paying off.', id: 'day' })
    await act(async () => void (await new Promise((r) => setTimeout(r, DWELL_MS + 100))))
    expect(fetchSpy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Listen' }))
    await screen.findByRole('button', { name: 'Stop' })
    expect(sent(fetchSpy)).toEqual(['Your steady week is paying off.'])
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(played.paused).toBe(1)
    expect(screen.getByRole('button', { name: 'Listen' })).toBeInTheDocument()
  })
})
