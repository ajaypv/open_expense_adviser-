// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../../core/notify'

const native = vi.hoisted(() => ({ available: true, perm: 'granted' as 'granted' | 'denied' | 'prompt', exact: false, allow: true, sync: vi.fn(), openExact: vi.fn() }))
vi.mock('../../../core/reminders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core/reminders')>()
  return {
    ...actual,
    remindersAvailable: () => native.available,
    permissionState: async () => native.perm,
    exactAllowed: async () => native.exact,
    askPermission: async () => native.allow,
    syncReminders: async () => void native.sync(),
    openExactSettings: async () => void native.openExact(),
  }
})
vi.mock('../../HealthProvider', () => ({ useHealth: () => ({ data: null, version: 0, days: 1 }) }))

import { prefs } from '../../../core/reminders'
import { RemindersCard } from './Reminders'

const toasts: string[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
  Object.assign(native, { available: true, perm: 'granted', exact: false, allow: true })
  native.sync.mockClear()
  native.openExact.mockClear()
  localStorage.clear()
})
afterEach(() => setNotifier(() => {}))

describe('Reminders', () => {
  it('says they are not available in a browser', () => {
    native.available = false
    render(<RemindersCard />)
    expect(screen.getByText('Reminders work in the Android app. In a browser they are not available.')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('has a switch for doses (on) and for meal nudges (off), and says notifications are allowed', async () => {
    render(<RemindersCard />)
    expect(screen.getByRole('switch', { name: /Medicine and supplement doses/ })).toBeChecked()
    expect(screen.getByRole('switch', { name: /Meal and snack nudges/ })).not.toBeChecked()
    expect(screen.queryByRole('list', { name: 'Meal reminder times' })).not.toBeInTheDocument()
    expect(await screen.findByText('Notifications are allowed.')).toBeInTheDocument()
    // Exact alarms are off: reminders may be late, and the way to fix it is one tap away.
    fireEvent.click(await screen.findByRole('button', { name: 'Allow exact alarms' }))
    expect(native.openExact).toHaveBeenCalled()
  })

  it('switching meal nudges on shows the three times, saves, and sets the reminders again', async () => {
    const user = userEvent.setup()
    render(<RemindersCard />)
    await user.click(screen.getByRole('switch', { name: /Meal and snack nudges/ }))
    await waitFor(() => expect(prefs().meals).toBe(true))
    const times = screen.getByRole('list', { name: 'Meal reminder times' })
    expect(times).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Breakfast reminder on' })).toBeChecked()
    expect(screen.getByRole('button', { name: /Lunch reminder time/ })).toBeInTheDocument()
    expect(native.sync).toHaveBeenCalled()

    await user.click(screen.getByRole('switch', { name: 'Lunch reminder on' }))
    expect(prefs().slots.find((s) => s.id === 'lunch')?.on).toBe(false)
  })

  it('does not switch on, and says why, when notifications are not allowed', async () => {
    native.allow = false
    native.perm = 'denied'
    const user = userEvent.setup()
    render(<RemindersCard />)
    expect(await screen.findByText('Notifications are blocked for this app. Turn them on in Android settings to get reminders.')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /Meal and snack nudges/ }))
    expect(prefs().meals).toBe(false)
    expect(toasts).toContain('Allow notifications for this app in Android settings first.')
    expect(screen.getByRole('switch', { name: /Meal and snack nudges/ })).not.toBeChecked()
  })

  it('tells when Android has not been asked yet', async () => {
    native.perm = 'prompt'
    render(<RemindersCard />)
    expect(await screen.findByText('Notifications are not allowed yet. Android will ask when you switch a reminder on.')).toBeInTheDocument()
  })
})
