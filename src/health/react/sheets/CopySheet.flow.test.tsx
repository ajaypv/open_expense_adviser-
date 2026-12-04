// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import { app } from '../../core/store'
import * as Food from '../../data/food'
import type { ExportData } from '../../data/types'
import { clearFood } from '../food/testing'
import CopySheet from './CopySheet'

const health = vi.hoisted(() => ({ setDays: vi.fn(), days: 1, status: 'ready' }))
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data: null, days: health.days, setDays: health.setDays, status: health.status }) }))

const exportData = (over: Partial<ExportData> = {}): ExportData => ({ source: 'Android Health Connect', generatedAt: new Date().toISOString(), rangeDays: 1, metrics: [], sleep: [], workouts: [], ...over })

const toasts: string[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
  clearFood()
  health.setDays.mockReset()
  health.days = 1
  health.status = 'ready'
  app.days = 1
  app.exportData = exportData()
})
afterEach(() => {
  setNotifier(() => {})
  app.exportData = null
})

const box = () => screen.getByLabelText('Text to copy') as HTMLTextAreaElement

describe('Copy for an AI agent', () => {
  it('shows the text that will be copied, with a question for the AI at the top, and what size it is', () => {
    render(<CopySheet onClose={() => {}} props={{}} />)
    expect(screen.getByRole('heading', { name: 'Copy for an AI agent' })).toBeInTheDocument()
    expect(screen.getByText('today')).toBeInTheDocument()
    expect(box().value).toMatch(/^Here is my health data from Android Health Connect \(read-only/)
    expect(box().value).toContain('## Notes')
    expect(screen.getByText(/^About [\d,]+ tokens, [\d,]+ words\. You can edit the text before copying\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Share/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /Include places/ })).not.toBeInTheDocument()
  })

  it('drops the question, and switches to the full JSON', async () => {
    const user = userEvent.setup()
    render(<CopySheet onClose={() => {}} props={{}} />)
    await user.click(screen.getByRole('switch', { name: 'Start with a question for the AI' }))
    expect(box().value).not.toContain('careful health and fitness coach')
    await user.click(screen.getByRole('button', { name: 'Full JSON' }))
    expect(box().value.startsWith('{')).toBe(true)
    expect(JSON.parse(box().value)).toMatchObject({ source: 'Android Health Connect', rangeDays: 1 })
    await user.click(screen.getByRole('switch', { name: 'Start with a question for the AI' }))
    expect(box().value).toMatch(/^Here is my health data from Android Health Connect as JSON/)
  })

  it('includes the meals logged, and the range it covers', () => {
    Food.addFood({ at: Date.now(), name: 'Chicken biryani', kcal: 640, protein: 37, carbs: 75, fat: 21, source: 'photo' })
    app.exportData = exportData({ rangeDays: 7 })
    health.days = 7
    render(<CopySheet onClose={() => {}} props={{}} />)
    expect(screen.getByText('the last 7 days')).toBeInTheDocument()
    expect(box().value).toContain('## Food log')
    expect(box().value).toContain('Chicken biryani, 640 kcal')
  })

  it('offers a range, and reads the data again for the one chosen', async () => {
    const user = userEvent.setup()
    render(<CopySheet onClose={() => {}} props={{}} />)
    expect(screen.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: '30 days' }))
    expect(health.setDays).toHaveBeenCalledWith(30)
  })

  it('copies the text, and copies the person’s own edits', async () => {
    const user = userEvent.setup()
    render(<CopySheet onClose={() => {}} props={{}} />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe(box().value)
    expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeInTheDocument()
    expect(toasts).toContain('Copied. Paste it into your AI app.')

    await user.clear(box())
    await user.type(box(), 'only this')
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe('only this')
  })

  it('says so when the data has not been read yet', () => {
    app.exportData = null
    render(<CopySheet onClose={() => {}} props={{}} />)
    expect(screen.getByText('Nothing to copy yet')).toBeInTheDocument()
    expect(screen.queryByLabelText('Text to copy')).not.toBeInTheDocument()
  })
})
