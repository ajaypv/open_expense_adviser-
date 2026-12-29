// @vitest-environment jsdom
import '../../../../test/dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { BedtimeScreenTime } from './BedtimeScreenTime'

const native = vi.hoisted(() => ({
  supported: true,
  status: vi.fn(),
  readSleep: vi.fn(),
  readBeforeSleep: vi.fn(),
  openAccessSettings: vi.fn(),
  remove: vi.fn(),
  state: null as null | ((state: { isActive: boolean }) => void),
}))
vi.mock('../../../data/health', () => ({ readSleep: native.readSleep }))
vi.mock('@/native/screenTime', async (original) => ({
  ...await original<typeof import('@/native/screenTime')>(),
  screenTimeSupported: () => native.supported,
  ScreenTime: native,
}))
vi.mock('@capacitor/app', () => ({
  App: { addListener: vi.fn((_event, callback) => {
    native.state = callback
    return Promise.resolve({ remove: native.remove })
  }) },
}))

beforeEach(() => {
  vi.clearAllMocks()
  native.supported = true
  native.state = null
  native.status.mockResolvedValue({ supported: true, access: true })
  native.readSleep.mockResolvedValue([])
})

it('reads only when opened, excludes unavailable nights, and clears usage on background', async () => {
  const start = Date.now() - 60 * 60_000
  const sleep = [
    { start: new Date(start).toISOString(), end: new Date().toISOString(), totalMinutes: 60, asleepMinutes: 60, stages: {} },
    { start: new Date(start - 24 * 60 * 60_000).toISOString(), end: new Date(start).toISOString(), totalMinutes: 60, asleepMinutes: 60, stages: {} },
    { start: new Date(start - 8 * 24 * 60 * 60_000).toISOString(), end: new Date(start - 7 * 24 * 60 * 60_000).toISOString(), totalMinutes: 60, asleepMinutes: 60, stages: {} },
  ]
  native.readBeforeSleep.mockResolvedValue({ nights: [
    { sleepStart: start, screenOnMs: 1_800_000, appHistoryAvailable: true, apps: [{ packageName: 'browser', label: 'Browser', durationMs: 1_200_000 }] },
    { sleepStart: start - 24 * 60 * 60_000, screenOnMs: null, appHistoryAvailable: false, apps: [{ packageName: 'missing', label: 'Missing', durationMs: 3_000_000 }] },
    { sleepStart: start - 8 * 24 * 60 * 60_000, screenOnMs: 2_500_000, appHistoryAvailable: true, apps: [{ packageName: 'browser', label: 'Browser', durationMs: 2_400_000 }] },
  ] })
  render(<BedtimeScreenTime sleep={sleep} />)
  expect(native.status).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'View bedtime screen time' }))
  expect(await screen.findByText(/1 of 2 recent sleep sessions/)).toBeInTheDocument()
  expect(screen.getByText('History unavailable')).toBeInTheDocument()
  expect(screen.getByRole('list', { name: 'Top bedtime apps' })).toHaveTextContent('Browser')
  expect(screen.queryByText('Missing')).not.toBeInTheDocument()
  expect(screen.getByText(/Suggested goal/)).toHaveTextContent('40 min per recorded night. Suggested goal: at most 20 min')
  expect(screen.getByText(/This week:/)).toHaveTextContent('20 min per recorded night — within')
  act(() => native.state?.({ isActive: false }))
  expect(screen.queryByText('Browser')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Hide bedtime screen time' }))
  await waitFor(() => expect(native.remove).toHaveBeenCalledOnce())
})

it('does not read usage without Android access', async () => {
  native.status.mockResolvedValue({ supported: true, access: false })
  const start = new Date(Date.now() - 60 * 60_000).toISOString()
  render(<BedtimeScreenTime sleep={[{ start, end: start, totalMinutes: 0, asleepMinutes: 0, stages: {} }]} />)
  fireEvent.click(screen.getByRole('button', { name: 'View bedtime screen time' }))
  await screen.findByText(/Allow Usage Access in Android Settings/)
  expect(native.readBeforeSleep).not.toHaveBeenCalled()
})
