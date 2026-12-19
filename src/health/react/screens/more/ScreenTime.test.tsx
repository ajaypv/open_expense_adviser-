// @vitest-environment jsdom
import '../../../../test/dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ScreenTimeCard } from './ScreenTime'
import type { ScreenTimeDay } from '@/native/screenTime'

const native = vi.hoisted(() => ({
  supported: true,
  status: vi.fn(),
  readDay: vi.fn(),
  openAccessSettings: vi.fn(),
  remove: vi.fn(),
  state: null as null | ((state: { isActive: boolean }) => void),
}))
vi.mock('@/native/screenTime', async importOriginal => ({
  ...await importOriginal<typeof import('@/native/screenTime')>(),
  screenTimeSupported: () => native.supported,
  ScreenTime: native,
}))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn((_event, callback) => {
      native.state = callback
      return Promise.resolve({ remove: native.remove })
    }),
  },
}))

const day: ScreenTimeDay = {
  start: Date.UTC(2026, 11, 13), end: Date.UTC(2026, 11, 13, 12), timeZone: 'UTC',
  totalMs: 5_400_000,
  apps: [
    { label: 'Browser', packageName: 'test.browser', durationMs: 3_600_000 },
    { label: 'Chat', packageName: 'test.chat', durationMs: 1_800_000 },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  native.supported = true
  native.state = null
  native.status.mockResolvedValue({ supported: true, access: true })
  native.readDay.mockResolvedValue(day)
  native.openAccessSettings.mockResolvedValue(undefined)
})

function open() {
  render(<ScreenTimeCard />)
  fireEvent.click(screen.getByRole('button', { name: 'View screen time' }))
}

describe('Screen time', () => {
  it('does not read until opened and never fabricates browser usage', () => {
    native.supported = false
    render(<ScreenTimeCard />)
    expect(native.status).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'View screen time' }))
    expect(screen.getByRole('status')).toHaveTextContent('Available in the Android app')
    expect(native.status).not.toHaveBeenCalled()
    expect(native.readDay).not.toHaveBeenCalled()
  })

  it('requires access and reads on return from Android Settings', async () => {
    native.status.mockResolvedValue({ supported: true, access: false })
    open()
    await screen.findByText(/Allow Usage Access for Alifebook/)
    expect(native.readDay).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Allow Usage Access' }))
    await waitFor(() => expect(native.openAccessSettings).toHaveBeenCalledOnce())
    native.status.mockResolvedValue({ supported: true, access: true })
    act(() => native.state?.({ isActive: true }))
    expect(await screen.findByText('1 h 30 min')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'App usage' })).toHaveTextContent('Browser')
    expect(native.readDay).toHaveBeenCalledWith({ daysAgo: 0 })
  })

  it('switches days without allowing an old response to replace the new day', async () => {
    let resolveOld!: (value: ScreenTimeDay) => void
    native.readDay.mockReturnValueOnce(new Promise<ScreenTimeDay>(resolve => { resolveOld = resolve }))
    open()
    await waitFor(() => expect(native.readDay).toHaveBeenCalledOnce())
    fireEvent.click(screen.getByRole('button', { name: 'Yesterday' }))
    await screen.findByText('Browser')
    expect(native.readDay).toHaveBeenLastCalledWith({ daysAgo: 1 })
    await act(async () => resolveOld({ ...day, apps: [{ label: 'Stale', packageName: 'stale', durationMs: 30_000 }] }))
    expect(screen.queryByText('Stale')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yesterday' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('clears usage on background, rechecks revocation, and removes the listener on close', async () => {
    open()
    await screen.findByText('Browser')
    act(() => native.state?.({ isActive: false }))
    expect(screen.queryByText('Browser')).not.toBeInTheDocument()
    native.status.mockResolvedValue({ supported: true, access: false })
    act(() => native.state?.({ isActive: true }))
    await screen.findByText(/Allow Usage Access for Alifebook/)
    expect(native.readDay).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Hide screen time' }))
    await waitFor(() => expect(native.remove).toHaveBeenCalledOnce())
  })

  it('shows read and settings failures explicitly and permits retry', async () => {
    native.readDay.mockRejectedValueOnce(new Error('Android history is unavailable'))
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('Android history is unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Refresh screen time' }))
    await screen.findByText('Browser')
    native.openAccessSettings.mockRejectedValueOnce(new Error('Open Usage access manually'))
    fireEvent.click(screen.getByRole('button', { name: 'Manage Usage Access' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Open Usage access manually')
  })

  it('explains empty history rather than inventing usage', async () => {
    native.readDay.mockResolvedValue({ ...day, totalMs: 0, apps: [] })
    open()
    expect(await screen.findByText(/No app activity was reported/)).toBeInTheDocument()
    expect(screen.getByText('0 min')).toBeInTheDocument()
  })
})
