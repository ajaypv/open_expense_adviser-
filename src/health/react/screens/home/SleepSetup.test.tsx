// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SleepSetup } from './SleepSetup'

afterEach(() => localStorage.removeItem('h2ai.sleep.setup.v1'))

it('lets the user check a setup item and retains it on remount', () => {
  const { unmount } = render(<SleepSetup />)
  fireEvent.click(screen.getByRole('button', { name: 'Sleep, phone and home checklist' }))
  fireEvent.click(screen.getByRole('button', { name: 'Make the bedroom dark' }))
  expect(screen.getByRole('button', { name: 'Make the bedroom dark' })).toHaveAttribute('aria-pressed', 'true')
  unmount()
  render(<SleepSetup />)
  fireEvent.click(screen.getByRole('button', { name: 'Sleep, phone and home checklist' }))
  expect(screen.getByRole('button', { name: 'Make the bedroom dark' })).toHaveAttribute('aria-pressed', 'true')
})
