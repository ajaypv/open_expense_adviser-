// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen, within, configure, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The chat sheet loads the shadcn parts the first time it opens, which is slow when the whole suite runs at once.
vi.setConfig({ testTimeout: 40_000 })
configure({ asyncUtilTimeout: 10_000 })
import { setNotifier } from '../../core/notify'
import * as Food from '../../data/food'
import * as R from '../../data/records'
import { DOSA, Shell, clearFood, fakeGemini } from '../food/testing'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data: null, days: 1, setDays: () => {}, status: 'ready' }) }))
vi.mock('../../data/gemini', async (orig) => ({
  ...(await orig<typeof import('../../data/gemini')>()),
  photoToJpeg: vi.fn(async () => ({ base64: 'QUJD', dataUrl: 'data:image/jpeg;base64,QUJD', bytes: 3000, originalBytes: 4_000_000, width: 768, height: 512, tokens: 258 })),
}))

const toasts: string[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
  clearFood()
  for (const m of [...R.medications()]) R.removeMedication(m.id)
  for (const n of [...R.healthNotes()]) R.removeNote(n.id)
})
afterEach(() => {
  setNotifier(() => {})
  vi.unstubAllGlobals()
})

const key = () => localStorage.setItem('h2ai.gemini.key', 'k-123')
const reply = (text: string, actions: unknown[] = []) => JSON.stringify({ reply: text, actions })
const EGGS = { type: 'log_meal', name: 'Two eggs and toast', calories: 320, protein_g: 18, carbs_g: 24, fat_g: 16, when: '' }

async function open(props: Record<string, unknown> = {}) {
  const user = userEvent.setup()
  render(<Shell open="chat" props={props} />)
  await screen.findByRole('heading', { name: 'Coach' }, { timeout: 30_000 })
  return user
}

