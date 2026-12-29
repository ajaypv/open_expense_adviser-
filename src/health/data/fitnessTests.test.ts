// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { addFitnessEntry, fitnessEntries, removeFitnessEntry } from './fitnessTests'
import { fitnessObservations } from './vitality'

afterEach(() => localStorage.removeItem('h2ai.fitness-tests.v1'))

describe('home fitness observations', () => {
  it('stores dated values, keeps the latest per test and deletes individual entries', () => {
    addFitnessEntry('pushups', 10, 1000)
    addFitnessEntry('pushups', 15, 2000)
    addFitnessEntry('grip', 24.5, 3000)
    expect(fitnessObservations(fitnessEntries())).toMatchObject([{ kind: 'pushups', value: 15 }, { kind: 'grip', value: 24.5 }])
    removeFitnessEntry(fitnessEntries()[0].id)
    expect(fitnessEntries()).toHaveLength(2)
  })

  it('rejects invalid counts, scores and corrupt history', () => {
    expect(() => addFitnessEntry('pushups', 2.5)).toThrow()
    expect(() => addFitnessEntry('sitRise', 11)).toThrow()
    localStorage.setItem('h2ai.fitness-tests.v1', '{}')
    expect(() => fitnessEntries()).toThrow('invalid')
  })
})
