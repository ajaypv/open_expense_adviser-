// @vitest-environment jsdom
import '../test/dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Category } from '../db/schema'
import type { CategoryChange, CategoryTotal } from '../insights/aggregates'
import { bandOf, CategoryHeatmap } from './CategoryHeatmap'

const category = (id: number, name: string): Category => ({ id, name, color: `var(--s${id})` })
const categoryById = new Map<number, Category>([
  [1, category(1, 'Food & Dining')],
  [2, category(2, 'Shopping')],
  [3, category(3, 'Travel')],
  [4, category(4, 'Health')],
  [5, category(5, 'Fuel')],
])
const totals: CategoryTotal[] = [
  { categoryId: 1, totalMinor: 40_000 },
  { categoryId: 2, totalMinor: 30_000 },
  { categoryId: 3, totalMinor: 15_000 },
  { categoryId: 4, totalMinor: 10_000 },
  { categoryId: 5, totalMinor: 5_000 },
]
// Food was ₹2,000 (so up 100%), Shopping ₹4,000 (down 25%), Travel ₹14,000 (up 7%), Health had nothing (new); Fuel is not in it (no change).
const changes: CategoryChange[] = [
  { categoryId: 1, currentMinor: 40_000, previousMinor: 20_000, deltaMinor: 20_000 },
  { categoryId: 2, currentMinor: 30_000, previousMinor: 40_000, deltaMinor: -10_000 },
  { categoryId: 3, currentMinor: 15_000, previousMinor: 14_000, deltaMinor: 1_000 },
  { categoryId: 4, currentMinor: 10_000, previousMinor: 0, deltaMinor: 10_000 },
]

const mount = (over: Record<string, unknown> = {}) =>
  render(<CategoryHeatmap totals={totals} categoryById={categoryById} currency="INR" changes={changes} hasPrevious previousLabel="October" partial={false} {...over} />)
const tile = (key: string) => document.querySelector(`[data-tile="${key}"]`) as HTMLElement

describe('bandOf', () => {
  it('names how far spending moved: under 10% is about the same, past 25% is a big move', () => {
    expect([-60, -25, -24, -10, -9, 0, 9, 10, 24, 25, 80].map(bandOf)).toEqual(['down2', 'down2', 'down1', 'down1', 'same', 'same', 'same', 'up1', 'up1', 'up2', 'up2'])
  })
})

describe('CategoryHeatmap: a tile for each category', () => {
  it('has a tile for every category, the biggest spend first', () => {
    mount()
    const keys = Array.from(document.querySelectorAll('[data-tile]')).map((el) => el.getAttribute('data-tile'))
    expect(keys).toEqual(['1', '2', '3', '4', '5'])
  })

  it('sizes each tile by what was spent: the area follows the share', () => {
    mount()
    const area = (key: string) => {
      const s = tile(key).style
      return (parseFloat(s.width) / 100) * (parseFloat(s.height) / 100)
    }
    expect(area('1') / area('2')).toBeCloseTo(40 / 30, 3)
    expect(area('2') / area('4')).toBeCloseTo(3, 3)
  })

  it('colours a tile by how it moved against the month before: red for up, green for down, plain for about the same', () => {
    mount()
    expect(tile('1')).toHaveAttribute('data-band', 'up2')
    expect(tile('2')).toHaveAttribute('data-band', 'down2')
    expect(tile('3')).toHaveAttribute('data-band', 'same')
    // A category not in the changes did not move at all.
    expect(tile('5')).toHaveAttribute('data-band', 'same')
    // New this month has nothing to be compared with, so it is plain.
    expect(tile('4')).toHaveAttribute('data-band', 'none')
  })

  it('says it in words as well as colour, so a tile never relies on colour alone', () => {
    mount({ onPick: () => {} })
    const food = tile('1')
    expect(food.textContent).toContain('100%')
    expect(food.textContent).toContain('₹400')
    expect(tile('2').textContent).toContain('25%')
    expect(tile('4').textContent).toContain('New')
    // The whole reading is there for a screen reader, even where a tile is too small to show it all.
    expect(food.querySelector('button')!.getAttribute('aria-label')).toMatch(/^Food & Dining, ₹400(\.00)?, 40\.0% of the spending, up 100% on October\. Show these expenses$/)
    expect(tile('4').querySelector('button')!.getAttribute('aria-label')).toMatch(/new since October/)
  })

  it('names the biggest rise under the map, and what the colours mean', () => {
    mount()
    expect(screen.getByText('Food & Dining is up 100% on October, the biggest rise.')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'What the colours mean' }).textContent).toContain('Up 25% or more')
    expect(screen.getByText('Bigger tile, more spent. Colour is the change against October.')).toBeInTheDocument()
  })

  it('names the biggest fall when nothing went up, and says so when nothing moved', () => {
    const { unmount } = mount({ changes: [changes[1]] })
    expect(screen.getByText('Shopping is down 25% on October, the biggest fall.')).toBeInTheDocument()
    unmount()
    mount({ changes: [] })
    expect(screen.getByText('Nothing moved much against October.')).toBeInTheDocument()
  })

  it('says it is over the same days while the month is not over', () => {
    mount({ partial: true })
    expect(screen.getByText('Food & Dining is up 100% on October, over the same days, the biggest rise.')).toBeInTheDocument()
  })

  it('leaves every tile plain, and says why, when there is no month before to compare with', () => {
    mount({ hasPrevious: false, changes: [] })
    for (const key of ['1', '2', '3', '4', '5']) expect(tile(key)).toHaveAttribute('data-band', 'none')
    expect(screen.getByText(/no spending in October to compare with yet/)).toBeInTheDocument()
  })

  it('does not compare a part of a category, such as the EMIs inside Bills, with anything', () => {
    mount({ totals: [{ categoryId: 1, totalMinor: 40_000, key: 'bill-emi', name: 'EMIs' }, ...totals.slice(1)] })
    expect(tile('bill-emi')).toHaveAttribute('data-band', 'none')
  })

  it('opens the category when a tile is tapped', async () => {
    const onPick = vi.fn()
    mount({ onPick })
    await userEvent.setup().click(tile('3').querySelector('button')!)
    expect(onPick).toHaveBeenCalledWith(3)
  })

  it('draws nothing when nothing was spent', () => {
    const { container } = mount({ totals: [{ categoryId: 1, totalMinor: 0 }] })
    expect(container).toBeEmptyDOMElement()
  })
})
