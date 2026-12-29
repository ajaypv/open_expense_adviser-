// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dayKey } from '../../core/util'
import { addMemory, clearMemory, coachMemory, memoryOn, setMemoryOn } from '../../data/coachMemory'
import { logWeight, removeWeight, setWeightGoal, weightEntries } from '../../data/weight'
import { ctxHidden } from '../../data/aiContext'
import { addScan, resetScansForTest } from '../../data/bodyScan'
import { myAge, myHeight, setMyAge, setMyHeight } from '../../data/profile'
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
    resetScansForTest()
    setMyAge(null)
    setMyHeight(null)
    for (const e of [...weightEntries()]) removeWeight(e.day)
    setWeightGoal(null)
  })

  it('offers setup once and keeps readings available on demand without a key', async () => {
    const user = mount()
    expect(screen.getByLabelText('AI Gateway or Gemini API key')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Ask your coach' })).toBeNull()
    expect(screen.getByLabelText('Message')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Age: / })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Daily readings' }))
    expect(await screen.findByRole('button', { name: /^Steps so far: / })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to Coach' }))
    expect(await screen.findByRole('button', { name: 'Daily readings' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Body & profile' }))
    expect(await screen.findByRole('button', { name: /^Age: / })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Steps so far: / })).toBeNull()
  })

  it('keeps daily logging actions separate from questions and returns to setup without a key', async () => {
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Daily readings' }))
    await user.click(await screen.findByRole('button', { name: 'Start walk' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:walk')
    await user.click(screen.getByRole('button', { name: 'Log water' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:water')
    await user.click(screen.getByRole('button', { name: 'Log meal' }))
    expect(screen.getByLabelText('Message')).toHaveValue('I had ')
    await user.click(screen.getByRole('button', { name: 'Set up Coach' }))
    expect(await screen.findByLabelText('AI Gateway or Gemini API key')).toBeInTheDocument()
    expect(screen.queryByRole('log')).toBeNull()
  })

  it('reviews the day only after a tap and keeps a separate message draft', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    const gemini = fakeGemini([JSON.stringify({ reply: 'Here is your daily review.', actions: [] })])
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Daily readings' }))
    await user.type(screen.getByLabelText('Message'), 'A separate note')
    expect(gemini.sent).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Review my day' }))
    expect(await screen.findByText('Here is your daily review.')).toBeInTheDocument()
    expect(JSON.stringify(gemini.sent[0].body)).toContain('Review my day so far')
    expect(screen.getByLabelText('Message')).toHaveValue('A separate note')
  })

  it('edits profile details together and keeps both unchanged on invalid input', async () => {
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Body & profile' }))
    await user.click(await screen.findByRole('button', { name: 'Edit profile' }))
    await user.type(screen.getByLabelText('Age (years)'), '36')
    const height = screen.getByLabelText('Height (cm)')
    await user.type(height, '80')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('100 and 250 cm')
    expect(myAge()).toBeNull()
    expect(myHeight()).toBeNull()
    await user.clear(height)
    await user.type(height, '173.5')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('button', { name: /^Height: 173.5 cm/ })).toBeInTheDocument()
    expect(myAge()).toBe(36)
    expect(myHeight()).toBe(173.5)
    expect(screen.queryByRole('log')).toBeNull()
  })

  it('shows signed scale changes, distinguishes missing comparisons, and opens a trend without asking AI', async () => {
    addScan({ day: '2026-01-01', source: 'typed', values: { bodyFat: 24.5, muscleMass: 52 } })
    addScan({ day: '2026-01-08', source: 'typed', values: { bodyFat: 23, muscleMass: 52, bmi: 24 } })
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Body & profile' }))
    const fat = await screen.findByRole('button', { name: /^Body fat: .*Down 1.5 percentage points/ })
    expect(fat).toHaveTextContent('-1.5')
    expect(screen.getByRole('button', { name: /^BMI: .*No comparison/ })).toHaveTextContent('–')
    expect(screen.getByRole('button', { name: /^Muscle mass: .*No change/ })).toBeInTheDocument()
    await user.click(fat)
    const trend = await screen.findByRole('dialog', { name: 'Body fat' })
    expect(within(trend).getByRole('img', { name: /from 24.50 to 23.00/ })).toBeInTheDocument()
    await user.click(within(trend).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('log')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'All scans' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:scan')
  })

  it('offers manual entry without a scan or AI key', async () => {
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Body & profile' }))
    expect(await screen.findByText(/Add your first scale report/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Type it in' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:scan start:manual')
  })

  it('starts a meal draft without sending or overwriting existing text', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    const user = mount()
    const log = screen.getByRole('button', { name: 'Log meal' })
    await user.click(log)
    const box = screen.getByRole('textbox', { name: 'Message' })
    expect(box).toHaveFocus()
    expect(box).toHaveValue('I had ')
    await user.type(box, 'oats')
    await user.click(log)
    expect(box).toHaveValue('I had oats')
    expect(screen.queryByRole('log')).toBeNull()
  })

  it('opens the PDF chooser without sending and links directly to records', async () => {
    const user = mount()
    const choose = vi.spyOn(screen.getByLabelText('Choose a PDF', { selector: 'input' }), 'click')
    await user.click(screen.getByRole('button', { name: 'Add PDF' }))
    expect(choose).toHaveBeenCalledOnce()
    expect(screen.queryByRole('log')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Records' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:records')
  })

  it('previews a report from Records without sending it or clearing the draft', async () => {
    const user = userEvent.setup()
    render(<HealthUiProvider chatInCoachTab><AiScreen /><Probe open="chat" props={{ start: 'doc' }} /></HealthUiProvider>)
    const picker = screen.getByLabelText('Choose a report')
    const choose = vi.spyOn(picker, 'click')
    await waitFor(() => expect(choose).toHaveBeenCalledOnce())
    expect(picker).toHaveAttribute('accept', 'image/*,application/pdf')
    const box = screen.getByRole('textbox', { name: 'Message' })
    await user.type(box, 'My draft')
    await user.upload(picker, new File(['sample'], 'report.pdf', { type: 'application/pdf' }))
    expect(screen.getByRole('button', { name: 'Earlier chats' })).toBeDisabled()
    expect(screen.queryByRole('log')).toBeNull()
    expect(box).toHaveValue('My draft')
  })

  it('says a key is in use once one is saved', () => {
    localStorage.setItem('h2ai.gemini.key', 'k')
    mount()
    expect(screen.getByText('Gemini')).toBeInTheDocument()
    expect(screen.queryByLabelText('AI Gateway or Gemini API key')).toBeNull()
  })

  it('says an AI Gateway key is in use, and does not say the summary needs a Gemini key (it goes through the gateway too)', () => {
    localStorage.setItem('h2ai.gateway.key', 'vck_test')
    mount()
    expect(screen.getByText('AI Gateway')).toBeInTheDocument()
    expect(screen.queryByText(/this summary needs a Gemini key/)).not.toBeInTheDocument()
  })

  it('sends a suggested question on the page, where the tiles give way to the conversation, and routes secondary tools to Profile', async () => {
    localStorage.setItem('h2ai.gemini.key', 'k-123')
    fakeGemini([JSON.stringify({ reply: 'A plan for your day.', actions: [] })])
    const user = mount()
    await user.click(screen.getByRole('button', { name: 'Coach settings in Profile' }))
    expect(screen.getByTestId('where')).toHaveTextContent('tab:profile')
    const prompts = within(screen.getByRole('region', { name: 'Ask your coach' }))
    await user.click(prompts.getByRole('button', { name: /Plan my day|What should I do next today/ }))
    expect(await screen.findByText('A plan for your day.')).toBeInTheDocument()
    expect(screen.getByRole('log', { name: 'Conversation' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Age: / })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New chat' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New chat' }))
    expect(await screen.findByRole('region', { name: 'Ask your coach' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Body & profile' })).toBeInTheDocument()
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
    expect(screen.getByRole('switch', { name: /Journal activity totals/ })).not.toBeChecked()
    expect(screen.getByText('Hidden from the AI: journal activity totals.')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /Food and water/ }))
    await user.click(screen.getByRole('switch', { name: /Sleep/ }))
    expect(screen.getByText('Hidden from the AI: sleep, food and water, journal activity totals.')).toBeInTheDocument()
    expect(ctxHidden().map((c) => c.key).sort()).toEqual(['food', 'journal', 'sleep'])
    await user.click(screen.getByRole('switch', { name: /Sleep/ }))
    expect(screen.getByText('Hidden from the AI: food and water, journal activity totals.')).toBeInTheDocument()
  })
})
