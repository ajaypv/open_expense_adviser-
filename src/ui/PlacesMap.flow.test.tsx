// @vitest-environment jsdom
import '../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Spot } from '../insights/places'

// The real map needs a browser's graphics; here it is a stand-in that shows which places it was given and which one is picked.
const lastProps: { picked: string | null; onPick: (k: string | null) => void } = { picked: null, onPick: () => {} }
vi.mock('./SpendMap', () => ({
  SpendMap: (p: { spots: Spot[]; picked: string | null; onPick: (k: string | null) => void }) => {
    lastProps.picked = p.picked
    lastProps.onPick = p.onPick
    return <div role="region" aria-label="Map of where you spent" data-spots={p.spots.map((s) => s.name).join(',')} data-picked={p.picked ?? ''} />
  },
}))

import { PlacesMap } from './PlacesMap'

const spot = (name: string, count: number, rupees: number, lat = 12.97): Spot => ({
  key: `${lat},77.59`, lat, lon: 77.59, count, totalMinor: rupees * 100, name, color: 'var(--s1)',
})
const spots = [spot('Cafe', 3, 1200), spot('Uber', 1, 230, 13.1)]
const mount = (list: Spot[] = spots) => render(<PlacesMap spots={list} currency="INR" monthName="October" />)

describe('PlacesMap', () => {
  it('opens the map by itself, with no button to ask for it', async () => {
    mount()
    expect(await screen.findByRole('region', { name: 'Map of where you spent' })).toHaveAttribute('data-spots', 'Cafe,Uber')
    expect(screen.queryByRole('button', { name: 'Show map' })).toBeNull()
  })

  it('lists the places with how many times and what each came to, so the information does not depend on the picture', () => {
    mount()
    const list = screen.getByRole('list', { name: 'Places in October' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(list).toHaveTextContent('Cafe')
    expect(list).toHaveTextContent('3 times')
    expect(list).toHaveTextContent('1 time')
  })

  it('shows only the five biggest places in the list', () => {
    mount(Array.from({ length: 8 }, (_, i) => spot(`Place ${i}`, 1, 100 - i, 12 + i)))
    expect(within(screen.getByRole('list', { name: 'Places in October' })).getAllByRole('listitem')).toHaveLength(5)
  })

  it('says what the map tells OpenFreeMap, and that no transactions are sent', () => {
    mount()
    expect(screen.getByText(/OpenFreeMap/)).toHaveTextContent(/Nothing from your transactions is sent/)
  })

  it('picks a place on the map when its row is pressed, and lets it go when pressed again', async () => {
    mount()
    const row = screen.getAllByRole('button', { pressed: false })[0]
    fireEvent.click(row)
    expect(await screen.findByRole('region', { name: 'Map of where you spent' })).toHaveAttribute('data-picked', spots[0].key)
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
    fireEvent.click(screen.getAllByRole('button', { pressed: true })[0])
    expect(screen.getByRole('region', { name: 'Map of where you spent' })).toHaveAttribute('data-picked', '')
  })

  it('follows a pick made on the map', async () => {
    mount()
    await screen.findByRole('region', { name: 'Map of where you spent' })
    lastProps.onPick(spots[1].key)
    expect(await screen.findByRole('button', { pressed: true })).toHaveTextContent('Uber')
  })
})
