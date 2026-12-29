// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addWater, waterOn } from '../../data/water'
import { Shell } from '../food/testing'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data: null, days: 1, setDays: () => {}, status: 'ready' }) }))

beforeEach(() => localStorage.clear())

describe('Water', () => {
  it('logs glasses for today and shows each of the last 7 days with its amount', async () => {
    addWater(new Date(Date.now() - 86_400_000), 1500)
    const user = userEvent.setup()
    render(<Shell open="water" />)
    expect(await screen.findByRole('heading', { name: 'Water' })).toBeInTheDocument()
    expect(screen.getByText('Water today')).toBeInTheDocument()
    expect(screen.getByText(/ml of 2,000/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove 250 ml of water' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Add 250 ml of water' }))
    await user.click(screen.getByRole('button', { name: 'Add 500 ml of water' }))
    expect(waterOn(new Date())).toBe(750)
    await user.click(screen.getByRole('button', { name: 'Expand to full screen' }))
    const week = screen.getByRole('region', { name: 'The last 7 days' })
    expect(within(week).getByText('750 ml')).toBeInTheDocument()
    expect(within(week).getByText('1,500 ml')).toBeInTheDocument()
    expect(within(week).getAllByRole('listitem')).toHaveLength(7)

    await user.click(screen.getByRole('button', { name: 'Remove 250 ml of water' }))
    expect(waterOn(new Date())).toBe(500)
    expect(within(week).getByText('500 ml')).toBeInTheDocument()
  })

  it('never goes below zero and can show another day', async () => {
    const day = new Date(2026, 0, 5).getTime()
    addWater(new Date(day), 250)
    const user = userEvent.setup()
    render(<Shell open="water" props={{ day }} />)
    expect(await screen.findByText(/Water on Mon, 5 Jan|Water on Mon 5 Jan|Water on .*5/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove 250 ml of water' }))
    expect(waterOn(new Date(day))).toBe(0)
    expect(screen.queryByRole('button', { name: 'Remove 250 ml of water' })).toBeNull()
  })
})
