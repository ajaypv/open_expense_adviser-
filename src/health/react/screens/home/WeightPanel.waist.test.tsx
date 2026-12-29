// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setMyHeight, setMyWaist } from '../../../data/profile'
import { WeightPanel } from './WeightPanel'

vi.mock('../../HealthProvider', () => ({ useHealth: () => ({ version: 0 }) }))

afterEach(() => {
  setMyWaist(null)
  setMyHeight(null)
})

describe('waist measurement in Weight', () => {
  it('saves a measurement, shows its ratio, and allows it to be removed', () => {
    setMyHeight(160)
    render(<WeightPanel data={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add waist' }))
    fireEvent.change(screen.getByLabelText('Waist, cm'), { target: { value: '80' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save waist' }))
    expect(screen.getByText(/Waist-to-height ratio: 0.50/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change waist' }))
    fireEvent.change(screen.getByLabelText('Waist, cm'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save waist' }))
    expect(screen.queryByText(/Waist-to-height ratio:/)).not.toBeInTheDocument()
  })

  it('does not save an invalid measurement', () => {
    render(<WeightPanel data={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add waist' }))
    fireEvent.change(screen.getByLabelText('Waist, cm'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save waist' }))
    expect(screen.getByRole('alert')).toHaveTextContent('between 30 and 300 cm')
  })

  it('asks for height when a waist measurement exists without it', () => {
    setMyWaist(80)
    render(<WeightPanel data={null} />)
    expect(screen.getByText('Add your height to see the ratio.')).toBeInTheDocument()
  })

  it('reports a storage failure without claiming the measurement was saved', () => {
    render(<WeightPanel data={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add waist' }))
    fireEvent.change(screen.getByLabelText('Waist, cm'), { target: { value: '80' } })
    const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    fireEvent.click(screen.getByRole('button', { name: 'Save waist' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your waist measurement')
    storage.mockRestore()
  })
})
