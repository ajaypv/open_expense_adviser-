import { useState } from 'react'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { DEMO, errText } from '../../../core/util'
import { calorieGoal } from '../../../data/goals'
import { chatKey } from '../../../data/gemini'
import type { AppData } from '../../../data/health'
import { applyGoalPlan, cachedGoalPlan, makeGoalPlan, planInUse, type GoalPlan } from '../../../data/goalPlan'
import { myAge } from '../../../data/profile'
import { kmText, DEFAULT_STRIDE } from '../../../data/walkDistance'
import { stepGoal } from '../../../data/walking'
import { weightGoal } from '../../../data/weight'
import { aiError } from '../../food/aiError'
import { useHealthUi } from '../../HealthUi'
import { DetailBlock, DetailLine } from '../../kit/detail'
import { HButton } from '../../ui'

const FOCUS: Record<GoalPlan['focus'], string> = { lose: 'For losing weight', maintain: 'For keeping your weight', gain: 'For building up', fitness: 'For staying fit' }
const n0 = (v: number) => Math.round(v).toLocaleString()

/**
 * The AI's goals, in the page's flat layout: a button asks for a suggestion from the person's age, weight, weight goal and what the coach
 * remembers, and from how much they walk now (through the same key and models as the coach chat). The suggestion is written as plain lines
 * (steps, distance, active minutes, calories) next to what is in use now, with the reasons, and changes nothing until "Use these goals" is
 * tapped. While the AI works the words shimmer.
 */
export function GoalPlanBlock({ data }: { data: AppData }) {
  const { openSheet } = useHealthUi()
  const [plan, setPlan] = useState<GoalPlan | null>(cachedGoalPlan)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [, redraw] = useState(0)

  async function ask() {
    const key = chatKey()
    if (!key && !DEMO) {
      setProblem('Add an AI Gateway or Gemini key under More to get goals from the AI.')
      return
    }
    haptics.tap()
    setBusy(true)
    setProblem('')
    try {
      setPlan(await makeGoalPlan(key, data))
    } catch (e) {
      setProblem(aiError(e) || errText(e))
    } finally {
      setBusy(false)
    }
  }

  function use() {
    if (!plan) return
    applyGoalPlan(plan)
    haptics.success()
    toast(`Goals set: ${n0(plan.steps)} steps${plan.kcal !== null ? ` and ${n0(plan.kcal)} kcal` : ''}.`)
    requestRefresh()
    redraw((n) => n + 1)
  }

  const inUse = plan ? planInUse(plan) : false
  const missing = [myAge() === null ? 'your age' : '', weightGoal() === null ? 'a weight goal' : ''].filter(Boolean)

  return (
    <DetailBlock title="Your goals">
      {!plan && !busy && <p className="mt-2 text-[1.0625rem] leading-snug text-ink">Let the AI suggest how many steps to aim for, and more, from your age, weight and what you want to achieve.</p>}
      {busy && (
        <p role="status" className="mt-2 text-[1.0625rem] leading-snug">
          <span className="ai-shimmer ai-shimmer-light">Working out goals that fit you…</span>
        </p>
      )}

      {plan && !busy && (
        <div className="mt-2">
          <p className="text-[0.9375rem] text-ink-2">{FOCUS[plan.focus]}</p>
          <p className="mt-1 text-[1.0625rem] font-medium leading-snug text-ink">{plan.headline}</p>
          <div className="mt-3">
            <DetailLine icon="steps" title="Steps a day" sub={`Now ${n0(stepGoal())}`} value={n0(plan.steps)} />
            <DetailLine icon="walk" title="About" sub="From your own stride" value={kmText((plan.steps * DEFAULT_STRIDE) / 1000)} />
            <DetailLine icon="timer" title="Active minutes a day" sub="Brisk walking or other movement" value={`${plan.activeMinutes} min`} />
            {plan.kcal !== null && <DetailLine icon="food" title="Calories to eat" sub={`Now ${n0(calorieGoal())} kcal`} value={`${n0(plan.kcal)} kcal`} />}
          </div>
          {plan.why.length > 0 && (
            <ul className="mt-3 grid gap-1.5 text-[0.9375rem] leading-snug text-ink-2">
              {plan.why.map((w) => (
                <li key={w} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-ink-2" />
                  {w}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {problem && (
        <p role="alert" className="mt-3 text-[0.9375rem] text-critical">
          {problem}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {plan && !busy && (
          <HButton onClick={use} disabled={inUse}>
            {inUse ? 'In use' : 'Use these goals'}
          </HButton>
        )}
        <HButton tone="soft" onClick={() => void ask()} disabled={busy}>
          {busy ? 'Working…' : plan ? 'Suggest again' : 'Suggest my goals'}
        </HButton>
        <HButton tone="soft" onClick={() => openSheet('goals')}>
          Set by hand
        </HButton>
      </div>
      <p className="mt-3 text-[0.9375rem] leading-snug text-ink-2">
        {missing.length ? `It fits you better with ${missing.join(' and ')}: add ${missing.length > 1 ? 'them' : 'it'} and ask again. ` : ''}
        A suggestion from an AI, not medical advice. If you have an injury or a heart condition, check with a doctor before raising how much you do.
      </p>
    </DetailBlock>
  )
}
