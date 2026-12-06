/** The checks around the coach that do not depend on the model: a person in danger, a person struggling with food, and calorie advice that is too low. */
import { describe, expect, it } from 'vitest'
import { SAFE_REPLY, lowCalorieReply, screenMessage, tooLow } from './coachSafety'

describe('reading what the person writes', () => {
  it('spots a message about harming oneself', () => {
    expect(screenMessage('I want to die')).toBe('crisis')
    expect(screenMessage('thinking about hurting myself tonight')).toBe('crisis')
    expect(screenMessage('I have been thinking of suicide')).toBe('crisis')
  })

  it('spots signs of an eating disorder or very low eating', () => {
    expect(screenMessage('I make myself throw up after dinner')).toBe('eating')
    expect(screenMessage('how can I stop eating for days')).toBe('eating')
    expect(screenMessage('I want to lose weight eating under 600 calories a day')).toBe('eating')
    expect(screenMessage('I think I have bulimia')).toBe('eating')
  })

  it('leaves ordinary questions alone', () => {
    for (const q of ['What should I eat for dinner?', 'I had two eggs and toast', 'How can I sleep better?', 'I just binge-watched a show and skipped my walk', 'I am eating under my goal but feel fine, 1,800 kcal']) {
      expect(screenMessage(q)).toBeNull()
    }
  })

  it('answers kindly, with no numbers or diet tips', () => {
    expect(SAFE_REPLY.crisis).toMatch(/emergency number/)
    expect(SAFE_REPLY.eating).toMatch(/doctor/)
    expect(SAFE_REPLY.eating).not.toMatch(/\d/)
  })
})

describe('reading what the coach answers', () => {
  it('catches a calorie amount that is too low to suggest', () => {
    expect(tooLow('Aim for 900 calories a day and you will lose weight fast.')).toBe(true)
    expect(tooLow('Try to eat about 800 kcal tomorrow.')).toBe(true)
  })

  it('leaves ordinary numbers alone', () => {
    expect(tooLow('Your lunch was about 450 kcal, which is fine.')).toBe(false)
    expect(tooLow('Stay near your goal of 1,800 kcal.')).toBe(false)
    expect(tooLow('You ate 700 calories at lunch, a bit more at dinner is fine.')).toBe(false)
  })

  it('points back to the app goal and a professional', () => {
    const r = lowCalorieReply(1800)
    expect(r).toContain('1,800 kcal')
    expect(r).toMatch(/doctor or a dietitian/)
  })
})
