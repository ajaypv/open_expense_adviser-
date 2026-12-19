// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../data/health'
import type { Stored } from '../../data/summary'
import { AiSummaryCard, AiSummaryPage, AiSummaryPanel } from './index'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0 }) }))

const summary = vi.hoisted(() => ({ kept: null as unknown, make: vi.fn(), clear: vi.fn() }))
vi.mock('../../data/summary', () => ({
  cachedSummary: () => summary.kept,
  makeSummary: (...args: unknown[]) => summary.make(...args),
  clearSummary: () => {
    summary.kept = null
    summary.clear()
  },
}))

const stored = (over: Partial<Stored['summary']> = {}): Stored => ({
  day: 'today',
  at: new Date(2026, 10, 6, 14, 5).getTime(),
  summary: {
    score: 68,
    food: [{ name: 'Eggs and toast', uses: 'Protein repairs muscle.', effect: 'Steady energy this morning.' }],
    exercise: [],
    headline: 'Active day, but sleep is the weak spot.',
    today: 'You are at 74% of your step goal.',
    wins: ['Steps are ahead of your 7-day average.'],
    watch: ['Sleep was 1 h 50 m under target.'],
    todo: ['Walk 20 minutes after dinner.', 'Add a protein food.', 'Be in bed earlier.'],
    areas: [{ region: 'brain', level: 'watch', note: 'Short sleep two nights in a row.', tip: 'A wind-down hour helps.', short: 'short sleep' }],
    ...over,
  },
})

const data = { now: new Date(), days: 1, byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null } as unknown as AppData

beforeEach(() => {
  summary.kept = null
  summary.make.mockReset()
  summary.clear.mockReset()
})

describe('AiSummaryPanel', () => {
  it('offers the button and says what is sent, before anything is sent', () => {
    render(<AiSummaryPanel data={data} />)
    expect(screen.getByText(/A short look at what went well/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Summarise my day' })).toBeInTheDocument()
    expect(screen.getByText(/sent to the AI model you set up/)).toBeInTheDocument()
    expect(summary.make).not.toHaveBeenCalled()
  })

  it('asks for the Gemini key first, saves it on the phone, and then makes the summary', async () => {
    summary.make.mockResolvedValue(stored())
    render(<AiSummaryPanel data={data} />)
    fireEvent.click(screen.getByRole('button', { name: 'Summarise my day' }))
    expect(screen.getByText(/Add your Gemini key \(or an AI Gateway key under More\) to use the summary/)).toBeInTheDocument()
    expect(summary.make).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Gemini API key'), { target: { value: 'abc123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }))
    expect(await screen.findByText('Active day, but sleep is the weak spot.')).toBeInTheDocument()
    expect(localStorage.getItem('h2ai.gemini.key')).toBe('abc123')
    expect(summary.make).toHaveBeenCalledWith('abc123', data)
  })

  it('shows the summary kept for today without asking again', () => {
    summary.kept = stored()
    localStorage.setItem('h2ai.gemini.key', 'k')
    render(<AiSummaryPanel data={data} />)
    expect(screen.getByRole('img', { name: 'Day score 68 out of 100' })).toBeInTheDocument()
    expect(screen.getByText('A mixed day')).toBeInTheDocument()
    expect(screen.getByText('You are at 74% of your step goal.')).toBeInTheDocument()
    expect(screen.getByText('Eggs and toast')).toBeInTheDocument()
    expect(screen.getByText(/Protein repairs muscle/)).toBeInTheDocument()
    expect(screen.getByText('No workout or long walk yet today.')).toBeInTheDocument()
    for (const item of ['Walk 20 minutes after dinner.', 'Sleep was 1 h 50 m under target.', 'Steps are ahead of your 7-day average.']) expect(screen.getByText(item)).toBeInTheDocument()
    expect(screen.getByText(/Updated .*\. A coach’s read of your numbers, not medical advice\./)).toBeInTheDocument()
    expect(summary.make).not.toHaveBeenCalled()
  })

  it('shows the note for a body part when its chip is tapped, and tells the caller', () => {
    summary.kept = stored()
    const onArea = vi.fn()
    render(<AiSummaryPanel data={data} onArea={onArea} />)
    const chip = screen.getByRole('button', { name: /^Brain/ })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Short sleep two nights in a row.')).toBeInTheDocument()
    expect(screen.getByText('Try: A wind-down hour helps.')).toBeInTheDocument()
    expect(onArea).toHaveBeenCalledWith('brain')
  })

  it('says what went wrong and offers to try again', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    summary.make.mockRejectedValue(new Error('Gemini is busy. Try again in a minute.'))
    render(<AiSummaryPanel data={data} />)
    fireEvent.click(screen.getByRole('button', { name: 'Summarise my day' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Gemini is busy. Try again in a minute.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows that it is working while it waits', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    let finish: (s: Stored) => void = () => {}
    summary.make.mockReturnValue(new Promise<Stored>((r) => { finish = r }))
    render(<AiSummaryPanel data={data} />)
    fireEvent.click(screen.getByRole('button', { name: 'Summarise my day' }))
    expect(screen.getByRole('status')).toHaveTextContent('Reading your day…')
    finish(stored())
    expect(await screen.findByText('Active day, but sleep is the weak spot.')).toBeInTheDocument()
  })

  it('makes a new summary on "Summarise again"', async () => {
    summary.kept = stored()
    localStorage.setItem('h2ai.gemini.key', 'k')
    summary.make.mockResolvedValue(stored({ headline: 'A calmer day.' }))
    render(<AiSummaryPanel data={data} />)
    fireEvent.click(screen.getByRole('button', { name: 'Summarise again' }))
    expect(summary.clear).toHaveBeenCalled()
    expect(await screen.findByText('A calmer day.')).toBeInTheDocument()
  })

  it('starts by itself with `auto` when a summary is missing, once', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    summary.make.mockResolvedValue(stored())
    render(<AiSummaryPanel data={data} auto />)
    expect(await screen.findByText('Active day, but sleep is the weak spot.')).toBeInTheDocument()
    expect(summary.make).toHaveBeenCalledTimes(1)
  })

  it('does not start by itself with `auto` when one is kept', () => {
    summary.kept = stored()
    render(<AiSummaryPanel data={data} auto />)
    expect(summary.make).not.toHaveBeenCalled()
  })
})

describe('AiSummaryCard and AiSummaryPage', () => {
  it('is the panel under the heading "Today’s AI summary"', () => {
    render(<AiSummaryCard data={data} />)
    expect(screen.getByRole('heading', { name: 'Today’s AI summary' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Summarise my day' })).toBeInTheDocument()
  })

  it('is a page with a title and a close button, which closes before a body part is opened', async () => {
    summary.kept = stored()
    const onClose = vi.fn()
    const onArea = vi.fn()
    render(<AiSummaryPage data={data} onClose={onClose} onArea={onArea} />)
    expect(screen.getByRole('heading', { name: 'Today’s summary' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Brain/ }))
    await waitFor(() => expect(onArea).toHaveBeenCalledWith('brain'))
    expect(onClose).toHaveBeenCalled()
  })

  it('closes from its button', () => {
    const onClose = vi.fn()
    render(<AiSummaryPage data={data} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })
})
