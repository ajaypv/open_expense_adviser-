import { beforeEach, describe, expect, it, vi } from 'vitest'
import { syncCheckups } from './checkupReminders'
import { CHECKUP_IDS, type Checkup } from '../data/checkups'

const api = vi.hoisted(() => ({ cancel: vi.fn(), schedule: vi.fn(), checkPermissions: vi.fn() }))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: api }))
vi.mock('./util', () => ({ NATIVE: true, DEMO: false }))
vi.mock('../../reminders/channel', () => ({ SOUND_FIELDS: {}, ensureChannel: vi.fn(), expandable: () => ({}) }))

const items: Checkup[] = [
  { kind: 'blood', enabled: true, month: 2, day: 28, intervalMonths: 12 },
  { kind: 'dentist', enabled: true, month: 12, day: 15, intervalMonths: 6 },
  { kind: 'eye', enabled: false, month: 1, day: 1, intervalMonths: 12 },
]

beforeEach(() => {
  vi.clearAllMocks()
  api.checkPermissions.mockResolvedValue({ display: 'granted' })
  api.cancel.mockResolvedValue(undefined)
  api.schedule.mockResolvedValue(undefined)
})

describe('check-up notification synchronization', () => {
  it('schedules independent recurring calendar rules and cancels obsolete IDs', async () => {
    await syncCheckups(items)
    expect(api.cancel).toHaveBeenCalledWith({ notifications: CHECKUP_IDS.map((id) => ({ id })) })
    const notifications = api.schedule.mock.calls[0][0].notifications
    expect(notifications).toHaveLength(3)
    expect(notifications.map((notification: { schedule: { on: { month: number } } }) => notification.schedule.on.month)).toEqual([1, 11, 5])
  })

  it('does not disturb existing reminders when notification permission is denied', async () => {
    api.checkPermissions.mockResolvedValue({ display: 'denied' })
    await expect(syncCheckups(items)).rejects.toThrow('Allow notifications')
    expect(api.cancel).not.toHaveBeenCalled()
  })

  it('cancels reminders when all are disabled', async () => {
    await syncCheckups(items.map((item) => ({ ...item, enabled: false })))
    expect(api.cancel).toHaveBeenCalledOnce()
    expect(api.schedule).not.toHaveBeenCalled()
  })
})
