// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import * as Food from '../../data/food'
import { Shell, clearFood } from '../food/testing'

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

describe('Food: adding through Coach', () => {
  it.each([undefined, 'photo', 'search', 'manual'])('opens Coach from Add without inline capture controls (mode %s)', async (mode) => {
    const user = userEvent.setup()
    render(<Shell open="food" props={{ mode }} />)
    await screen.findByRole('heading', { name: 'Food' })
    expect(screen.queryByRole('region', { name: 'Add a meal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Photo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Describe' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Type it in' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add meal', exact: true }))
    expect(await screen.findByRole('heading', { name: 'Coach' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('sheet:chat start:type')
    expect(Food.foodEntries()).toHaveLength(0)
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

  it('saves optional nutrition and leaves other meals unknown', async () => {
    meal('Dal', 0, 500)
    meal('Oats', 0, 300)
    const user = userEvent.setup()
    render(<Shell open="food" />)
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Edit Dal' }))
    await user.click(await screen.findByRole('button', { name: 'Fiber, added sugar & processing' }))
    await user.type(await screen.findByLabelText('Fiber g'), '7')
    await user.type(screen.getByLabelText('Added sugar g'), '0')
    await user.click(screen.getByRole('button', { name: 'No', exact: true }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(Food.foodEntries().find((entry) => entry.name === 'Dal')).toMatchObject({ fiber: 7, addedSugar: 0, ultraProcessed: false })
    expect(Food.foodEntries().find((entry) => entry.name === 'Oats')?.fiber).toBeUndefined()
    const summary = await screen.findByRole('region', { name: "Today's nutrition targets" })
    const fiber = within(summary).getByText('Fiber', { selector: 'dt' }).parentElement
    expect(fiber).toHaveTextContent('7 g')
    expect(fiber).toHaveTextContent('1 of 2 logged meals')
    expect(within(summary).getByText('Added sugar').parentElement).toHaveTextContent('0 g')
    expect(within(summary).queryByRole('button', { name: 'Raise Fiber goal' })).not.toBeInTheDocument()
    await user.click(within(summary).getByRole('button', { name: 'Edit nutrition goals' }))
    await user.click(within(summary).getByRole('button', { name: 'Raise Fiber goal' }))
    expect(fiber).toHaveTextContent('Goal 31 g')
    localStorage.removeItem('h2ai.nutrition.extra-goals.v1')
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
