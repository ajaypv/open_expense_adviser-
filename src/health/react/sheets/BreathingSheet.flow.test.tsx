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

/** How often the haptics were called, counted by the spies in the vibration guide tests. */
const calls = vi.hoisted(() => ({ medium: 0, tap: 0, select: 0 }))
const orb = () => screen.getByTestId('breath-orb')
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('BreathingSheet', () => {
  it('keeps wind-down progress when opening and closing optional guided breathing', () => {
    render(<BreathingSheet onClose={() => {}} props={{ winddown: true }} />)
    expect(screen.queryByTestId('breath-orb')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Dim the lights' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start 60-minute timer' }))
    const guide = screen.getByRole('button', { name: 'Guided breathing' })
    fireEvent.click(guide)
    expect(orb()).toBeInTheDocument()
    wait(2000)
    fireEvent.click(guide)
    expect(screen.queryByTestId('breath-orb')).not.toBeInTheDocument()
    expect(screen.getByText('1 of 4 done')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent('59:58')
  })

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
    // The clock is looked at every 80 ms (for the vibration guide), so at 3 s it was last read at 2.96 s.
    expect(screen.getByText('1:58')).toBeInTheDocument()
    wait(1250)
    expect(screen.getByText('Breathe out')).toBeInTheDocument()
    expect(orb()).toHaveAttribute('data-phase', 'out')
    expect(orb().style.transition).toContain('6s')
    wait(6000)
    expect(screen.getByText('Breathe in')).toBeInTheDocument()
  })

  describe('the patterns', () => {
    beforeEach(() => localStorage.removeItem('h2ai.breath.pattern'))

    it('offers four, with Calm chosen to begin with, and remembers the one picked', () => {
      const { unmount } = render(<BreathingSheet onClose={() => {}} props={{}} />)
      expect(screen.getByRole('button', { name: 'Calm: in 4, out 6' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: 'Balanced: in 5, out 5' })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('button', { name: 'Box: in 4, hold 4, out 4, hold 4' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: '4-7-8: in 4, hold 7, out 8' }))
      expect(screen.getByText(/hold for 7 and breathe out slowly through your mouth for 8/)).toBeInTheDocument()
      expect(localStorage.getItem('h2ai.breath.pattern')).toBe('sleep')
      unmount()
      render(<BreathingSheet onClose={() => {}} props={{}} />)
      expect(screen.getByRole('button', { name: '4-7-8: in 4, hold 7, out 8' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('holds the circle still through the pauses of box breathing, big when full and small when empty', () => {
      render(<BreathingSheet onClose={() => {}} props={{}} />)
      fireEvent.click(screen.getByRole('button', { name: 'Box: in 4, hold 4, out 4, hold 4' }))
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      expect(orb()).toHaveAttribute('data-phase', 'in')
      wait(4250)
      expect(screen.getByText('Hold')).toBeInTheDocument()
      expect(orb()).toHaveAttribute('data-phase', 'full')
      expect(orb().style.transform).toBe('scale(1.3)')
      expect(orb().style.transition).toContain('0s')
      wait(4000)
      expect(orb()).toHaveAttribute('data-phase', 'out')
      expect(orb().style.transition).toContain('4s')
      wait(4000)
      expect(orb()).toHaveAttribute('data-phase', 'empty')
      expect(orb().style.transform).toBe('scale(0.75)')
      wait(4000)
      expect(orb()).toHaveAttribute('data-phase', 'in')
    })

    it('keeps the vibration silent during a pause', async () => {
      const { haptics } = await import('../../core/haptics')
      const medium = vi.spyOn(haptics, 'medium').mockImplementation(() => {})
      const tap = vi.spyOn(haptics, 'tap').mockImplementation(() => {})
      render(<BreathingSheet onClose={() => {}} props={{}} />)
      fireEvent.click(screen.getByRole('button', { name: 'Box: in 4, hold 4, out 4, hold 4' }))
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      wait(4250)
      const m = medium.mock.calls.length
      const t = tap.mock.calls.length
      wait(3500)
      expect(medium.mock.calls.length).toBe(m)
      expect(tap.mock.calls.length).toBe(t)
    })

    it('hides the choice while it runs', () => {
      render(<BreathingSheet onClose={() => {}} props={{}} />)
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      expect(screen.queryByRole('button', { name: /^Box:/ })).not.toBeInTheDocument()
    })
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

  describe('the vibration guide', () => {
    beforeEach(async () => {
      localStorage.removeItem('h2ai.breath.haptics')
      calls.medium = calls.tap = calls.select = 0
      const { haptics } = await import('../../core/haptics')
      vi.spyOn(haptics, 'medium').mockImplementation(() => void calls.medium++)
      vi.spyOn(haptics, 'tap').mockImplementation(() => void calls.tap++)
      vi.spyOn(haptics, 'select').mockImplementation(() => void calls.select++)
    })

    it('is on to begin with, and pulses firmly while breathing in and lightly while breathing out', () => {
      render(<BreathingSheet onClose={() => {}} props={{}} />)
      expect(screen.getByRole('switch', { name: 'Vibration guide' })).toHaveAttribute('aria-checked', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      calls.tap = 0 // the press on Start itself taps
      wait(3900)
      expect(calls.medium).toBeGreaterThanOrEqual(6) // the turn, then pulses that come quicker and quicker
      expect(calls.tap).toBe(0)
      wait(5000)
      expect(calls.tap).toBeGreaterThanOrEqual(5) // light pulses that slow down
    })

    it('can be switched off, which is kept, leaving only the tick where the breath turns', () => {
      render(<BreathingSheet onClose={() => {}} props={{}} />)
      fireEvent.click(screen.getByRole('switch', { name: 'Vibration guide' }))
      expect(localStorage.getItem('h2ai.breath.haptics')).toBe('0')
      calls.medium = 0
      fireEvent.click(screen.getByRole('button', { name: 'Start' }))
      calls.tap = 0 // the press on Start itself taps
      wait(9000)
      expect(calls.medium).toBe(0)
      expect(calls.tap).toBe(0)
      expect(calls.select).toBeGreaterThanOrEqual(2)
    })
  })

  it('keeps the pulses slower as the breath goes on out, and quicker as it goes in', async () => {
    const { pulseGap } = await import('./BreathingSheet')
    expect(pulseGap('in', 1)).toBeLessThan(pulseGap('in', 0))
    expect(pulseGap('out', 1)).toBeGreaterThan(pulseGap('out', 0))
  })

  it('has a heart rate alert, off, that only works in the phone app', () => {
    render(<BreathingSheet onClose={() => {}} props={{}} />)
    expect(screen.getByRole('heading', { name: 'Guided breathing' })).toBeInTheDocument()
    const alert = screen.getByRole('switch', { name: 'Alert me when it is high' })
    expect(alert).toHaveAttribute('aria-checked', 'false')
    expect(alert).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Send a test alert' })).not.toBeInTheDocument()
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
