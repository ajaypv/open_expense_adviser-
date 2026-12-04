// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ctxHidden } from '../../data/aiContext'
import type { AppData } from '../../data/health'
import { Probe } from '../food/testing'
import { HealthUiProvider } from '../HealthUi'
import AiScreen from './Ai'

const data = { now: new Date(), days: 1, byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null } as unknown as AppData
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data, days: 1, setDays: () => {}, status: 'ready' }) }))

function mount() {
  render(
    <HealthUiProvider>
      <AiScreen />
      <Probe />
    </HealthUiProvider>,
  )
  return userEvent.setup()
}

describe('The AI page', () => {
  it('says what the assistant does and whether a key is saved', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'Your health assistant' })).toBeInTheDocument()
    expect(screen.getByText(/You need an AI Gateway or free Gemini key to use these/)).toBeInTheDocument()
  })

  it('says a key is in use once one is saved', () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    mount()
    expect(screen.getByText(/Using your Gemini key/)).toBeInTheDocument()
  })

  it('opens the chat from the ask box, the two tiles and each suggested question', async () => {
    const user = mount()
    await user.click(screen.getByRole('button', { name: /Ask or log anything/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:chat start:type')
    await user.click(screen.getByRole('button', { name: /^Photo of a meal/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('start:meal')
    await user.click(screen.getByRole('button', { name: /^Prescription or report/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('start:doc')
    await user.click(screen.getByRole('button', { name: 'Why might my sleep be short?' }))
    expect(screen.getByTestId('where')).toHaveTextContent('question:Why might my sleep be short?')
  })

  it('shows the day summary button and what the AI may see, and remembers a switch', async () => {
    const user = mount()
    expect(screen.getByRole('button', { name: 'Summarise my day' })).toBeInTheDocument()
    expect(screen.getByText('The AI can see all of these when you ask it to summarise or chat.')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /Food and water/ }))
    await user.click(screen.getByRole('switch', { name: /Sleep/ }))
    expect(screen.getByText('Hidden from the AI: sleep, food and water.')).toBeInTheDocument()
    expect(ctxHidden().map((c) => c.key).sort()).toEqual(['food', 'sleep'])
    await user.click(screen.getByRole('switch', { name: /Sleep/ }))
    expect(screen.getByText('Hidden from the AI: food and water.')).toBeInTheDocument()
  })
})
