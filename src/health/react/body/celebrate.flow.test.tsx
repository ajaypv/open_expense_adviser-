// @vitest-environment jsdom
import '../../../test/dom'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { nextMilestone } from '../../data/milestones'
import { celebrate } from './celebrate'

afterEach(() => {
  localStorage.clear()
})

describe('celebrate', () => {
  it('shows the milestone once, counts it as seen, and goes away on "Nice"', async () => {
    const user = userEvent.setup()
    const m = nextMilestone(7, null, 8000, '2026-12-04')!
    expect(m.title).toBe('7 days in a row')
    let shown = false
    act(() => {
      shown = celebrate(m)
    })
    expect(shown).toBe(true)
    expect(await screen.findByRole('dialog', { name: '7 days in a row' })).toBeInTheDocument()
    expect(screen.getByText(/You have logged your meals every day/)).toBeInTheDocument()
    // It was seen, so the same one is not offered again.
    expect(nextMilestone(7, null, 8000, '2026-12-04')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Nice' }))
    await act(async () => {})
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('waits when something else is open, and does not use up the milestone', () => {
    const other = document.createElement('dialog')
    other.setAttribute('open', '')
    document.body.append(other)
    const m = nextMilestone(0, 9000, 8000, '2026-12-04')!
    expect(m.title).toBe('Step goal reached')
    let shown = true
    act(() => {
      shown = celebrate(m)
    })
    expect(shown).toBe(false)
    expect(nextMilestone(0, 9000, 8000, '2026-12-04')).not.toBeNull()
    other.remove()
  })
})
