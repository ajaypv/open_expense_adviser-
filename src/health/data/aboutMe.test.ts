// @vitest-environment jsdom
/** What the AI is told about the person (age, goals, water, check-in) follows the switches on the AI page. */
import { beforeEach, describe, expect, it } from 'vitest'
import { setCtx } from './aiContext'
import { setCalorieGoal } from './goals'
import { setMyAge } from './profile'
import { aboutMe } from './summary'
import { setWeightGoal } from './weight'
import { GATEWAY_MODELS, TEXT_ONLY, gatewayModel, gatewayOrder } from './gemini'
import type { AppData } from './health'

const day = { now: new Date(), insights: undefined, byId: new Map(), sleep: [], workouts: [] } as unknown as AppData
const text = () => aboutMe(day).join('\n')

beforeEach(() => {
  localStorage.clear()
  for (const k of ['heart', 'sleep', 'activity', 'food', 'body', 'records'] as const) setCtx(k, true)
  setMyAge(41)
  setWeightGoal(68)
  setCalorieGoal(2200)
})

describe('what the AI is told about me', () => {
  it('includes age, weight goal, calorie goal and water, and says what is not known', () => {
    const t = text()
    expect(t).toContain('Age: 41 years')
    expect(t).toContain('Weight goal: 68 kg')
    expect(t).toContain('Daily food goal: 2200 kcal')
    expect(t).toContain('Water logged in the app today')
    expect(t).toContain('Not known to the app: my sex')
  })
  it('leaves out age and weight when Body measurements is off', () => {
    setCtx('body', false)
    const t = text()
    expect(t).not.toContain('Age:')
    expect(t).not.toContain('Weight goal')
    expect(t).toContain('Daily food goal')
  })
  it('leaves out the calorie goal and water when Food and water is off', () => {
    setCtx('food', false)
    const t = text()
    expect(t).not.toContain('Daily food goal')
    expect(t).not.toContain('Water logged')
  })
})

describe('the open-weights models that read text only', () => {
  it('are offered in the picker', () => {
    expect(GATEWAY_MODELS).toContain('openai/gpt-oss-120b')
    expect(GATEWAY_MODELS).toContain('openai/gpt-oss-20b')
  })
  it('are left out when a photo or file is in the question, even when picked', () => {
    gatewayModel.set('openai/gpt-oss-120b')
    expect(gatewayOrder(false)[0]).toBe('openai/gpt-oss-120b')
    const withImage = gatewayOrder(true)
    expect(withImage.length).toBeGreaterThan(0)
    for (const m of withImage) expect(TEXT_ONLY.has(m)).toBe(false)
  })
})
