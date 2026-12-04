// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useHealthUi, HealthUiProvider } from '../HealthUi'
import { BodyPreview } from './BodyPreview'
import { bodyUi } from './bodyState'

const viewer = vi.hoisted(() => ({ current: null as unknown as ReturnType<typeof import('./testViewer').makeFakeViewer> }))
vi.mock('../../body/bodyViewer', async () => {
  const { makeFakeViewer: make } = await import('./testViewer')
  viewer.current = make()
  return { getBodyViewer: () => viewer.current }
})
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ data: null, version: 0, days: 1 }) }))

/** Shows which sheet the preview asked for. */
function Probe() {
  const { sheet } = useHealthUi()
  return <p data-testid="sheet">{sheet ? `${sheet.id} ${JSON.stringify(sheet.props)}` : 'none'}</p>
}

function mount(onOpen = vi.fn()) {
  render(
    <HealthUiProvider>
      <BodyPreview onOpen={onOpen} />
      <Probe />
    </HealthUiProvider>,
  )
  return onOpen
}

afterEach(() => {
  bodyUi.setLayer('overview')
  bodyUi.select(null)
})

describe('BodyPreview on Home', () => {
  it('says what is missing, and the one step that would light up the most', () => {
    mount()
    expect(screen.getByRole('region', { name: 'Your body' })).toBeInTheDocument()
    expect(screen.getByText('Connect once to show activity, sleep and weight from your watch and apps.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Connect Health Connect' })).toBeInTheDocument()
    expect(screen.getByText('No parts have data behind them yet')).toBeInTheDocument()
  })

  it('opens the full page from the expand button, and from a tap on a part (with that part picked)', () => {
    const onOpen = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Open the body full size' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    act(() => viewer.current.pick('heart'))
    expect(onOpen).toHaveBeenCalledTimes(2)
    expect(bodyUi.selected).toBe('heart')
    // A tap on empty space opens nothing.
    act(() => viewer.current.pick(null))
    expect(onOpen).toHaveBeenCalledTimes(2)
  })

  it('switches what the body shows, and each layer says what it needs', () => {
    mount()
    const group = screen.getByRole('group', { name: 'What to show on the body' })
    expect(group.querySelector('[aria-pressed="true"]')).toHaveTextContent('Overview')
    fireEvent.click(screen.getByRole('button', { name: 'Nutrition' }))
    expect(screen.getByRole('button', { name: 'Nutrition' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Log a meal' })).toBeInTheDocument()
    expect(screen.getByText(/Meals on 3 more days would show how food supports/)).toBeInTheDocument()
    expect(bodyUi.layer).toBe('nutrition')
  })

  it('sends the next step to its sheet', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add an injury or condition' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('records {"editor":"note"}')
    fireEvent.click(screen.getByRole('button', { name: 'Nutrition' }))
    fireEvent.click(screen.getByRole('button', { name: 'Log a meal' }))
    expect(screen.getByTestId('sheet')).toHaveTextContent('food')
  })
})
