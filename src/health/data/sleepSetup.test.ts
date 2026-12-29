// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { setSleepSetupChecked, sleepSetupChecked } from './info'

afterEach(() => localStorage.removeItem('h2ai.sleep.setup.v1'))

describe('sleep and phone setup', () => {
  it('saves individual checklist items and removes them again', () => {
    setSleepSetupChecked('dark', true)
    setSleepSetupChecked('phone', true)
    setSleepSetupChecked('dark', false)
    expect(sleepSetupChecked()).toEqual(['phone'])
  })

  it('reports corrupt stored data', () => {
    localStorage.setItem('h2ai.sleep.setup.v1', '{}')
    expect(() => sleepSetupChecked()).toThrow('invalid')
  })
})
