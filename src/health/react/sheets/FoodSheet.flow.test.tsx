// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import * as Food from '../../data/food'
import { DOSA, Shell, clearFood, fakeGemini } from '../food/testing'
import { waterOn } from '../../data/water'
import { getPhoto } from '../../data/foodPhotos'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data: null, days: 1, setDays: () => {}, status: 'ready' }) }))
vi.mock('../../data/gemini', async (orig) => ({
  ...(await orig<typeof import('../../data/gemini')>()),
  photoToJpeg: vi.fn(async () => ({ base64: 'QUJD', dataUrl: 'data:image/jpeg;base64,QUJD', bytes: 3, originalBytes: 4_000_000, width: 768, height: 512, tokens: 258 })),
}))

const toasts: { message: string; run?: () => void }[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push({ message: o.message, run: o.onAction }))
  clearFood()
})
afterEach(() => {
  setNotifier(() => {})
  vi.unstubAllGlobals()
})

const key = () => localStorage.setItem('h2ai.gemini.key', 'k-123')

describe('Food: describing a meal to the Coach', () => {
  it('has a button that opens the chat to write what was eaten', async () => {
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: /Tell the Coach what you ate/ }))
    expect(await screen.findByRole('heading', { name: 'Coach' })).toBeInTheDocument()
  })
})

