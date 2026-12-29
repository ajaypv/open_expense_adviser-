// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import * as Food from '../../data/food'
import { commitAction } from '../screens/ai/chatActions'
import { clearFood } from './testing'
import { MealEditor } from './MealEditor'

beforeEach(clearFood)

describe('nutrition estimates', () => {
  it('clears whole-meal estimates after a portion is changed', () => {
    render(<MealEditor estimate={{ name: 'Oats', items: [{ name: 'Oats', portion: '1 bowl', calories: 300, protein: 10, carbs: 40, fat: 5 }], calories: 300, protein: 10, carbs: 40, fat: 5, fiber: 6, addedSugar: 0, ultraProcessed: false, confidence: 'medium', notes: '', sources: [] }} />)
    expect(screen.getByLabelText('Fiber g')).toHaveValue(6)
    fireEvent.click(screen.getByRole('button', { name: 'More Oats' }))
    expect(screen.getByLabelText('Fiber g')).toHaveValue(null)
    fireEvent.click(screen.getByRole('button', { name: 'Save meal' }))
    expect(Food.foodEntries()[0]).toMatchObject({ fiber: undefined, addedSugar: undefined, ultraProcessed: undefined })
  })

  it('saves checked chat nutrition without converting unknown to zero', async () => {
    await commitAction('log_meal', { name: 'Oats', calories: '300', protein: '10', carbs: '40', fat: '5', when: '', fiber: '', addedSugar: '0', ultraProcessed: 'no' }, {})
    expect(Food.foodEntries()[0]).toMatchObject({ fiber: undefined, addedSugar: 0, ultraProcessed: false })
  })
})
