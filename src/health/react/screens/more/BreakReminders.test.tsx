// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { BreakRemindersCard } from './BreakReminders'

const mocks = vi.hoisted(() => ({ settings: vi.fn(), configure: vi.fn(), permission: vi.fn(), speak: vi.fn() }))
vi.mock('@/widget/native', () => ({ isAndroidApp: () => true }))
vi.mock('@/native/breakReminders', () => ({ BreakReminders: mocks }))
vi.mock('../../../core/reminders', () => ({ askPermission: mocks.permission }))
vi.mock('../../../data/lineAudio', async (original) => ({ ...await original<typeof import('../../../data/lineAudio')>(), speakLine: mocks.speak }))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.settings.mockResolvedValue({ sit: false, eyes: false, meal: false, speak: false, voiceReady: false, from: 480, to: 1260, applied: true })
  mocks.configure.mockResolvedValue(undefined)
  mocks.permission.mockResolvedValue(true)
  mocks.speak.mockResolvedValue({ type: 'audio/mpeg', data: new Uint8Array([1, 2, 3]).buffer })
})

it('applies opted-in breaks and walk reminders with active hours', async () => {
  render(<BreakRemindersCard />)
  fireEvent.click(await screen.findByRole('switch', { name: /^Move every 30 minutes/ }))
  fireEvent.click(screen.getByRole('switch', { name: /^Eye break every 20 minutes/ }))
  fireEvent.click(screen.getByRole('switch', { name: /^10-minute walk after a meal/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Save reminder settings' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Reminder settings applied.')
  expect(mocks.configure).toHaveBeenCalledWith({ sit: true, eyes: true, meal: true, speak: false, from: 480, to: 1260 })
})

it('prepares generic voice clips only after spoken reminders are enabled and saved', async () => {
  render(<BreakRemindersCard />)
  fireEvent.click(await screen.findByRole('switch', { name: /^Move every 30 minutes/ }))
  expect(screen.queryByText(/Voice setup sends/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('switch', { name: /^Speak movement and walk reminders/ }))
  expect(screen.getByText(/Voice setup sends/)).toHaveTextContent('No meal or health data is sent')
  expect(mocks.speak).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Save reminder settings' }))
  expect(await screen.findByText('Reminder settings applied.')).toBeInTheDocument()
  expect(mocks.speak).toHaveBeenCalledTimes(2)
  expect(mocks.configure).toHaveBeenCalledWith(expect.objectContaining({
    speak: true,
    voiceClips: { sit: { audio: 'AQID', ext: 'mp3' }, meal: { audio: 'AQID', ext: 'mp3' } },
  }))
})

it('does not apply settings if voice preparation fails', async () => {
  mocks.speak.mockRejectedValue(new Error('Gateway key required'))
  render(<BreakRemindersCard />)
  fireEvent.click(await screen.findByRole('switch', { name: /^Speak movement and walk reminders/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Save reminder settings' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Gateway key required')
  expect(screen.queryByText('Preparing two generic voice clips…')).not.toBeInTheDocument()
  expect(mocks.configure).not.toHaveBeenCalled()
})

it('reuses saved clips until the user explicitly prepares the voice again', async () => {
  mocks.settings.mockResolvedValue({ sit: true, eyes: false, meal: true, speak: true, voiceReady: true, from: 480, to: 1260, applied: true })
  render(<BreakRemindersCard />)
  fireEvent.click(await screen.findByRole('button', { name: 'Save reminder settings' }))
  await screen.findByText('Reminder settings applied.')
  expect(mocks.speak).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Prepare voice again' }))
  await screen.findByText('Reminder settings applied.')
  expect(mocks.speak).toHaveBeenCalledTimes(2)
})

it('reports denied notification permission without applying settings', async () => {
  mocks.permission.mockResolvedValue(false)
  render(<BreakRemindersCard />)
  fireEvent.click(await screen.findByRole('switch', { name: /^Eye break every 20 minutes/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Save reminder settings' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Notification permission was not granted')
  expect(mocks.configure).not.toHaveBeenCalled()
})
