// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HealthUiProvider, useHealthUi } from '../HealthUi'
import { HealthSheetHost } from './index'
import BreathingSheet from './BreathingSheet'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const orb = () => screen.getByTestId('breath-orb')
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('BreathingSheet', () => {
  it('starts ready, with two minutes and the way to do it written out', () => {
    render(<BreathingSheet onClose={() => {}} props={{}} />)
    expect(screen.getByRole('heading', { name: 'Guided breathing' })).toBeInTheDocument()
    expect(screen.getByText(/Breathe in through your nose for 4 seconds and out slowly for 6/)).toBeInTheDocument()
    expect(screen.getByText('Ready')).toBeInTheDocument()
    expect(screen.getByText('2:00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2 min' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Stop if you feel dizzy. This is relaxation, not medical advice.')).toBeInTheDocument()
  })

  it('breathes in for four seconds, then out for six, with the clock counting down and the circle following', () => {
    render(<BreathingSheet onClose={() => {}} props={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByText('Breathe in')).toBeInTheDocument()
    expect(orb()).toHaveAttribute('data-phase', 'in')
    expect(orb().style.transition).toContain('4s')
    wait(3000)
    expect(screen.getByText('Breathe in')).toBeInTheDocument()
    expect(screen.getByText('1:57')).toBeInTheDocument()
    wait(1250)
    expect(screen.getByText('Breathe out')).toBeInTheDocument()
    expect(orb()).toHaveAttribute('data-phase', 'out')
    expect(orb().style.transition).toContain('6s')
    wait(6000)
    expect(screen.getByText('Breathe in')).toBeInTheDocument()
  })

  it('hides the length choice while it runs and stops when asked', () => {
    render(<BreathingSheet onClose={() => {}} props={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.queryByRole('button', { name: '5 min' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByText('Ready')).toBeInTheDocument()
    expect(screen.getByText('2:00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '5 min' })).toBeInTheDocument()
    wait(10_000)
    expect(screen.getByText('Ready')).toBeInTheDocument()
  })

  it('runs for the length chosen and says "Well done" at the end', () => {
    render(<BreathingSheet onClose={() => {}} props={{}} />)
    fireEvent.click(screen.getByRole('button', { name: '1 min' }))
    expect(screen.getByText('1:00')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    wait(30_000)
    expect(screen.getByText('0:30')).toBeInTheDocument()
    wait(30_500)
    expect(screen.getByText('Well done')).toBeInTheDocument()
    expect(screen.getByText('Notice how you feel')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it('jumps instead of gliding when the person asked for less motion', () => {
    const query = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...query(q), matches: q.includes('reduce') })) as typeof window.matchMedia
    render(<BreathingSheet onClose={() => {}} props={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(orb().style.transition).toContain('0s')
    window.matchMedia = query
  })

  it('stops its clock when the sheet is closed', () => {
    const clear = vi.spyOn(window, 'clearInterval')
    const { unmount } = render(<BreathingSheet onClose={() => {}} props={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    unmount()
    expect(clear).toHaveBeenCalled()
  })

  it('opens with openSheet("breathing") through the host', async () => {
    vi.useRealTimers()
    const Opener = () => {
      const { openSheet } = useHealthUi()
      return <button onClick={() => openSheet('breathing')}>Open breathing</button>
    }
    render(
      <HealthUiProvider>
        <Opener />
        <HealthSheetHost />
      </HealthUiProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open breathing' }))
    expect(await screen.findByRole('heading', { name: 'Guided breathing' })).toBeInTheDocument()
  })
})
