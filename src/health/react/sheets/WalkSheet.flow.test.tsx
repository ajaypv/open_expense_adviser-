// @vitest-environment jsdom
import '../../../test/dom'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Shell } from '../food/testing'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data: null, days: 1, setDays: () => {}, status: 'ready' }) }))

// A fake phone: a step sensor that the test feeds by hand, with a permission that can be refused.
const phone = vi.hoisted(() => ({ listener: null as null | ((e: { numberOfSteps?: number }) => void), permission: 'granted', started: false }))
vi.mock('../../data/liveWalk', async (orig) => {
  const m = await orig<typeof import('../../data/liveWalk')>()
  const api = {
    isAvailable: async () => ({ stepCounting: true }),
    checkPermissions: async () => ({ activityRecognition: phone.permission }),
    requestPermissions: async () => ({ activityRecognition: phone.permission }),
    startMeasurementUpdates: async () => void (phone.started = true),
    stopMeasurementUpdates: async () => void (phone.started = false),
    addListener: async (_e: string, cb: (e: { numberOfSteps?: number }) => void) => {
      phone.listener = cb
      return { remove: async () => void (phone.listener = null) }
    },
  }
  return { ...m, liveWalk: new m.LiveWalk({ native: true, demo: false, now: () => Date.now(), pedometer: async () => api, todaySteps: async () => 5200, baseToday: () => 4000 }) }
})

async function open() {
  const user = userEvent.setup()
  render(<Shell open="walk" />)
  await screen.findByRole('heading', { name: 'Live walk' })
  return user
}

beforeEach(() => {
  localStorage.clear()
  phone.permission = 'granted'
  phone.listener = null
  phone.started = false
})

describe('Live walk', () => {
  it('starts when it opens, and shows the figure, the steps, the pace and today against the goal', async () => {
    await open()
    expect(await screen.findByText('Live from your phone’s step counter.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'A figure standing still' })).toBeInTheDocument()
    expect(screen.getByLabelText('0 steps this walk')).toBeInTheDocument()
    expect(screen.getByText('4,000 steps today · goal 8,000')).toBeInTheDocument()

    act(() => phone.listener?.({ numberOfSteps: 0 }))
    await new Promise((r) => setTimeout(r, 1100))
    act(() => phone.listener?.({ numberOfSteps: 3 }))
    expect(await screen.findByLabelText('3 steps this walk')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'A figure walking' })).toBeInTheDocument()
    expect(screen.getByText('4,003 steps today · goal 8,000')).toBeInTheDocument()
    expect(screen.getByText('Distance (about)').nextElementSibling).toHaveTextContent('2 m')
  })

  it('lets go of the sensor when it is closed', async () => {
    const user = await open()
    await screen.findByText('Live from your phone’s step counter.')
    expect(phone.started).toBe(true)
    await user.click(screen.getByRole('button', { name: /close/i }))
    await waitFor(() => expect(phone.started).toBe(false))
    expect(phone.listener).toBeNull()
  })

  it('stops on Stop, and starts a new walk from zero', async () => {
    const user = await open()
    await screen.findByText('Live from your phone’s step counter.')
    act(() => phone.listener?.({ numberOfSteps: 0 }))
    await new Promise((r) => setTimeout(r, 1100))
    act(() => phone.listener?.({ numberOfSteps: 8 }))
    await screen.findByLabelText('8 steps this walk')
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(await screen.findByText('Stopped.')).toBeInTheDocument()
    expect(screen.getByLabelText('8 steps this walk')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start a new walk' }))
    expect(await screen.findByLabelText('0 steps this walk')).toBeInTheDocument()
  })

  it('says what to allow when the permission is refused, and offers the watch instead', async () => {
    phone.permission = 'denied'
    const user = await open()
    expect(await screen.findByRole('alert')).toHaveTextContent('Allow "Physical activity"')
    await user.click(screen.getByRole('button', { name: 'Use my watch or band instead' }))
    expect(await screen.findByText(/From your watch or band through Health Connect/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('5,200 steps today · goal 8,000')).toBeInTheDocument()
    expect(localStorage.getItem('h2ai.walk.source')).toBe('health')
  })

  it('is honest about how a watch gets its steps in', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Watch or band' }))
    expect(screen.getByText(/sends its steps to Health Connect when it syncs/)).toBeInTheDocument()
  })
})
