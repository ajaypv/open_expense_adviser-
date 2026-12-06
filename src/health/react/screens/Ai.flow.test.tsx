// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addMemory, clearMemory, coachMemory, memoryOn, setMemoryOn } from '../../data/coachMemory'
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

describe('The Coach page', () => {
  beforeEach(() => {
    localStorage.clear()
    clearMemory()
  })

  it('says what the assistant does and whether a key is saved', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'A coach that knows your day.' })).toBeInTheDocument()
    expect(screen.getByText(/Chat and photo tools need your own Gemini or Vercel AI Gateway key/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Set up your AI key' })).toBeInTheDocument()
  })

  it('says a key is in use once one is saved', () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    mount()
    expect(screen.getByText(/Using your Gemini key for chat and meal photos/)).toBeInTheDocument()
  })

  it('explains that an AI Gateway key does not power the daily summary', () => {
    localStorage.setItem('h2ai.gateway.key', 'vck_test')
    mount()
    expect(screen.getByText(/Chat and meal photos use your Vercel AI Gateway key/)).toBeInTheDocument()
    expect(screen.getByText('Your AI Gateway key works for chat, but this summary needs a Gemini key.')).toBeInTheDocument()
  })

  it('opens the chat from the main action, the two tiles and each suggested question', async () => {
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Set up your AI key' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:chat start:type')
    await user.click(screen.getByRole('button', { name: /^Photo of a meal/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('start:meal')
    await user.click(screen.getByRole('button', { name: /^Prescription or report/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('start:doc')
    await user.click(screen.getByRole('button', { name: 'Plan my day' }))
    expect(screen.getByTestId('where')).toHaveTextContent('question:Plan my day')
  })

  it('asks for a goal until the coach has one, then just talks', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Set a goal with your coach' }))
    expect(screen.getByTestId('where')).toHaveTextContent('question:Help me set a goal')
    addMemory('goal', 'Wants to reach 70 kg slowly')
    expect(await screen.findByRole('button', { name: 'Talk to your coach' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set a goal with your coach' })).not.toBeInTheDocument()
  })

  it('lets the person add, change and delete what the coach remembers, and switch it off', async () => {
    const user = mount()
    expect(screen.getByText(/Nothing yet. Tell your coach/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Something to remember'), 'Walks after dinner')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    const list = screen.getByRole('list', { name: 'What your coach remembers' })
    expect(within(list).getByText('Walks after dinner')).toBeInTheDocument()
    expect(coachMemory().map((m) => m.text)).toEqual(['Walks after dinner'])

    await user.click(screen.getByRole('button', { name: 'Change: Walks after dinner' }))
    const box = screen.getByDisplayValue('Walks after dinner')
    await user.clear(box)
    await user.type(box, 'Walks after lunch')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(coachMemory().map((m) => m.text)).toEqual(['Walks after lunch'])

    await user.click(screen.getByRole('button', { name: 'Delete: Walks after lunch' }))
    expect(coachMemory()).toHaveLength(0)

    await user.click(screen.getByRole('switch', { name: /Remember things about me/ }))
    expect(memoryOn()).toBe(false)
    expect(screen.queryByLabelText('Something to remember')).not.toBeInTheDocument()
    setMemoryOn(true)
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