describe('Food: a meal from a web search', () => {
  it('estimates from the words, lets the numbers be changed, and adds the meal to today', async () => {
    key()
    const gemini = fakeGemini([DOSA])
    const user = userEvent.setup()
    render(<Shell open="food" />)
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument()
    expect(screen.getByText('Nothing logged yet today')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Describe' }))
    await user.click(screen.getByRole('button', { name: 'Estimate calories' }))
    expect(screen.getAllByText('Type what you ate first.').length).toBeGreaterThan(0)

    await user.type(screen.getByLabelText('Description'), '2 dosa with sambar')
    await user.click(screen.getByRole('button', { name: 'Estimate calories' }))

    expect(await screen.findByText(/Confidence: medium\. Portion guessed\./)).toBeInTheDocument()
    expect(gemini.sent.some((s) => JSON.stringify(s.body).includes('2 dosa with sambar'))).toBe(true)
    expect(screen.getByLabelText('Calories')).toHaveValue(410)
    expect(screen.getByLabelText('Protein g')).toHaveValue(10)
    expect(screen.getByText('Dosa')).toBeInTheDocument()
    expect(screen.getByText('2 pieces · P 6 · C 42 · F 5 g')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Calories'))
    await user.type(screen.getByLabelText('Calories'), '450')
    await user.click(screen.getByRole('button', { name: 'Add to my food log' }))

    const [meal] = Food.foodEntries()
    expect(meal).toMatchObject({ name: 'Two dosa with sambar', kcal: 450, protein: 10, carbs: 72, fat: 9, source: 'search', confidence: 'medium' })
    expect(toasts.map((t) => t.message)).toContain('Added to your food log')
    // today's card and the list below it show it
    expect(screen.getByText('kcal of 2,000')).toBeInTheDocument()
    expect(screen.getByText('10 g').previousElementSibling ?? screen.getByText('10 g')).toBeInTheDocument()
    expect(screen.getByText('Protein')).toBeInTheDocument()
    expect(screen.getByText('72 g')).toBeInTheDocument()
    expect(screen.getByText('9 g')).toBeInTheDocument()
    const today = screen.getByRole('region', { name: 'Today' })
    expect(within(today).getByText('Two dosa with sambar')).toBeInTheDocument()
    expect(within(today).getByText('450 kcal')).toBeInTheDocument()
    expect(within(today).getByText('450')).toBeInTheDocument()
  })

  it('says why when the free limit is reached, and when the phone is offline', async () => {
    key()
    fakeGemini([{ status: 429, message: 'quota' }, new TypeError('Failed to fetch')])
    const user = userEvent.setup()
    render(<Shell open="food" props={{ mode: 'search' }} />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.type(screen.getByLabelText('Description'), 'tea')
    await user.click(screen.getByRole('button', { name: 'Estimate calories' }))
    expect(await screen.findByText(/Free limit reached\. Wait a minute/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Estimate calories' }))
    expect(await screen.findByText('Could not reach Google. Check your connection and try again.')).toBeInTheDocument()
    expect(Food.foodEntries()).toHaveLength(0)
  })

  it('asks for the key again when Google refuses it', async () => {
    key()
    fakeGemini([{ status: 403, message: 'no' }])
    const user = userEvent.setup()
    render(<Shell open="food" props={{ mode: 'search' }} />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.type(screen.getByLabelText('Description'), 'tea')
    await user.click(screen.getByRole('button', { name: 'Estimate calories' }))
    expect(await screen.findByText(/This key is not allowed to use Gemini/)).toBeInTheDocument()
    expect(screen.getByLabelText('Gemini API key')).toBeInTheDocument()
  })
})

describe('Food: the Gemini key', () => {
  it('asks for a key when there is none, saves it, and links to More', async () => {
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    expect(screen.getByText(/Paste a free API key from aistudio\.google\.com\/apikey/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Estimate from photo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save key' }))
    expect(toasts.map((t) => t.message)).toContain('Paste your key first')

    await user.type(screen.getByLabelText('Gemini API key'), 'abc')
    await user.type(screen.getByLabelText('Gemini model'), 'gemini-x')
    await user.click(screen.getByRole('button', { name: 'Save key' }))
    expect(localStorage.getItem('h2ai.gemini.key')).toBe('abc')
    expect(localStorage.getItem('h2ai.gemini.model')).toBe('gemini-x')
    expect(await screen.findByText('Key saved. Now add a photo or description.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Estimate from photo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove key' })).toBeInTheDocument()
  })

  it('sends the person to More from the key box', async () => {
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    expect(screen.getByTestId('where')).toHaveTextContent('tab:today sheet:food')
    await user.click(screen.getByRole('button', { name: 'Open More' }))
    expect(screen.getByTestId('where')).toHaveTextContent('tab:more sheet:none')
  })

  it('removes the key from the phone', async () => {
    key()
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Remove key' }))
    expect(localStorage.getItem('h2ai.gemini.key')).toBeNull()
    expect(toasts.map((t) => t.message)).toContain('Key removed from this phone')
    expect(screen.getByRole('button', { name: 'Add Gemini key' })).toBeInTheDocument()
  })
})

describe('Food: a meal from a photo', () => {
  it('shows the photo, asks for a note, and estimates from it', async () => {
    key()
    const gemini = fakeGemini([DOSA])
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Estimate from photo' }))
    expect(screen.getByText('Take or choose a photo first.')).toBeInTheDocument()

    await user.upload(screen.getByLabelText('Choose photo'), new File(['x'], 'plate.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByAltText('Photo of your food')).toBeInTheDocument()
    expect(screen.getByText('Add a note if you like, then tap Estimate.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Description'), 'two dosa')
    await user.click(screen.getByRole('button', { name: 'Estimate from photo' }))
    expect(await screen.findByLabelText('Calories')).toHaveValue(410)
    const body = JSON.stringify(gemini.sent[0].body)
    expect(body).toContain('QUJD')
    expect(body).toContain('two dosa')
    await user.click(screen.getByRole('button', { name: 'Add to my food log' }))
    expect(Food.foodEntries()[0]).toMatchObject({ source: 'photo', kcal: 410 })
    // the picture is kept with the meal, and shows in the row of photos
    const pid = Food.foodEntries()[0].photo
    expect(pid).toBeTruthy()
    expect((await getPhoto(pid!))?.full).toBe('data:image/jpeg;base64,QUJD')
    expect(await screen.findByRole('button', { name: /Photo of Two dosa with sambar/ })).toBeInTheDocument()
  })

  it('takes the photo off before estimating', async () => {
    key()
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.upload(screen.getByLabelText('Choose photo'), new File(['x'], 'plate.jpg', { type: 'image/jpeg' }))
    await screen.findByAltText('Photo of your food')
    await user.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(screen.queryByAltText('Photo of your food')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Take photo')).toBeInTheDocument()
  })

  it('adds a photo to a meal that is already logged, from its edit page, and can take it off', async () => {
    Food.addFood({ at: Date.now(), name: 'Dal', kcal: 500, protein: 20, carbs: 70, fat: 10, source: 'manual' })
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Edit Dal' }))
    await screen.findByRole('heading', { name: 'Edit meal' })
    await user.upload(screen.getByLabelText('Choose photo'), new File(['x'], 'dal.jpg', { type: 'image/jpeg' }))
    await waitFor(() => expect(Food.foodEntries()[0].photo).toBeTruthy())
    expect(await screen.findByAltText('Photo of this meal')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(Food.foodEntries()[0].photo).toBeUndefined()
    expect(screen.queryByAltText('Photo of this meal')).not.toBeInTheDocument()
  })
})

describe('Food: typing a meal in', () => {
  it('needs calories, then adds the meal without Gemini', async () => {
    const user = userEvent.setup()
    render(<Shell open="food" props={{ mode: 'manual' }} />)
    await screen.findByRole('heading', { name: 'Food' })
    expect(screen.queryByLabelText('Gemini API key')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Meal name'), 'Banana')
    await user.click(screen.getByRole('button', { name: 'Add to my food log' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the calories first.')
    await user.type(screen.getByLabelText('Calories'), '105')
    await user.type(screen.getByLabelText('Carbs g'), '27')
    await user.click(screen.getByRole('button', { name: 'Add to my food log' }))
    expect(Food.foodEntries()[0]).toMatchObject({ name: 'Banana', kcal: 105, carbs: 27, protein: 0, source: 'manual' })
    expect(screen.getByLabelText('Meal name')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Edit Banana' })).toBeInTheDocument()
  })
})

describe('Food: the log', () => {
  const meal = (name: string, daysAgo: number, kcal: number) => Food.addFood({ at: Date.now() - daysAgo * 86_400_000, name, kcal, protein: 10, carbs: 20, fat: 5, source: 'photo' })

  it('groups meals by day with a total for each, and shows earlier days on request', async () => {
    meal('Oats', 0, 300)
    meal('Soup', 0, 150)
    meal('Dal', 1, 500)
    for (let i = 2; i < 10; i++) meal(`Old meal ${i}`, i, 100)
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    const today = screen.getByRole('region', { name: 'Today' })
    expect(within(today).getByText('450 kcal')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Yesterday' })).getByText('Dal')).toBeInTheDocument()
    expect(screen.queryByText('Old meal 9')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show earlier days' }))
    expect(screen.getByText('Old meal 9')).toBeInTheDocument()
  })

  it('deletes a meal and brings it back with Undo', async () => {
    meal('Dal', 0, 500)
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Edit Dal' }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await screen.findByRole('heading', { name: 'Food' })
    expect(Food.foodEntries()).toHaveLength(0)
    expect(screen.getByText(/No meals logged yet/)).toBeInTheDocument()
    const undo = toasts.find((t) => t.message === 'Deleted Dal')
    expect(undo?.run).toBeTypeOf('function')
    undo!.run!()
    expect(Food.foodEntries().map((e) => e.name)).toEqual(['Dal'])
  })

  it('opens a meal to change it, and comes back to the food page', async () => {
    meal('Dal', 0, 500)
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Edit Dal' }))
    expect(await screen.findByRole('heading', { name: 'Edit meal' })).toBeInTheDocument()
    expect(screen.getByLabelText('Calories')).toHaveValue(500)
    await user.clear(screen.getByLabelText('Meal name'))
    await user.type(screen.getByLabelText('Meal name'), 'Dal and rice')
    await user.clear(screen.getByLabelText('Calories'))
    await user.type(screen.getByLabelText('Calories'), '620')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(Food.foodEntries()).toHaveLength(1)
    expect(Food.foodEntries()[0]).toMatchObject({ name: 'Dal and rice', kcal: 620 })
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Dal and rice' })).toBeInTheDocument()
  })

  it('adjusts the ingredients of an estimate in the meal sheet before saving', async () => {
    key()
    fakeGemini([DOSA])
    const user = userEvent.setup()
    render(<Shell open="food" props={{ mode: 'search' }} />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.type(screen.getByLabelText('Description'), '2 dosa with sambar')
    await user.click(screen.getByRole('button', { name: 'Estimate calories' }))
    await user.click(await screen.findByRole('button', { name: 'Adjust ingredients' }))
    expect(await screen.findByRole('heading', { name: 'Check the meal' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Less Sambar' }))
    await user.click(screen.getByRole('button', { name: 'Less Sambar' }))
    expect(screen.getByText('½')).toBeInTheDocument()
    expect(screen.getByLabelText('Total 325 kilocalories')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(Food.foodEntries()[0]).toMatchObject({ name: 'Two dosa with sambar', kcal: 325, protein: 8, carbs: 57, fat: 7 })
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument()
  })
})

describe('Food: water', () => {
  it('adds and takes away a glass of water for today', async () => {
    const user = userEvent.setup()
    render(<Shell open="food" props={{ mode: 'manual' }} />)
    await screen.findByRole('heading', { name: 'Food' })
    const before = waterOn(new Date())
    expect(screen.queryByRole('button', { name: 'Remove 250 ml of water' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Add 250 ml of water' }))
    await user.click(screen.getByRole('button', { name: 'Add 250 ml of water' }))
    expect(waterOn(new Date())).toBe(before + 500)
    expect(screen.getByText('500')).toBeInTheDocument()
    expect(screen.getByText(/ml of 2,000/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove 250 ml of water' }))
    expect(screen.getByText('250')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'See the last 7 days' }))
    expect(await screen.findByRole('heading', { name: 'Water' })).toBeInTheDocument()
  })
})
