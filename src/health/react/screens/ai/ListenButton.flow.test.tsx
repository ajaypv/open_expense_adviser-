// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../../core/notify'
import { gatewayKey } from '../../../data/gemini'
import { ListenButton } from './ListenButton'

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
const TEXT = '**Good morning** 🌞\n- Drink some water\n- Take a short walk'

beforeEach(() => {
  toasts.length = 0
  played.urls = []
  played.paused = 0
  gatewayKey.clear()
  setNotifier((n) => toasts.push(n.message))
  vi.stubGlobal('Audio', FakeAudio)
  let n = 0
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:sound-${++n}`, revokeObjectURL: () => {} }))
})
afterEach(() => vi.unstubAllGlobals())

describe('ListenButton', () => {
  it('makes nothing by itself: no request is sent until it is pressed', () => {
    gatewayKey.set('vck_test')
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    render(<ListenButton text={TEXT} />)
    expect(screen.getByRole('button', { name: 'Listen to this answer' })).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('asks for the Gateway key when there is none, and sends nothing', () => {
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    render(<ListenButton text={TEXT} />)
    fireEvent.click(screen.getByRole('button', { name: 'Listen to this answer' }))
    expect(toasts.join(' ')).toMatch(/AI Gateway key/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('on a press sends the answer as plain sentences, plays the sound, and stops on a second press', async () => {
    gatewayKey.set('vck_test')
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    render(<ListenButton text={TEXT} />)
    fireEvent.click(screen.getByRole('button', { name: 'Listen to this answer' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop listening' })).toBeInTheDocument())
    await waitFor(() => expect(played.urls).toHaveLength(1))
    const body = JSON.parse((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.text).toBe('Good morning. Drink some water. Take a short walk.')
    fireEvent.click(screen.getByRole('button', { name: 'Stop listening' }))
    expect(played.paused).toBe(1)
    expect(screen.getByRole('button', { name: 'Listen to this answer' })).toBeInTheDocument()
  })

  it('does not make the same answer twice in a visit', async () => {
    gatewayKey.set('vck_test')
    const fetchSpy = ok()
    vi.stubGlobal('fetch', fetchSpy)
    render(<ListenButton text="A short answer that is read twice." />)
    fireEvent.click(screen.getByRole('button', { name: 'Listen to this answer' }))
    await waitFor(() => expect(played.urls).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Stop listening' }))
    fireEvent.click(screen.getByRole('button', { name: 'Listen to this answer' }))
    await waitFor(() => expect(played.urls).toHaveLength(2))
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('says why when the voice could not be made, and goes back to Listen', async () => {
    gatewayKey.set('vck_test')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 402 })))
    render(<ListenButton text="Another answer that will not be read." />)
    fireEvent.click(screen.getByRole('button', { name: 'Listen to this answer' }))
    await waitFor(() => expect(toasts.join(' ')).toMatch(/Could not read the answer aloud.*402/))
    expect(screen.getByRole('button', { name: 'Listen to this answer' })).toBeInTheDocument()
  })
})
