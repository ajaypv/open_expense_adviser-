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
  const { makeFakeViewer: make } = await import('../body/testViewer')
  viewer.current = make()
  return { getBodyViewer: () => viewer.current }
})

const data = {
  sleep: [],
  workouts: [],
  insights: { trends: { weight: [80, 79.5, null, 79] }, sleep: { score: 80 } },
  denied: [],
  empty: [],
  problems: [],
} as unknown as AppData
const health = vi.hoisted(() => ({ data: null as unknown }))
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ data: health.data, version: 0, days: 1 }) }))

function Probe() {
  const { sheet } = useHealthUi()
  return <p data-testid="sheet">{sheet ? sheet.id : 'none'}</p>
}

function mount(withData = true) {
  health.data = withData ? data : null
  const onClose = vi.fn()
  render(
    <HealthUiProvider>
      <BodySheet onClose={onClose} props={{}} />
      <Probe />
    </HealthUiProvider>,
  )
  return onClose
}

afterEach(() => {
  bodyUi.setLayer('overview')
  bodyUi.select(null)
  R.removeAllHealthRecords()
})

describe('The body page', () => {
  it('is a full page with the body, the layers, a chip for every part and the weight', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'Body' })).toBeInTheDocument()
    expect(screen.getByText('Drag sideways to turn · tap a part')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Body parts' })).getAllByRole('button')).toHaveLength(14)
    expect(screen.getByRole('button', { name: 'Heart, no data yet' })).toBeInTheDocument()
    expect(screen.getByText('No meals logged in the last 7 days.')).toBeInTheDocument()
    // Weight: the figure, the change, and a line for it.
    expect(screen.getByText('79')).toBeInTheDocument()
    expect(screen.getByText('−1 kg over the last 30 days')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Weight over the last 30 days' })).toBeInTheDocument()
    expect(screen.getByText(/Educational only, not medical advice/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
  })

  it('says what is missing for weight when there is none', () => {
    mount(false)
    expect(screen.getByText(/No weight yet/)).toBeInTheDocument()
    expect(screen.getByText('Connect Health Connect to see your weight here.')).toBeInTheDocument()
  })

  it('picks a part from its chip or from a tap on the body, shows why, and lets go on a second tap', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Heart, no data yet' }))
    expect(screen.getByRole('button', { name: 'Heart, no data yet' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Pumps blood around the body.')).toBeInTheDocument()
    expect(screen.getByText('Log a meal and this part will light up.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Heart · no data yet · details/ })).toBeInTheDocument()
    expect(viewer.current.calls.selects.at(-1)).toBe('heart')

    act(() => viewer.current.pick('lungs'))
    expect(screen.getByText('Breathing and airways.')).toBeInTheDocument()
    expect(viewer.current.calls.selects.at(-1)).toBe('lungs')

    fireEvent.click(screen.getByRole('button', { name: 'Lungs, no data yet' }))
    expect(screen.queryByText('Breathing and airways.')).not.toBeInTheDocument()
    expect(viewer.current.calls.selects.at(-1)).toBeNull()
  })

  it('marks a part that has a health note, in the notes layer and the detail', () => {
    R.addNote({ kind: 'injury', title: 'Sore knee', region: 'bones', date: new Date(2026, 10, 1).getTime(), status: 'active', source: 'manual' })
    mount()
    expect(screen.getByRole('button', { name: 'Bones, has a health note' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bones, has a health note' }))
    expect(screen.getByText('Your health notes')).toBeInTheDocument()
    expect(screen.getByText(/Sore knee · since/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lungs, no data yet' }))
    expect(screen.getByText('No injury or condition noted for this part. Add one in the chat and it will show here.')).toBeInTheDocument()
  })

  it('lists what would help, and a tap goes to where it is done', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: /^Log a meal/ }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('food')
  })

  it('closes', () => {
    const onClose = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })
})
