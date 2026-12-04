// @vitest-environment jsdom
import '../../../test/dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import { calorieGoal } from '../../data/goals'
import { stepGoal } from '../../data/walking'
import GoalsSheet from './GoalsSheet'

const toasts: string[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
  localStorage.clear()
})
afterEach(() => setNotifier(() => {}))

function mount(props: Record<string, unknown> = {}) {
  const onClose = vi.fn()
  render(<GoalsSheet onClose={onClose} props={props} />)
  return onClose
}

describe('Daily goals', () => {
  it('starts from the goals now in use, with the targets that follow from the calories and the water goal', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'Daily goals' })).toBeInTheDocument()
    expect(screen.getByLabelText('Steps a day')).toHaveValue(8000)
    expect(screen.getByLabelText('Calories a day')).toHaveValue(2000)
    expect(screen.getByText('Targets: protein 125 g, carbs 250 g, fat 56 g a day')).toBeInTheDocument()
    expect(screen.getByText(/Water: 2,000 ml a day/)).toBeInTheDocument()
  })

  it('saves both goals, shows the new targets as the calories change, and closes', async () => {
    const user = userEvent.setup()
    const onClose = mount()
    await user.clear(screen.getByLabelText('Steps a day'))
    await user.type(screen.getByLabelText('Steps a day'), '10000')
    await user.clear(screen.getByLabelText('Calories a day'))
    await user.type(screen.getByLabelText('Calories a day'), '2400')
    expect(screen.getByText('Targets: protein 150 g, carbs 300 g, fat 67 g a day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save goals' }))
    expect(stepGoal()).toBe(10_000)
    expect(calorieGoal()).toBe(2400)
    expect(onClose).toHaveBeenCalled()
  })

  it('does not save a goal that is out of range, and says what range is allowed', async () => {
    const user = userEvent.setup()
    const onClose = mount()
    await user.clear(screen.getByLabelText('Steps a day'))
    await user.type(screen.getByLabelText('Steps a day'), '500')
    await user.click(screen.getByRole('button', { name: 'Save goals' }))
    expect(toasts).toContain('Pick a goal between 1,000 and 50,000 steps.')
    expect(stepGoal()).toBe(8000)
    expect(onClose).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Steps a day'))
    await user.type(screen.getByLabelText('Steps a day'), '9000')
    await user.clear(screen.getByLabelText('Calories a day'))
    await user.type(screen.getByLabelText('Calories a day'), '100')
    await user.click(screen.getByRole('button', { name: 'Save goals' }))
    expect(toasts).toContain('Pick a goal between 800 and 6,000 calories.')
    expect(calorieGoal()).toBe(2000)
  })
})
