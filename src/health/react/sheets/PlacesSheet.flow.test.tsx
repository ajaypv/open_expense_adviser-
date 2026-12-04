// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import { app } from '../../core/store'
import * as Places from '../../data/places'
import PlacesSheet from './PlacesSheet'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ data: null, version: 0, days: app.days }) }))

const HOUR = 3_600_000
const toasts: string[] = []

function seed() {
  const at = Date.now()
  const office = { lat: 51.515, lon: -0.09 }
  const spot = { lat: 51.6, lon: -0.2 }
  Places.state.enabled = true
  Places.state.places = [{ id: 'o', name: 'Office', ...office }]
  Places.state.visits = [
    { start: at - 30 * HOUR, end: at - 26 * HOUR, ...office },
    { start: at - 25 * HOUR, end: at - 23 * HOUR, ...spot },
  ]
  Places.state.open = null
}

beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
  app.days = 7
  localStorage.clear()
})
afterEach(() => {
  Places.state.enabled = false
  Places.state.places = []
  Places.state.visits = []
  Places.state.open = null
  app.days = 1
  setNotifier(() => {})
})

const mount = () => render(<PlacesSheet onClose={() => {}} props={{}} />)

describe('Places', () => {
  it('says place tracking is not available in a browser, and offers no way to switch it on', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'Places' })).toBeInTheDocument()
    expect(screen.getByText('Home, work, gym…')).toBeInTheDocument()
    expect(screen.getByText(/Place tracking only works in the Android app/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn on place tracking' })).toBeDisabled()
  })

  it('adds up the time at each place, biggest first, with a bar and the minutes written beside it', () => {
    seed()
    mount()
    const list = screen.getByRole('list', { name: 'Places' })
    const rows = within(list).getAllByRole('button')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName('Office, 4h 0m. Rename this place')
    expect(rows[1]).toHaveAccessibleName('Unnamed spot 1, 2h 0m. Name this place')
    expect(within(list).getAllByRole('meter')).toHaveLength(2)
    expect(within(list).getAllByText(/^1 visit/)).toHaveLength(2)
    expect(screen.getByText('On the move')).toBeInTheDocument()
  })

  it('says where you are right now when a stay has begun', () => {
    seed()
    const at = Date.now()
    Places.state.open = { lat: 51.515, lon: -0.09, n: 20, start: at - 40 * 60_000, last: at, out: [] }
    mount()
    const card = screen.getByText('Right now').closest('div')!.parentElement!
    expect(within(card).getByText('Office')).toBeInTheDocument()
    expect(within(card).getByText(/since .* · 40m/)).toBeInTheDocument()
  })

  it('names a spot, then renames it', async () => {
    const user = userEvent.setup()
    seed()
    mount()
    await user.click(screen.getByRole('button', { name: /Unnamed spot 1/ }))
    expect(screen.getByRole('heading', { name: 'Name this place' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Gym' }))
    expect(screen.getByLabelText('Place name')).toHaveValue('Gym')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(Places.state.places.map((p) => p.name)).toEqual(['Office', 'Gym'])
    expect(screen.getByRole('button', { name: /^Gym, 2h 0m/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Gym, 2h 0m/ }))
    expect(screen.getByRole('heading', { name: 'Rename place' })).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Place name'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    // Clearing the name forgets it: the spot is unnamed again.
    expect(Places.state.places.map((p) => p.name)).toEqual(['Office'])
  })

  it('stops tracking, and deletes the history only after asking', async () => {
    const user = userEvent.setup()
    seed()
    mount()
    await user.click(screen.getByText('Place tracking settings'))
    await user.click(screen.getByRole('button', { name: 'Delete place history' }))
    expect(screen.getByText('Delete all saved places and visit history from this phone?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    expect(Places.state.visits).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Delete place history' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(Places.state.visits).toHaveLength(0)
    expect(Places.state.places).toHaveLength(0)
    expect(toasts).toContain('Place history deleted')

    fireEvent.click(screen.getByRole('button', { name: 'Stop tracking' }))
    await vi.waitFor(() => expect(Places.state.enabled).toBe(false))
  })
})