describe('Coach: earlier chats', () => {
  it('keeps a conversation, lists it, opens it again and can delete it', async () => {
    key()
    fakeGemini([reply('A rough estimate for that meal.', [EGGS])])
    const user = await open()
    await user.type(screen.getByLabelText('Message'), 'I had two eggs and toast')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('A rough estimate for that meal.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'New chat' }))
    expect(screen.queryByText('A rough estimate for that meal.')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Earlier chats' }))
    await user.click(await screen.findByText('I had two eggs and toast'))
    expect(await screen.findByText('A rough estimate for that meal.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Earlier chats' }))
    await user.click(await screen.findByRole('button', { name: 'Delete the chat I had two eggs and toast' }))
    expect(await screen.findByText(/No earlier chats yet/)).toBeInTheDocument()
  })
})

describe('Coach: the note about where messages go and the photo menu', () => {
  const NOTE = /is sent to Google Gemini/

  it('says where messages go only when asked: nothing under the box until the info button is pressed', async () => {
    key()
    const user = await open()
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'What is sent, and where' }))
    expect(await screen.findByText(NOTE)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'What is sent, and where' }))
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
  })

  it('has Earlier chats in the header, New chat once there is a conversation, and no download button', async () => {
    key()
    fakeGemini([reply('A rough estimate for that meal.', [EGGS])])
    const user = await open()
    expect(screen.getByRole('button', { name: 'Earlier chats' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New chat' })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Message'), 'I had two eggs and toast')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('button', { name: 'New chat' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save this chat' })).not.toBeInTheDocument()
  })

  it('offers the camera, gallery and PDF picker from one button', async () => {
    key()
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Add a photo' }))
    expect(await screen.findByRole('menuitem', { name: 'Take a photo' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Choose a photo' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Choose a PDF' })).toBeInTheDocument()
    expect(screen.getByLabelText('Choose a photo', { selector: 'input' })).toHaveAttribute('accept', 'image/*')
  })
})

describe('Coach', () => {
  it('turns what is typed into a card that can be changed, and saves the meal only on Save', async () => {
    key()
    const gemini = fakeGemini([reply('A rough estimate for that meal.', [EGGS])])
    const user = await open()
    expect(screen.getByText('How can I help today?')).toBeInTheDocument()
    expect(screen.queryByText(/Tap the camera/)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Message'), 'I had two eggs and toast')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    const log = screen.getByRole('log', { name: 'Conversation' })
    expect(await within(log).findByText('A rough estimate for that meal.')).toBeInTheDocument()
    expect(within(log).getByText('I had two eggs and toast')).toBeInTheDocument()
    expect(JSON.stringify(gemini.sent[0].body)).toContain('I had two eggs and toast')
    expect(Food.foodEntries()).toHaveLength(0)

    const card = screen.getByRole('form', { name: 'Log a meal' })
    expect(within(card).getByLabelText('Meal')).toHaveValue('Two eggs and toast')
    expect(within(card).getByLabelText('Calories')).toHaveValue(320)
    await user.clear(within(card).getByLabelText('Calories'))
    await user.type(within(card).getByLabelText('Calories'), '350')
    await user.click(within(card).getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(Food.foodEntries()[0]).toMatchObject({ name: 'Two eggs and toast', kcal: 350, protein: 18, source: 'chat' })

    // Once the meal is kept, the food log is one tap away.
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:chat')
    await user.click(screen.getByRole('button', { name: 'View food log' }))
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:food')
  })

  it('saves a meal at the time it was eaten, and needs calories (offering to work them out from the macros)', async () => {
    key()
    fakeGemini([reply('Here you go.', [{ type: 'log_meal', name: 'Chicken biryani', calories: 0, protein_g: 30, carbs_g: 70, fat_g: 40, when: '00:01' }])])
    const user = await open()
    await user.type(screen.getByLabelText('Message'), 'biryani{Enter}')
    const card = await screen.findByRole('form', { name: 'Log a meal' })
    expect(within(card).getByLabelText('Time eaten')).toHaveValue('00:01')
    // the app already worked 760 out from the macros; clearing it shows the guard
    expect(within(card).getByLabelText('Calories')).toHaveValue(760)
    await user.clear(within(card).getByLabelText('Calories'))
    expect(within(card).getByRole('button', { name: 'Save meal' })).toBeDisabled()
    await user.click(within(card).getByRole('button', { name: 'Use 760 from the macros' }))
    expect(within(card).getByLabelText('Calories')).toHaveValue(760)
    await user.click(within(card).getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    const at = new Date(Food.foodEntries()[0].at)
    expect([at.getHours(), at.getMinutes()]).toEqual([0, 1])
  })

  it('offers no food log button for a medicine that was saved', async () => {
    key()
    fakeGemini([reply('Added.', [{ type: 'add_medication', name: 'Vitamin D', kind: 'supplement', dose: '1000 IU', times: ['09:00'], notes: '' }])])
    const user = await open()
    await user.type(screen.getByLabelText('Message'), 'add vitamin d')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    const card = await screen.findByRole('form', { name: 'Add to medicines' })
    await user.click(within(card).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View food log' })).not.toBeInTheDocument()
  })

  it('drops a card with "Not this" and saves nothing', async () => {
    key()
    fakeGemini([reply('Here you go.', [EGGS])])
    const user = await open()
    await user.type(screen.getByLabelText('Message'), 'eggs{Enter}')
    const card = await screen.findByRole('form', { name: 'Log a meal' })
    await user.click(within(card).getByRole('button', { name: 'Not this' }))
    expect(screen.queryByRole('form', { name: 'Log a meal' })).not.toBeInTheDocument()
    expect(Food.foodEntries()).toHaveLength(0)
  })

  it('adds a medicine with its times, and says what is missing', async () => {
    key()
    fakeGemini([reply('I can add that to your medicines.', [{ type: 'add_medication', name: 'Vitamin D', kind: 'supplement', dose: '1000 IU', times: ['08:00'], notes: '' }])])
    const user = await open()
    await user.type(screen.getByLabelText('Message'), 'I take vitamin D 1000 IU at 8{Enter}')
    const card = await screen.findByRole('form', { name: 'Add to medicines' })
    expect(within(card).getByLabelText('Times (24 h, comma separated)')).toHaveValue('08:00')
    expect(within(card).getByLabelText('Type')).toHaveValue('supplement')
    await user.clear(within(card).getByLabelText('Name'))
    await user.click(within(card).getByRole('button', { name: 'Save' }))
    expect(toasts).toContain('Add a name first.')
    expect(R.activeMedications()).toHaveLength(0)
    await user.type(within(card).getByLabelText('Name'), 'Vitamin D3')
    await user.type(within(card).getByLabelText('Times (24 h, comma separated)'), ', 20:30')
    await user.click(within(card).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(R.activeMedications()[0]).toMatchObject({ name: 'Vitamin D3', kind: 'supplement', dose: '1000 IU', times: ['08:00', '20:30'], source: 'chat' })
  })

  it('shows what went wrong when Gemini answers with an error', async () => {
    key()
    fakeGemini([{ status: 429, message: 'quota' }])
    const user = await open()
    await user.type(screen.getByLabelText('Message'), 'hello{Enter}')
    expect(await screen.findByText(/Free limit reached\. Wait a minute/)).toBeInTheDocument()
    // and the person can ask again: Send is off while the box is empty, and on once there is something to send
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    await user.type(screen.getByLabelText('Message'), 'again')
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
  })

  it('sends a question it was opened with at once', async () => {
    key()
    const gemini = fakeGemini([reply('Try dal and a salad.')])
    render(<Shell open="chat" props={{ start: 'type', question: 'What should I eat for dinner tonight?' }} />)
    expect(await screen.findByText('Try dal and a salad.')).toBeInTheDocument()
    expect(JSON.stringify(gemini.sent[0].body)).toContain('What should I eat for dinner tonight?')
    expect(screen.getAllByText('What should I eat for dinner tonight?').length).toBeGreaterThan(0)
  })

  it('fills the box from a suggestion', async () => {
    key()
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Note an injury' }))
    expect(screen.getByLabelText('Message')).toHaveValue('I hurt my ')
    expect(screen.queryByRole('button', { name: 'Note an injury' })).not.toBeInTheDocument()
  })

  it('asks for the key when there is none, and will not send without it', async () => {
    const user = await open()
    expect(screen.getByText('Add your Vercel AI Gateway key (or a Gemini key) to use the chat. It is saved only on this phone.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Message'), 'hello')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(toasts).toContain('Add your AI Gateway or Gemini key first.')
    // set in one go: typing it letter by letter lost a letter now and then while the page was still loading under a busy test run
    fireEvent.change(screen.getByLabelText('AI Gateway or Gemini API key'), { target: { value: 'abc' } })
    await user.click(screen.getByRole('button', { name: 'Save key' }))
    expect(localStorage.getItem('h2ai.gemini.key')).toBe('abc')
    expect(screen.queryByLabelText('AI Gateway or Gemini API key')).not.toBeInTheDocument()
  })

  it('keeps a vck_ key as the AI Gateway key and sends the chat through the gateway', async () => {
    const sent: { url: string; auth: string | null; body: { model: string; messages: { content: unknown }[] } }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        sent.push({ url: String(url), auth: new Headers(init?.headers).get('authorization'), body: JSON.parse(String(init?.body)) })
        return new Response(JSON.stringify({ choices: [{ message: { content: reply('Via the gateway.') } }] }), { status: 200 })
      }),
    )
    const user = await open()
    fireEvent.change(screen.getByLabelText('AI Gateway or Gemini API key'), { target: { value: 'vck_test123' } })
    await user.click(screen.getByRole('button', { name: 'Save key' }))
    expect(localStorage.getItem('h2ai.gateway.key')).toBe('vck_test123')
    expect(localStorage.getItem('h2ai.gemini.key')).toBeNull()

    await user.type(screen.getByLabelText('Message'), 'hello{Enter}')
    expect(await screen.findByText('Via the gateway.')).toBeInTheDocument()
    expect(sent[0].url).toBe('https://ai-gateway.vercel.sh/v1/chat/completions')
    expect(sent[0].auth).toBe('Bearer vck_test123')
    expect(sent[0].body.model).toBe('google/gemini-2.5-flash')
    expect(JSON.stringify(sent[0].body.messages)).toContain('hello')
  })
})

describe('Coach: photos and files', () => {
  it('shrinks a meal photo, asks before sending it, then lets the ingredients be changed', async () => {
    key()
    const gemini = fakeGemini([DOSA])
    const user = await open()
    await user.upload(screen.getByLabelText('Take a photo of a meal'), new File(['x'], 'plate.jpg', { type: 'image/jpeg' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('button', { name: 'A meal' })).toBeInTheDocument()
    expect(screen.getByAltText('The photo you chose')).toBeInTheDocument()
    expect(gemini.sent).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'A meal' }))
    expect(await screen.findByText('Two dosa with sambar: about 410 kcal (medium confidence). Change an amount if it is off, then save.')).toBeInTheDocument()
    expect(JSON.stringify(gemini.sent[0].body)).toContain('QUJD')
    await user.click(screen.getByRole('button', { name: 'More Dosa' }))
    expect(screen.getByLabelText('Total 470 kilocalories')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View food log' })).toBeInTheDocument()
    expect(Food.foodEntries()[0]).toMatchObject({ name: 'Two dosa with sambar', kcal: 470, source: 'photo' })
  })

  it('goes straight to reading the meal, with the words as a note, when it was opened for a meal photo', async () => {
    key()
    const gemini = fakeGemini([DOSA])
    const user = await open({ start: 'meal' })
    await user.type(screen.getByLabelText('Message'), 'this was lunch')
    await user.upload(screen.getByLabelText('Take a photo of a meal'), new File(['x'], 'plate.jpg', { type: 'image/jpeg' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText(/Two dosa with sambar: about 410 kcal/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'A meal' })).not.toBeInTheDocument()
    expect(screen.getByText('Photo of a meal: this was lunch')).toBeInTheDocument()
    expect(JSON.stringify(gemini.sent[0].body)).toContain('this was lunch')
  })

  it('does not send a photo that was cancelled', async () => {
    key()
    const gemini = fakeGemini([])
    const user = await open()
    await user.upload(screen.getByLabelText('Choose a photo'), new File(['x'], 'p.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('button', { name: 'A report' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'A meal' })).not.toBeInTheDocument()
    expect(gemini.sent).toHaveLength(0)
  })

  it('refuses a file over 10 MB', async () => {
    key()
    const user = await open()
    const big = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 })
    await user.upload(screen.getByLabelText('Choose a photo'), big)
    expect(toasts).toContain('That file is over 10 MB. Try a smaller one or a photo of the page.')
    expect(screen.queryByRole('button', { name: 'A meal' })).not.toBeInTheDocument()
  })

  it('reads a document, keeps one copy of it, and saves the note it found', async () => {
    key()
    fakeGemini([reply('A doctor’s note.', [{ type: 'add_note', kind: 'condition', title: 'Asthma', region: 'lungs', since: '2020-03-01', notes: '' }])])
    const user = await open()
    await user.upload(screen.getByLabelText('Choose a photo'), new File(['x'], 'note.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await user.click(await screen.findByRole('button', { name: 'A report' }))
    const card = await screen.findByRole('form', { name: 'Add a health note' })
    expect(within(card).getByLabelText('Title')).toHaveValue('Asthma')
    expect(within(card).getByLabelText('Since')).toHaveValue('2020-03-01')
    await user.click(within(card).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    const [note] = R.healthNotes()
    expect(note).toMatchObject({ title: 'Asthma', kind: 'condition', source: 'document' })
    expect(R.documents().map((d) => d.name)).toEqual(['note.png'])
    expect(note.docId).toBe(R.documents()[0].id)
  })

  it('says when a document has nothing to record', async () => {
    key()
    fakeGemini([reply('A shopping list.')])
    const user = await open()
    await user.upload(screen.getByLabelText('Choose a photo'), new File(['x'], 'list.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await user.click(await screen.findByRole('button', { name: 'A report' }))
    expect(await screen.findByText('Nothing to record from this file.')).toBeInTheDocument()
  })
})
