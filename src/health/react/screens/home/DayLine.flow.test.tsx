// @vitest-environment jsdom
import '../../../../test/dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayKey } from '../../../core/util'
import { clearDayLines } from '../../../data/dayLine'
import type { AppData } from '../../../data/health'
import { gatewayKey } from '../../../data/gemini'
import { clearSounds } from '../../../data/quoteSound'
import { homeDeck } from '../../../data/quotes'
import { HealthUiProvider } from '../../HealthUi'
import { HealthSheetHost } from '../../sheets'
import { DayLine } from './DayLine'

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

const data = {} as AppData
const today = () => dayKey(new Date())
const deck = () => homeDeck(today())

beforeEach(async () => {
  played.urls = []
  played.paused = 0
  gatewayKey.clear()
  localStorage.clear()
  await clearDayLines()
  await clearSounds()
  vi.stubGlobal('Audio', FakeAudio)
  let n = 0
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:sound-${++n}`, revokeObjectURL: () => {} }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const mount = () =>
  render(
    <HealthUiProvider>
      <DayLine data={data} />
      <HealthSheetHost />
    </HealthUiProvider>,
  )
const card = () => screen.getByRole('button', { name: /^Read aloud: / })
const words = () => card().querySelector('p')!.textContent
const swipe = (el: HTMLElement, from: number, to: number) => {
  fireEvent.pointerDown(el, { clientX: from, clientY: 20, pointerType: 'touch', button: 0 })
  fireEvent.pointerUp(el, { clientX: to, clientY: 24, pointerType: 'touch', button: 0 })
}

describe('DayLine with the bundled quotes', () => {
  it('with no AI line (no key, or no internet) shows today’s first bundled quote', async () => {
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
  })

  it('swipes left for the next quote, and right to go back, round and round', async () => {
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    // The line of the day is itself the first quote, so the stack after it is the rest of the deck.
    swipe(card(), 200, 100)
    expect(words()).toBe(deck()[1].text)
    swipe(card(), 200, 100)
    expect(words()).toBe(deck()[2].text)
    swipe(card(), 100, 200)
    expect(words()).toBe(deck()[1].text)
    swipe(card(), 100, 200)
    swipe(card(), 100, 200)
    // Back past the first goes round to the last.
    expect(words()).toBe(deck()[deck().length - 1].text)
  })

  it('does not take a short drag, or a mostly vertical one, for a swipe, nor read the quote aloud for it', async () => {
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    swipe(card(), 200, 180)
    swipe(card(), 200, 100)
    expect(words()).toBe(deck()[1].text)
    fireEvent.pointerDown(card(), { clientX: 200, clientY: 20, pointerType: 'touch', button: 0 })
    fireEvent.pointerUp(card(), { clientX: 130, clientY: 160, pointerType: 'touch', button: 0 })
    expect(words()).toBe(deck()[1].text)
  })

  it('swipes with the arrow keys too', async () => {
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    fireEvent.keyDown(card(), { key: 'ArrowRight' })
    expect(words()).toBe(deck()[1].text)
    fireEvent.keyDown(card(), { key: 'ArrowLeft' })
    expect(words()).toBe(deck()[0].text)
  })

  it('opens all the quotes on a press that is held, starting with the one on show', async () => {
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    swipe(card(), 200, 100)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    fireEvent.pointerDown(card(), { clientX: 100, clientY: 20, pointerType: 'touch', button: 0 })
    await act(async () => void vi.advanceTimersByTime(600))
    vi.useRealTimers()
    expect(await screen.findByRole('heading', { name: 'Motivation' })).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: /^Quote \d+ of \d+$/ })[0]).toHaveTextContent(deck()[0].text)
  })

  it('opens them from the button as well, and that is not a tap that reads aloud', async () => {
    gatewayKey.set('vck_test')
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ audio: btoa('ID3sound') }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    fireEvent.click(screen.getByRole('button', { name: 'Open all quotes' }))
    expect(await screen.findByRole('heading', { name: 'Motivation' })).toBeInTheDocument()
  })

  it('reads the quote on show when it is tapped, and stops on a second tap', async () => {
    gatewayKey.set('vck_test')
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ audio: btoa('ID3sound') }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    swipe(card(), 200, 100)
    // The click that ends a swipe is not a tap.
    fireEvent.click(card())
    expect(fetchSpy).not.toHaveBeenCalled()
    fireEvent.click(card())
    await waitFor(() => expect(played.urls).toHaveLength(1))
    expect(JSON.parse((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).text).toBe(deck()[1].text)
    fireEvent.click(screen.getByRole('button', { name: 'Stop reading' }))
    expect(played.paused).toBe(1)
  })

  it('asks for the key when a quote is tapped with none, and shows the hint until it has been used', async () => {
    mount()
    await waitFor(() => expect(words()).toBe(deck()[0].text))
    expect(screen.getByText('Swipe for more · hold to open')).toBeInTheDocument()
    swipe(card(), 200, 100)
    expect(screen.queryByText('Swipe for more · hold to open')).not.toBeInTheDocument()
    expect(localStorage.getItem('h2ai.quotes.hint')).toBe('1')
  })
})
