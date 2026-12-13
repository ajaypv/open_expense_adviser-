// @vitest-environment jsdom
import '../../../../test/dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoEntries, JournalWeb } from '../../../data/journal/web'
import type { JournalChange, JournalEntry, PageOptions } from '../../../data/journal/types'
import JournalView from './JournalView'

const api = vi.hoisted(() => ({
  status: vi.fn(), getEntries: vi.fn(), refresh: vi.fn(), addListener: vi.fn(), request: vi.fn(), remove: vi.fn(),
  getRoute: vi.fn(),
}))
const map = vi.hoisted(() => ({ draw: vi.fn(), remove: vi.fn(), fit: vi.fn(), zoomIn: vi.fn(), zoomOut: vi.fn() }))
vi.mock('../../../data/journal/plugin', () => ({ Journal: api, requestJournalPermissions: api.request }))
vi.mock('../../../ui/journalMap', () => ({ drawJournalMap: map.draw }))
vi.mock('../../../core/util', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../core/util')>(), DEMO: true,
}))
let entries: JournalEntry[]
let changed: (event: JournalChange) => void

beforeEach(() => {
  vi.clearAllMocks()
  entries = demoEntries()
  api.status.mockResolvedValue({ available: true, granted: ['steps', 'sleep', 'weight'], history: false, background: false })
  api.refresh.mockResolvedValue({ added: 0, updated: 0, removed: 0 })
  api.getRoute.mockImplementation(async ({ id }: { id: string }) => {
    const points = entries.find((entry) => entry.id === id)?.routePreview ?? []
    return { points, available: points.length > 1 }
  })
  map.draw.mockImplementation((_element, _points, events: { ready: () => void }) => {
    events.ready()
    return map
  })
  api.getEntries.mockImplementation(async ({ offset, limit, afterId }: PageOptions) => {
    const from = afterId ? entries.findIndex((entry) => entry.id === afterId) + 1 : offset
    return { entries: entries.slice(from, from + limit), hasMore: from + limit < entries.length, total: entries.length }
  })
  api.addListener.mockImplementation(async (event, listener) => {
    if (event === 'journalChanged') changed = listener
    return { remove: api.remove }
  })
})

