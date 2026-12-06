// @vitest-environment jsdom
/** What the coach remembers: short lines kept on the phone, which the person can change, delete and switch off. */
import { beforeEach, describe, expect, it } from 'vitest'
import { MEMORY_MAX, MEMORY_TEXT, addMemory, clearMemory, coachMemory, hasGoal, memoryLines, memoryOn, removeMemory, setMemoryOn, updateMemory } from './coachMemory'

beforeEach(() => {
  localStorage.clear()
  clearMemory()
})

describe('the coach memory', () => {
  it('keeps a line, once, and tidies the words', () => {
    const a = addMemory('goal', '  Wants to   reach 70 kg ')
    expect(a?.text).toBe('Wants to reach 70 kg')
    expect(addMemory('goal', 'wants to reach 70 kg')?.id).toBe(a?.id)
    expect(coachMemory()).toHaveLength(1)
    expect(hasGoal()).toBe(true)
    expect(addMemory('goal', '   ')).toBeNull()
  })

  it('cuts a long line, and drops the oldest past the limit', () => {
    expect(addMemory('lifestyle', 'x'.repeat(500))?.text).toHaveLength(MEMORY_TEXT)
    for (let i = 0; i < MEMORY_MAX + 5; i++) addMemory('event', `Event number ${i}`)
    const list = coachMemory()
    expect(list).toHaveLength(MEMORY_MAX)
    expect(list.at(-1)?.text).toBe(`Event number ${MEMORY_MAX + 4}`)
    expect(list.some((m) => m.text === 'Event number 0')).toBe(false)
  })

  it('changes and deletes a line, and keeps them on the phone', () => {
    const a = addMemory('preference', 'Likes dal')!
    updateMemory(a.id, 'Likes dal and rice')
    expect(coachMemory()[0].text).toBe('Likes dal and rice')
    expect(JSON.parse(localStorage.getItem('h2ai.coach.memory.v1')!)[0].text).toBe('Likes dal and rice')
    removeMemory(a.id)
    expect(coachMemory()).toHaveLength(0)
    expect(hasGoal()).toBe(false)
  })

  it('tells the AI what it knows by kind, or that there is no goal yet', () => {
    expect(memoryLines().join('\n')).toContain('I have not told the coach my goal')
    addMemory('goal', 'Wants to sleep better')
    addMemory('lifestyle', 'Works nights')
    const text = memoryLines().join('\n')
    expect(text).toContain('- Goal: Wants to sleep better.')
    expect(text).toContain('- Lifestyle: Works nights.')
  })

  it('says nothing at all while it is switched off', () => {
    addMemory('goal', 'Wants to run 5 km')
    setMemoryOn(false)
    expect(memoryOn()).toBe(false)
    expect(memoryLines()).toEqual([])
    setMemoryOn(true)
    expect(memoryLines().join('\n')).toContain('Wants to run 5 km')
  })
})
