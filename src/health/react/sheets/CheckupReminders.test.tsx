// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { checkups, checkupsApplied } from '../../data/checkups'
import { CheckupReminders } from './CheckupReminders'

const sync = vi.hoisted(() => vi.fn())
vi.mock('../../core/checkupReminders', () => ({ syncCheckups: sync }))
vi.mock('../../core/reminders', () => ({ askPermission: vi.fn().mockResolvedValue(true) }))
vi.mock('../../core/util', () => ({ NATIVE: true, DEMO: false, errText: (e: unknown) => e instanceof Error ? e.message : String(e) }))

beforeEach(() => {
  sync.mockReset()
  sync.mockResolvedValue(undefined)
})
afterEach(() => {
  localStorage.removeItem('h2ai.checkups.v1')
  localStorage.removeItem('h2ai.checkups.applied.v1')
})

it('prevents invalid dates from blocking a later opt-out', async () => {
  render(<CheckupReminders />)
  const dental = screen.getByRole('switch', { name: 'Dental check-up reminder' })
  fireEvent.click(dental)
  fireEvent.change(screen.getByLabelText('Day (1–28)'), { target: { value: '31' } })
  const save = screen.getByRole('button', { name: 'Save reminder settings' })
  expect(save).toBeDisabled()
  expect(screen.getByRole('alert')).toHaveTextContent('1 to 28')
  fireEvent.click(dental)
  fireEvent.click(save)
  await screen.findByText('Reminder settings saved.')
  expect(checkups().every((item) => !item.enabled)).toBe(true)
})

it('saves an opted-in dental reminder and exposes a scheduling failure', async () => {
  render(<CheckupReminders />)
  fireEvent.click(screen.getByRole('switch', { name: 'Dental check-up reminder' }))
  expect(screen.getByRole('button', { name: 'Every 6 months' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'Save reminder settings' }))
  await screen.findByText('Reminder settings saved.')
  expect(checkups().find((item) => item.kind === 'dentist')).toMatchObject({ enabled: true, intervalMonths: 6 })
  expect(checkupsApplied(checkups())).toBe(true)
  sync.mockRejectedValueOnce(new Error('Scheduling failed'))
  fireEvent.click(screen.getByRole('button', { name: 'Save reminder settings' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Scheduling failed'))
  expect(checkupsApplied(checkups())).toBe(false)
})
