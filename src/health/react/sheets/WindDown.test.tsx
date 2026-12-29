// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { WindDown } from './WindDown'

afterEach(() => vi.useRealTimers())

it('toggles checklist steps and finishes a one-minute pulse timer', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T20:00:00Z'))
  render(<WindDown />)
  const screens = screen.getByRole('button', { name: 'Put screens away' })
  expect(screens).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(screens)
  expect(screens).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'Start pulse timer' }))
  expect(screen.getByRole('timer', { name: 'Pulse time remaining' })).toHaveTextContent('1:00')
  act(() => vi.advanceTimersByTime(60_000))
  expect(screen.getByRole('status')).toHaveTextContent('One minute finished.')
  expect(screen.getByRole('button', { name: 'Start pulse timer' })).toBeEnabled()
})

it('uses elapsed wall time after the page returns to the foreground', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T20:00:00Z'))
  render(<WindDown />)
  fireEvent.click(screen.getByRole('button', { name: 'Start 60-minute timer' }))
  act(() => {
    vi.setSystemTime(new Date('2026-01-01T21:01:00Z'))
    fireEvent(document, new Event('visibilitychange'))
  })
  expect(screen.getByRole('status')).toHaveTextContent('Wind-down timer finished.')
})
