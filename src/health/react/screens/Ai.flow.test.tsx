// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dayKey } from '../../core/util'
import { addMemory, clearMemory, coachMemory, memoryOn, setMemoryOn } from '../../data/coachMemory'
import { logWeight, removeWeight, setWeightGoal, weightEntries } from '../../data/weight'
import { ctxHidden } from '../../data/aiContext'
import type { AppData } from '../../data/health'
import { Probe, fakeGemini } from '../food/testing'
import { HealthUiProvider, useHealthUi } from '../HealthUi'
import AiScreen from './Ai'
import MoreScreen from './More'

const data = { now: new Date(), days: 1, byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null } as unknown as AppData
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data, days: 1, setDays: () => {}, status: 'ready' }) }))

function mount(settings = false) {
  render(
    <HealthUiProvider>
      {settings ? <MoreScreen /> : <AiScreen />}
      <Probe />
    </HealthUiProvider>,
  )
  return userEvent.setup()
}

describe('The Coach page', () => {
  beforeEach(() => {
    localStorage.clear()
    clearMemory()
    for (const e of [...weightEntries()]) removeWeight(e.day)
    setWeightGoal(null)
  })

  it('says what the assistant does and whether a key is saved', () => {
    mount()
    expect(screen.queryByRole('heading', { name: 'A coach that knows your day.' })).not.toBeInTheDocument()
    expect(screen.getByText(/Add your AI key in Profile/)).toBeInTheDocument()
    // The page is the conversation: no button to "talk to the coach", the box is there, with the person's details above it.
    expect(screen.queryByRole('button', { name: 'Talk to your coach' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Message')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Age: / })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Steps so far: / })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Photo of a meal/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /Remember things about me/ })).not.toBeInTheDocument()
  })

  it('says a key is in use once one is saved', () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    mount()
    expect(screen.getByText(/Using your Gemini key for chat and meal photos/)).toBeInTheDocument()
  })

  it('says an AI Gateway key is in use, and does not say the summary needs a Gemini key (it goes through the gateway too)', () => {
    localStorage.setItem('h2ai.gateway.key', 'vck_test')
    mount()
    expect(screen.getByText(/Chat and meal photos use your Vercel AI Gateway key/)).toBeInTheDocument()
    expect(screen.queryByText(/this summary needs a Gemini key/)).not.toBeInTheDocument()
  })

  it('sends a suggested question on the page, where the tiles give way to the conversation, and routes secondary tools to Profile', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k-123')
    fakeGemini([JSON.stringify({ reply: 'A plan for your day.', actions: [] })])
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Coach settings in Profile' }))
    expect(screen.getByTestId('where')).toHaveTextContent('tab:profile')
    await user.click(screen.getByRole('button', { name: 'Plan my day' }))
    expect(await screen.findByText('A plan for your day.')).toBeInTheDocument()
    expect(screen.getByRole('log', { name: 'Conversation' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Age: / })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New chat' })).toBeInTheDocument()
    // A new chat brings the tiles back.
    await user.click(screen.getByRole('button', { name: 'New chat' }))
    expect(await screen.findByRole('button', { name: /^Age: / })).toBeInTheDocument()
  })

  it('takes what another screen asks of the coach: a question from Food or Home is answered here', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k-123')
    fakeGemini([JSON.stringify({ reply: 'Here is how your week looked.', actions: [] })])
    function AskFromElsewhere() {
      const { openSheet } = useHealthUi()
      return <button onClick={() => openSheet('chat', { start: 'type', question: 'Review my week' })}>ask from elsewhere</button>
    }
    render(
      <HealthUiProvider chatInCoachTab>
        <AiScreen />
        <AskFromElsewhere />
        <Probe />
      </HealthUiProvider>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'ask from elsewhere' }))
    expect(await screen.findByText('Here is how your week looked.')).toBeInTheDocument()
    // It is the page that answers: no sheet is opened for the chat.
    expect(screen.getByTestId('where')).toHaveTextContent('tab:ai sheet:none')
  })

  it('keeps photo and report entry points in Health settings', async () => {
    const user = mount(true)
    await user.click(screen.getByRole('button', { name: 'Photos and reports' }))
    await user.click(screen.getByRole('button', { name: /^Photo of a meal/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('start:meal')
    await user.click(screen.getByRole('button', { name: /^Prescription or report/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('start:doc')
  })

  it('shows the plan to goal from the latest weight and the goal, and asks the coach about it', async () => {
    expect(screen.queryByText('Your plan to goal')).not.toBeInTheDocument()
    logWeight(dayKey(new Date()), 90)
    setWeightGoal(80)
    const user = mount(true)
    await user.click(screen.getByRole('button', { name: 'Weight goal plan' }))
    expect(screen.getByText('90 kg to 80 kg: 10 kg to go, about 77,000 kcal')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Ways to reach your goal' })
    expect(within(list).getByText('Eat about 2,200 kcal a day and walk about 10,000 steps a day')).toBeInTheDocument()
    expect(within(list).getByText('2.5 months')).toBeInTheDocument()
    expect(within(list).getAllByText('5 months')).toHaveLength(2)
    expect(screen.getByText(/A rule of thumb, not a promise/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ask your coach about this plan' }))
    expect(screen.getByTestId('where')).toHaveTextContent('question:Walk me through my plan to reach my goal')
  })

  it('has no plan card without a weight above the goal', () => {
    logWeight(dayKey(new Date()), 70)
    setWeightGoal(75)
    mount(true)
    expect(screen.queryByText('Your plan to goal')).not.toBeInTheDocument()
  })

  it('offers to set a goal until the coach has one', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    mount()
    expect(screen.getByRole('button', { name: 'Help me set a goal' })).toBeInTheDocument()
    addMemory('goal', 'Wants to reach 70 kg slowly')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Help me set a goal' })).not.toBeInTheDocument())
  })

  it('lets the person add, change and delete what the coach remembers, and switch it off', async () => {
    const user = mount(true)
    await user.click(screen.getByRole('button', { name: 'What your coach remembers' }))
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
    const user = mount(true)
    await user.click(screen.getByRole('button', { name: 'Day review and plans' }))
    expect(screen.getByRole('button', { name: 'Summarise my day' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Your data controls' }))
    expect(screen.getByText('The AI can see all of these when you ask it to summarise or chat.')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /Food and water/ }))
    await user.click(screen.getByRole('switch', { name: /Sleep/ }))
    expect(screen.getByText('Hidden from the AI: sleep, food and water.')).toBeInTheDocument()
    expect(ctxHidden().map((c) => c.key).sort()).toEqual(['food', 'sleep'])
    await user.click(screen.getByRole('switch', { name: /Sleep/ }))
    expect(screen.getByText('Hidden from the AI: food and water.')).toBeInTheDocument()
  })
})
