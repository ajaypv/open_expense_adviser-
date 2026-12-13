// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../data/health'
import { dayKey } from '../../core/util'
import { HealthUiProvider, useHealthUi } from '../HealthUi'
import { BodyPreview } from './BodyPreview'
import { bodyUi } from './bodyState'
import { bodyDock } from './bodyDock'

const viewer = vi.hoisted(() => ({ current: null as unknown as ReturnType<typeof import('./testViewer').makeFakeViewer> }))
const connect = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const health = vi.hoisted(() => ({ data: null as AppData | null, version: 0 }))
vi.mock('../../body/bodyViewer', async () => {
  const { makeFakeViewer } = await import('./testViewer')
  viewer.current = makeFakeViewer()
  return { getBodyViewer: () => viewer.current }
})
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ ...health, connect }) }))

function Probe() {
  const { sheet, tab } = useHealthUi()
  return <><p data-testid="sheet">{sheet?.id ?? 'none'}</p><p data-testid="tab">{tab}</p></>
}
function mount() {
  const onOpen = vi.fn()
  render(<HealthUiProvider><BodyPreview onOpen={onOpen} /><Probe /></HealthUiProvider>)
  return onOpen
}
beforeEach(() => { bodyDock.setOpen(true); connect.mockClear(); health.data = null; health.version = 0; localStorage.removeItem('h2ai.stepgoal') })
afterEach(() => { bodyUi.select(null); bodyUi.setLayer('overview') })

describe('Evidence-based body preview', () => {
  function reported(): AppData {
    const now = new Date()
    return { now, days: 1, results: [
      { id: 'steps', label: 'Steps', kind: 'sum', group: 'Activity', count: 1, daily: [{ date: dayKey(now), value: 2200 }] },
      { id: 'heartRate', label: 'Heart rate', kind: 'stat', group: 'Heart & stress', count: 1, latest: { value: 72, at: now.toISOString(), source: 'Watch' } },
    ], withData: [], byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null, denied: [], problems: [], empty: [] }
  }
  it('links available readings to model hotspots, goal actions and actual history', () => {
    health.data = reported()
    const open = mount()
    expect(screen.getByRole('heading', { name: '5,800 steps left to your goal' })).toBeInTheDocument()
    const pins = viewer.current.calls.pins.at(-1)!
    expect(pins.map(p => [p.region, p.note, p.tone])).toEqual([['muscles', '2,200 steps', 'info'], ['heart', '72 bpm', 'info']])
    fireEvent.click(screen.getByRole('button', { name: 'Start a walk' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('walk')
    act(() => viewer.current.pick('heart'))
    expect(open).not.toHaveBeenCalled()
    expect(viewer.current.calls.selects.at(-1)).toBe('heart')
    expect(screen.getByRole('article', { name: 'Heart rate insight' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review heart readings' }))
    expect(screen.getByTestId('tab')).toHaveTextContent('heart')
    fireEvent.click(screen.getByRole('button', { name: 'Show whole body' }))
    expect(viewer.current.calls.selects.at(-1)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'All readings & logs' }))
    expect(screen.getByRole('button', { name: 'Log water' })).toBeInTheDocument()
  })
  it('removes revoked signals and updates the message after refreshed data', () => {
    health.data = reported()
    const ui = <HealthUiProvider><BodyPreview onOpen={vi.fn()} /></HealthUiProvider>
    const view = render(ui)
    fireEvent.click(screen.getByRole('button', { name: 'Heart rate 72 bpm' }))
    health.data = { ...health.data, denied: ['Heart rate'], results: [{ ...health.data.results[0], daily: [{ date: dayKey(new Date()), value: 9000 }] }, health.data.results[1]] }
    health.version++
    view.rerender(<HealthUiProvider><BodyPreview onOpen={vi.fn()} /></HealthUiProvider>)
    expect(screen.getByRole('heading', { name: 'Your step goal is reached' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Heart rate insight' })).not.toBeInTheDocument()
    expect(viewer.current.calls.pins.at(-1)!.map(p => p.region)).toEqual(['muscles'])
    expect(viewer.current.calls.selects.at(-1)).toBeNull()
  })
  it('offers connection and logs without claiming absent data is healthy', () => {
    mount()
    expect(screen.getByRole('region', { name: 'Your body' })).toBeInTheDocument()
    expect(screen.getByText('0 reported measures. No organ health scores.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Connect Health Connect' }))
    expect(connect).toHaveBeenCalledOnce()
    expect(screen.queryByText(/well rested|well hydrated|under-fed/i)).not.toBeInTheDocument()
    expect(Object.values(viewer.current.calls.looks.at(-1)!).every(look => !look?.pulse)).toBe(true)
  })
  it('opens anatomy by pointer, keyboard action, or skeleton shortcut', () => {
    const onOpen = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Open the body full size' }))
    act(() => viewer.current.pick('heart'))
    expect(bodyUi.selected).toBe('heart')
    fireEvent.click(screen.getByRole('button', { name: 'Explore skeleton' }))
    expect(bodyUi.selected).toBe('bones')
    expect(onOpen).toHaveBeenCalledTimes(3)
  })
  it('keeps useful logging actions and minimises only on request', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Log water' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('water')
    fireEvent.click(screen.getByRole('button', { name: 'Log a meal' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('food')
    fireEvent.click(screen.getByRole('button', { name: 'Show all 12 measures' }))
    expect(screen.getByRole('article', { name: 'HRV (RMSSD)' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Minimise the body preview' }))
    expect(screen.queryByRole('region', { name: 'Your body' })).not.toBeInTheDocument()
  })
})
