// @vitest-environment jsdom
import '../../../test/dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fitnessEntries } from '../../data/fitnessTests'
import FitnessSheet from './FitnessSheet'

beforeEach(() => localStorage.removeItem('h2ai.fitness-tests.v1'))
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.removeItem('h2ai.fitness-tests.v1') })

it('requires confirmation before removing a saved result', () => {
  render(<FitnessSheet onClose={() => {}} props={{}} />)
  fireEvent.change(screen.getByLabelText('Result (repetitions)'), { target: { value: '12' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save result' }))
  fireEvent.click(screen.getByRole('button', { name: /^Delete Push-ups/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(fitnessEntries()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: /^Delete Push-ups/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
  expect(fitnessEntries()).toHaveLength(0)
})

it('logs a result and stops the balance timer without saving when backgrounded', () => {
  vi.useFakeTimers()
  render(<FitnessSheet onClose={() => {}} props={{}} />)
  fireEvent.change(screen.getByLabelText('Result (repetitions)'), { target: { value: '12' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save result' }))
  expect(fitnessEntries()).toMatchObject([{ kind: 'pushups', value: 12 }])
  fireEvent.click(screen.getByRole('button', { name: 'One-leg balance' }))
  fireEvent.click(screen.getByRole('button', { name: 'Start timer' }))
  act(() => vi.advanceTimersByTime(2000))
  expect(screen.getByRole('timer')).toHaveTextContent('2.0 s')
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  expect(screen.getByRole('alert')).toHaveTextContent('No result was saved')
  expect(fitnessEntries()).toHaveLength(1)
})
