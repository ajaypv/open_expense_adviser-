// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExercisePillars } from './ExercisePillars'

const queryWorkouts = vi.hoisted(() => vi.fn())
vi.mock('../../../data/health', () => ({ Health: { queryWorkouts } }))
vi.mock('../../../data/insights', () => ({ readWorkoutDetails: vi.fn().mockResolvedValue(new Map()) }))

afterEach(() => {
  localStorage.removeItem('h2ai.exercise.pillars.v1')
  localStorage.removeItem('h2ai.exercise.goals.v1')
  queryWorkouts.mockReset()
})

describe('weekly exercise pillars', () => {
  it('does not request workouts without permission and still allows movement check-ins', async () => {
    render(<ExercisePillars now={new Date('2026-07-14T12:00:00Z')} workoutsAllowed={false} heartAllowed={false} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Allow workout access')
    expect(queryWorkouts).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Mobility/ }))
    expect(screen.getByRole('button', { name: /Mobility/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows missing zones as unavailable instead of zero', async () => {
    queryWorkouts.mockResolvedValue({ workouts: [{ startDate: '2026-07-14T09:00:00Z', workoutType: 'strengthTraining' }] })
    render(<ExercisePillars now={new Date('2026-07-14T12:00:00Z')} workoutsAllowed heartAllowed={false} />)
    expect(await screen.findAllByText(/Unavailable · goal/)).toHaveLength(2)
    expect(screen.getByText('1 / 3 sessions')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Raise Strength sessions goal' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit weekly goals' }))
    fireEvent.click(screen.getByRole('button', { name: 'Raise Strength sessions goal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit weekly goals' }))
    expect(screen.getByText('1 / 4 sessions')).toBeInTheDocument()
  })
})
