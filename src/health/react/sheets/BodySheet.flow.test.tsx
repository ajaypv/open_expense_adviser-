// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../data/health'
import * as R from '../../data/records'
import { bodyUi } from '../body/bodyState'
import { HealthUiProvider, useHealthUi } from '../HealthUi'
import BodySheet from './BodySheet'

const viewer = vi.hoisted(() => ({ current: null as unknown as ReturnType<typeof import('../body/testViewer').makeFakeViewer> }))
vi.mock('../../body/bodyViewer', async () => {
  const { makeFakeViewer } = await import('../body/testViewer')
  viewer.current = makeFakeViewer()
  return { getBodyViewer: () => viewer.current }
})
const health = vi.hoisted(() => ({ data: null as AppData | null, refresh: vi.fn().mockResolvedValue(undefined), connect: vi.fn() }))
vi.mock('../HealthProvider', () => ({ useHealth: () => health }))

function Probe() {
  const { sheet } = useHealthUi()
  return <p data-testid="sheet">{sheet?.id ?? 'none'}</p>
}
function mount() {
  health.data = { now: new Date(), days: 1, results: [{ id: 'heartRate', kind: 'stat', group: 'Heart & stress', label: 'Heart rate', count: 1, latest: { value: 72, at: new Date().toISOString(), source: 'Example watch' } }], withData: [], byId: new Map(), sleep: [], workouts: [], insights: null, stress: null, spo2: null, denied: [], empty: [], problems: [] }
  const onClose = vi.fn()
  render(<HealthUiProvider><BodySheet onClose={onClose} props={{}} /><Probe /></HealthUiProvider>)
  return onClose
}
afterEach(() => { bodyUi.setLayer('overview'); bodyUi.select(null); R.removeAllHealthRecords() })

describe('Body anatomy and readings', () => {
  it('keeps accessible anatomy, real source labels, and model attribution', () => {
    mount()
    expect(within(screen.getByRole('group', { name: 'Body parts' })).getAllByRole('button')).toHaveLength(15)
    expect(within(screen.getByRole('article', { name: 'Heart rate' })).getByText('72 bpm')).toBeInTheDocument()
    expect(screen.getByText('Example watch')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
    expect(screen.getByText(/not a personalised body scan/)).toBeInTheDocument()
  })
  it('filters readings by region without pretending they measure organ health', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Heart', exact: true }))
    expect(screen.getByText('Pumps blood around the body.')).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Heart rate' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Steps' })).not.toBeInTheDocument()
    act(() => viewer.current.pick('liver'))
    expect(screen.getByText(/No direct measurements for this selection/)).toBeInTheDocument()
    expect(viewer.current.calls.selects.at(-1)).toBe('liver')
    fireEvent.click(screen.getByRole('button', { name: 'Whole body' }))
    expect(screen.getByRole('article', { name: 'Steps' })).toBeInTheDocument()
  })
  it('preserves regional notes and actions', () => {
    R.addNote({ kind: 'injury', title: 'Knee note', region: 'bones', date: Date.now(), status: 'active', source: 'manual' })
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Skeleton' }))
    fireEvent.click(screen.getByRole('button', { name: 'Notes', exact: true }))
    expect(screen.getByText('Knee note')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add an injury or condition' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('records')
  })
  it('filters nutrition, opens food logging and closes normally', () => {
    const close = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Nutrition' }))
    expect(screen.queryByRole('article', { name: 'Heart rate' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Log a meal' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('food')
    fireEvent.click(screen.getByRole('button', { name: 'Close', exact: true }))
    expect(close).toHaveBeenCalledOnce()
  })
  it('reports refresh failures and keeps the last reported readings visible', async () => {
    mount()
    health.refresh.mockRejectedValueOnce(new Error('Health Connect is unavailable'))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh readings' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Health Connect is unavailable')
    expect(within(screen.getByRole('article', { name: 'Heart rate' })).getByText('72 bpm')).toBeInTheDocument()
  })
})