describe('Journal', () => {
  it('opens street maps only on request, supports controls, and cleans up when hidden', async () => {
    render(<JournalView />)
    const open = (await screen.findAllByRole('button', { name: 'View route map' }))[0]
    expect(map.draw).not.toHaveBeenCalled()
    expect(api.getRoute).not.toHaveBeenCalled()
    fireEvent.click(open)
    await screen.findByRole('region', { name: /Morning walk route/ })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zoom in' })).not.toBeDisabled())
    expect(map.draw.mock.calls[0][1]).toEqual(entries[0].routePreview)
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fit route' }))
    expect(map.zoomIn).toHaveBeenCalledOnce()
    expect(map.fit).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Expand map' }))
    expect(screen.getByRole('region', { name: /Morning walk route/ })).toHaveAttribute('data-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Hide map' }))
    expect(map.remove).toHaveBeenCalledOnce()
    expect(screen.queryByRole('region', { name: /Morning walk route/ })).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'View route map' })[0])
    await waitFor(() => expect(map.draw).toHaveBeenCalledTimes(2))
    expect(api.getRoute).toHaveBeenCalledOnce()
  })

  it('reports failed route reads and permits retry without inventing routes for automatic entries', async () => {
    entries[1] = { ...entries[0], id: 'automatic', origin: 'automatic', inferred: true, routePreview: undefined }
    api.getRoute.mockRejectedValueOnce(new Error('Route access denied'))
    render(<JournalView />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'View route map' }))[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Route access denied')
    expect(map.draw).not.toHaveBeenCalled()
    expect(document.querySelector('[data-journal-entry="automatic"]')).toHaveTextContent('No recorded route')
    fireEvent.click(screen.getAllByRole('button', { name: 'View route map' })[0])
    await screen.findByRole('region', { name: /Morning walk route/ })
    expect(screen.queryByText('Route access denied')).toBeNull()
  })

  it('retains a local sketch and retry action when street tiles cannot load', async () => {
    map.draw.mockImplementationOnce((_element, _points, events: { error: (message: string) => void }) => {
      events.error('Street tiles could not be loaded.')
      return map
    })
    render(<JournalView />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'View route map' }))[0])
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Street tiles could not be loaded.')
    expect(alert.querySelector('svg path')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry map' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(map.remove).toHaveBeenCalledOnce()
  })

  it('shows missing routes without mounting tiles and can recheck after a source syncs', async () => {
    api.getRoute.mockResolvedValueOnce({ points: [], available: false })
    render(<JournalView />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'View route map' }))[0])
    await screen.findByText('No route was shared for this entry.')
    expect(map.draw).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: 'View route map' })[0])
    await screen.findByRole('region', { name: /Morning walk route/ })
    expect(api.getRoute).toHaveBeenCalledTimes(2)
  })

  it('renders cached activity, sleep and weight while refresh is still pending, then pages without duplicates', async () => {
    let finish!: () => void
    api.refresh.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
    render(<JournalView />)
    await screen.findAllByRole('button', { name: /Morning walk/ })
    expect(screen.getAllByText(/asleep/).length).toBeGreaterThan(0)
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(20)
    fireEvent.click(screen.getByRole('button', { name: 'Load older entries' }))
    await screen.findByText("That's everything so far")
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(36)
    await act(async () => finish())
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(36)
    expect(screen.getByText("That's everything so far")).toBeInTheDocument()
  })

  it('keeps cached entries on refresh failure and retries successfully', async () => {
    api.refresh.mockRejectedValueOnce(new Error('Source unavailable'))
    render(<JournalView />)
    await screen.findByRole('alert')
    expect(screen.getByRole('alert')).toHaveTextContent('Source unavailable')
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(20)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('shows denied access clearly and never presents demo records as real browser data', async () => {
    entries = []
    api.status.mockResolvedValue({ available: true, granted: [], history: false, background: false })
    api.request.mockImplementation(() => api.status())
    render(<JournalView />)
    fireEvent.click(await screen.findByRole('button', { name: 'Grant access to Health Connect' }))
    await waitFor(() => expect(api.request).toHaveBeenCalledOnce())
    expect(api.refresh).not.toHaveBeenCalled()
    const web = new JournalWeb()
    expect(await web.getEntries({ offset: 0, limit: 20 })).toEqual({ entries: [], hasMore: false, total: 0 })
    expect(await web.getRoute({ id: 'demo:0' })).toEqual({ points: [], available: false })
    await expect(web.refresh()).rejects.toThrow('Health Connect')
  })

  it('retains pages across insertions and applies source deletions below page one', async () => {
    render(<JournalView />)
    fireEvent.click(await screen.findByRole('button', { name: 'Load older entries' }))
    await screen.findByText("That's everything so far")
    const removed = entries[25]
    const added = { ...entries[0], id: 'new', end: entries[0].end + 1000 }
    entries = [added, ...entries.filter((entry) => entry.id !== removed.id)]
    await act(async () => changed({ updated: [added], removedIds: [removed.id] }))
    await waitFor(() => expect(document.querySelector('[data-journal-entry="new"]')).not.toBeNull())
    expect(document.querySelector(`[data-journal-entry="${removed.id}"]`)).toBeNull()
    const ids = [...document.querySelectorAll('[data-journal-entry]')].map((el) => el.getAttribute('data-journal-entry'))
    expect(ids).toHaveLength(36)
    expect(new Set(ids).size).toBe(36)
  })

  it('stops polling while hidden and removes the listener on unmount', async () => {
    const interval = vi.spyOn(window, 'setInterval')
    const { unmount } = render(<JournalView />)
    await screen.findByRole('button', { name: 'Load older entries' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).not.toBeDisabled())
    const poll = interval.mock.calls.find(([, delay]) => delay === 15_000)![0] as () => void
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const calls = api.refresh.mock.calls.length
    act(() => { document.dispatchEvent(new Event('visibilitychange')); poll() })
    expect(api.refresh).toHaveBeenCalledTimes(calls)
    hidden.mockReturnValue(false)
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    expect(api.refresh).toHaveBeenCalledTimes(calls + 1)
    unmount()
    await waitFor(() => expect(api.remove).toHaveBeenCalledTimes(2))
    hidden.mockRestore()
    interval.mockRestore()
  })

  it('inserts a late-synced entry inside an already loaded older page', async () => {
    render(<JournalView />)
    fireEvent.click(await screen.findByRole('button', { name: 'Load older entries' }))
    await screen.findByText("That's everything so far")
    const added = { ...entries[25], id: 'late-import', end: entries[25].end + 1000 }
    entries = [...entries, added].sort((a, b) => b.end - a.end)
    await act(async () => changed({ updated: [added], removedIds: [] }))
    await waitFor(() => expect(document.querySelector('[data-journal-entry="late-import"]')).not.toBeNull())
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(37)
    expect(screen.getByText("That's everything so far")).toBeInTheDocument()
  })

  it('keeps earlier pages when loading older entries fails and offers retry', async () => {
    render(<JournalView />)
    await screen.findByRole('button', { name: 'Load older entries' })
    api.getEntries.mockRejectedValueOnce(new Error('Storage unavailable'))
    fireEvent.click(screen.getByRole('button', { name: 'Load older entries' }))
    await screen.findByRole('button', { name: 'Retry older entries' })
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(20)
    fireEvent.click(screen.getByRole('button', { name: 'Retry older entries' }))
    await screen.findByText("That's everything so far")
  })
})
