// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import { resetScansForTest, scans } from '../../data/bodyScan'
import { Shell } from '../food/testing'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data: null, days: 1, setDays: () => {}, status: 'ready' }) }))
vi.mock('../../data/gemini', async (orig) => ({
  ...(await orig<typeof import('../../data/gemini')>()),
  photoToJpeg: vi.fn(async () => ({ base64: 'QUJD', dataUrl: 'data:image/jpeg;base64,QUJD', bytes: 3, originalBytes: 4_000_000, width: 540, height: 2000, tokens: 258 })),
}))
vi.mock('../../data/bodyScanRead', () => ({
  readBodyScan: vi.fn(async () => ({
    values: { weight: 76.9, bmi: 29.3, bodyFat: 24.16, muscleRate: 72.05, bodyWater: 54.76, bmr: 1629, metabolicAge: 28, bodyScore: 79 },
    labels: { weight: 'OBESE', bodyFat: 'OVER WEIGHT', bodyWater: 'EXCELLENT' },
    obesityLevel: 'OWT',
    obesityGrade: 'Pre-obesity',
    about: { age: 24, height: '5.4', gender: 'male' },
  })),
}))

const toasts: { message: string; run?: () => void }[] = []
beforeEach(() => {
  toasts.length = 0
  localStorage.clear()
  resetScansForTest()
  setNotifier((o) => toasts.push({ message: o.message, run: o.onAction }))
})

async function open() {
  const user = userEvent.setup()
  render(<Shell open="scan" />)
  await screen.findByRole('heading', { name: 'Body composition' })
  return user
}

describe('Body composition', () => {
  it('starts empty and says what it is for', async () => {
    await open()
    expect(screen.getByText('No body scans yet')).toBeInTheDocument()
    expect(screen.queryByText('Earlier scans')).not.toBeInTheDocument()
  })

  it('opens directly in the form when launched from the manual Coach shortcut', async () => {
    render(<Shell open="scan" props={{ start: 'manual' }} />)
    expect(await screen.findByLabelText('Body weight (kg)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save scan' })).toBeInTheDocument()
    expect(scans()).toHaveLength(0)
  })

  it('types a scan in and shows it as tiles', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Type it in' }))
    await user.type(screen.getByLabelText('Body weight (kg)'), '76.9')
    await user.type(screen.getByLabelText('Body fat (%)'), '24.16')
    await user.type(screen.getByLabelText('BMR (kcal)'), '1629')
    await user.click(screen.getByRole('button', { name: 'Save scan' }))
    expect(await screen.findByText('Latest scan')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /^Body weight: 76\.90 kg/ })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /^BMR: 1,629 kcal/ })).toBeInTheDocument()
    expect(scans()).toHaveLength(1)
    expect(toasts.map((t) => t.message)).toContain('Body scan saved')
  })

  it('asks for at least one number, and refuses one that cannot be true', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Type it in' }))
    await user.click(screen.getByRole('button', { name: 'Save scan' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter at least one number.')
    await user.type(screen.getByLabelText('Body weight (kg)'), '5')
    await user.click(screen.getByRole('button', { name: 'Save scan' }))
    expect(screen.getByRole('alert')).toHaveTextContent('A number looks wrong')
    expect(scans()).toHaveLength(0)
  })

  it('reads a screenshot, lets the numbers be checked, and keeps the scan with its words under the numbers', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k-123')
    const user = await open()
    await user.upload(screen.getByLabelText('Choose a screenshot of the report'), new File(['x'], 'report.png', { type: 'image/png' }))
    expect(await screen.findByText('Check what was read')).toBeInTheDocument()
    expect(screen.getByLabelText('Body weight (kg)')).toHaveValue(76.9)
    expect(screen.getByLabelText('Body fat (%)')).toHaveValue(24.16)
    await user.clear(screen.getByLabelText('Body weight (kg)'))
    await user.type(screen.getByLabelText('Body weight (kg)'), '76.5')
    await user.click(screen.getByRole('button', { name: 'Save scan' }))
    const tile = await screen.findByRole('group', { name: /^Body weight: 76\.50 kg, obese/ })
    expect(within(tile).getByText('OBESE')).toBeInTheDocument()
    expect(screen.getByText('OWT')).toBeInTheDocument()
    expect(screen.getByText('Pre-obesity')).toBeInTheDocument()
    expect(screen.getByText(/Age 24 · male · 5\.4 ft/)).toBeInTheDocument()
    expect(scans()[0]).toMatchObject({ source: 'screenshot', obesityGrade: 'Pre-obesity' })
    expect(scans()[0].photo).toBeTruthy()
    expect(screen.getByRole('button', { name: /Your screenshot/ })).toBeInTheDocument()
  })

  it('asks for the AI key first when there is none', async () => {
    const user = await open()
    await user.upload(screen.getByLabelText('Choose a screenshot of the report'), new File(['x'], 'report.png', { type: 'image/png' }))
    expect(await screen.findByText(/Reading a screenshot needs your AI key/)).toBeInTheDocument()
  })

  it('shows how a number moved since the scan before, lists earlier scans, and deletes one with Undo', async () => {
    const user = await open()
    const add = async (w: string) => {
      await user.click(screen.getByRole('button', { name: 'Type it in' }))
      await user.type(screen.getByLabelText('Body weight (kg)'), w)
      await user.click(screen.getByRole('button', { name: 'Save scan' }))
      await screen.findByText('Latest scan')
    }
    await add('77.4')
    await new Promise((r) => setTimeout(r, 5))
    await add('76.2')
    const tile = screen.getByRole('group', { name: /^Body weight: 76\.20 kg/ })
    expect(tile).toHaveTextContent('1.20')
    expect(tile).toHaveTextContent('Down')
    expect(screen.getByText('Earlier scans')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /^Delete the scan of/ })[0])
    await waitFor(() => expect(scans()).toHaveLength(1))
    toasts.find((t) => t.message === 'Scan deleted')!.run!()
    expect(scans()).toHaveLength(2)
  })
})
