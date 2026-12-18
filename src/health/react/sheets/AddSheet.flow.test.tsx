// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../data/health'
import { Shell } from '../food/testing'

const data = { now: new Date(), days: 1, byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null } as unknown as AppData
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0, data, days: 1, setDays: () => {}, status: 'ready' }) }))

async function open() {
  const user = userEvent.setup()
  render(<Shell open="add" />)
  expect(await screen.findByRole('heading', { name: 'Add' })).toBeInTheDocument()
  return user
}

describe('Add or ask', () => {
  it('offers every way to add something, each with a line saying what it does', async () => {
    await open()
    for (const [title, sub] of [
      ['Photo of a meal', 'Take a picture, get calories'],
      ['Log food', 'Search the web or type it in'],
      ['Water', 'Add a glass'],
      ['Type or ask', 'Meals, medicines, injuries'],
      ['Prescription or report', 'Read a photo or PDF'],
      ['AI summary', 'How today is going'],
    ]) {
      expect(screen.getByRole('button', { name: new RegExp(`^${title}`) })).toHaveTextContent(sub)
    }
    expect(screen.getByText(/Photos are made small on your phone/)).toBeInTheDocument()
  })

  it.each([
    ['Photo of a meal', 'sheet:chat start:meal'],
    ['Type or ask', 'sheet:chat start:type'],
    ['Prescription or report', 'sheet:chat start:doc'],
    ['Water', 'sheet:water'],
    ['Log food', 'sheet:chat start:type'],
  ])('%s opens its sheet', async (title, where) => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }))
    expect(screen.getByTestId('where')).toHaveTextContent(where)
  })

  it('opens the day summary as a full page', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: /^AI summary/ }))
    expect(await screen.findByRole('heading', { name: 'Today’s summary' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Summarise my day' })).toBeInTheDocument()
  })
})
