import { useEffect, useReducer, useRef, useState } from 'react'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { prefersReducedMotion } from '../../../core/util'
import * as Food from '../../../data/food'
import { calorieGoal, macroTargets } from '../../../data/goals'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { HCard, HMeter } from '../../ui'
import { useHealthUi } from '../../HealthUi'
import { BigRingCard, KitCard, Ring } from '../../kit'
import { mealsOf, useHomeUi } from './homeData'

const r0 = (n: number) => Math.round(n).toLocaleString()

/**
 * Food and water for the selected day. The calories are one card that flips: the front is what is left of the day's calories; tap it and it
 * turns over to what is left of protein, carbs and fat, so what to eat next is one tap away without a second row of tiles on the page. Tap
 * the back to turn it over again. The rest of what the old pages here showed (sleep, resting heart rate, oxygen, stress, steps and calories
 * burned) is on the three rings above and in the Heart, Sleep and Activity tabs, so it is not drawn twice.
 */
export function FoodAndWater() {
  const { day } = useHomeUi()
  const { openSheet } = useHealthUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [flipped, setFlipped] = useState(false)
  const goal = calorieGoal()
  const t = macroTargets(goal)
  const tot = Food.totalsOf(mealsOf(day))
  const left = goal - tot.kcal
  const over = left < 0
  const ml = waterOn(day)
  const change = (by: number) => {
    addWater(day, by)
    redraw()
    requestRefresh()
  }
  const flip = () => {
    haptics.select()
    // The person's own tap takes over: no more turning by itself, and one in the middle of a peek is let go.
    peek.current.touched = true
    peek.current.timers.forEach((id) => window.clearTimeout(id))
    setFlipped((f) => !f)
  }

  // As the page is scrolled and the card comes into view it turns over by itself, once, to show what is left of protein, carbs and fat; then it
  // turns back. A tap of the person's own stops it (and keeps what they chose). Not at all with reduced motion.
  const box = useRef<HTMLDivElement>(null)
  const peek = useRef({ played: false, touched: false, timers: [] as number[] })
  useEffect(() => {
    const el = box.current
    const state = peek.current
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return
    const scroller = el.closest('main')
    let scrolled = false
    let visible = false
    const maybe = () => {
      if (!scrolled || !visible || state.played || state.touched) return
      state.played = true
      state.timers.push(
        window.setTimeout(() => !state.touched && setFlipped(true), 450),
        window.setTimeout(() => !state.touched && setFlipped(false), 3400),
      )
    }
    const onScroll = () => {
      scrolled = true
      maybe()
    }
    scroller?.addEventListener('scroll', onScroll, { passive: true })
    const watch = new IntersectionObserver(
      (entries) => {
        visible = entries.some((e) => e.isIntersecting)
        maybe()
      },
      { threshold: 0.7 },
    )
    watch.observe(el)
    return () => {
      scroller?.removeEventListener('scroll', onScroll)
      watch.disconnect()
      state.timers.forEach((id) => window.clearTimeout(id))
    }
  }, [])
  const macros: { name: string; v: number; target: number; tone: string; icon: IconName }[] = [
    { name: 'Protein', v: tot.protein, target: t.protein, tone: '#e0523f', icon: 'meat' },
    { name: 'Carbs', v: tot.carbs, target: t.carbs, tone: '#d9730d', icon: 'flower' },
    { name: 'Fat', v: tot.fat, target: t.fat, tone: '#3b82c4', icon: 'droplet' },
  ]
  const calories = `${r0(Math.abs(left))} calories ${over ? 'over' : 'left'}`

  return (
    <section aria-label="Food and water" className="mt-4 grid gap-3">
      {/* The two faces sit in the same place; the one turned away is out of reach of a finger, the keyboard and a screen reader. */}
      <div ref={box} className="[perspective:1100px]">
        <div
          className="grid transition-transform duration-500 ease-out [transform-style:preserve-3d] motion-reduce:transition-none"
          style={{ transform: flipped ? 'rotateY(180deg)' : 'none' }}
        >
          <div inert={flipped} aria-hidden={flipped} className="flex items-center [backface-visibility:hidden] [grid-area:1/1]">
            <div className="w-full">
              <BigRingCard
                value={r0(Math.abs(left))}
                label={over ? 'Calories over' : 'Calories left'}
                sub={`${r0(tot.kcal)} eaten of ${r0(goal)}`}
                pct={tot.kcal / goal}
                tone={over ? 'var(--critical)' : 'var(--accent)'}
                icon="flame"
                onOpen={flip}
                openLabel={`${over ? 'Calories over' : 'Calories left'}: ${r0(Math.abs(left))}, ${r0(tot.kcal)} eaten of ${r0(goal)}. Show protein, carbs and fat`}
              />
            </div>
          </div>

          <div inert={!flipped} aria-hidden={!flipped} className="flex items-center [backface-visibility:hidden] [grid-area:1/1] [transform:rotateY(180deg)]">
            <div className="w-full">
              <HCard>
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate font-semibold text-ink">{calories}</p>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap()
                      openSheet('food')
                    }}
                    className="min-h-10 shrink-0 rounded-full bg-surface-2 px-3.5 text-sm font-semibold text-ink active:opacity-80"
                  >
                    Food log
                  </button>
                </div>
                <button type="button" onClick={flip} aria-label="Back to calories" className="mt-3 block w-full rounded-2xl text-left active:bg-surface-2">
                  <ul className="grid grid-cols-3 gap-2">
                    {macros.map((m) => {
                      const past = m.v > m.target
                      return (
                        <li key={m.name} className="grid justify-items-center gap-1 text-center">
                          <Ring pct={m.v / m.target} size={52} stroke={5} tone={m.tone} over={past}>
                            <span aria-hidden="true" className="text-ink">
                              <HealthIcon name={m.icon} size={16} />
                            </span>
                          </Ring>
                          <b className="num whitespace-nowrap text-lg font-bold tabular-nums tracking-tight text-ink">{`${r0(Math.abs(m.target - m.v))}g`}</b>
                          <span className="text-xs font-semibold text-ink-2">{`${m.name} ${past ? 'over' : 'left'}`}</span>
                        </li>
                      )
                    })}
                  </ul>
                </button>
              </HCard>
            </div>
          </div>
        </div>
      </div>

      {/* Not `wide`: that spans two columns, and in this one-column stack it made a second, hidden column. */}
      <KitCard slug="water" wide={false}>
        <section aria-label="Water" className="grid gap-2.5">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[var(--h-water)]">
              <HealthIcon name="droplet" size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <span className="block text-[0.8125rem] font-semibold text-ink-2">Water</span>
              <p>
                <b className="num text-xl text-ink">{r0(ml)}</b>
                <small className="text-sm text-ink-2">{` ml of ${r0(WATER_GOAL)}`}</small>
              </p>
            </div>
            {ml > 0 && (
              <button
                type="button"
                aria-label={`Remove ${WATER_STEP} ml of water`}
                onClick={() => {
                  haptics.select()
                  change(-WATER_STEP)
                }}
                className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xl font-semibold text-ink active:opacity-70"
              >
                −
              </button>
            )}
            <button
              type="button"
              aria-label={`Add ${WATER_STEP} ml of water`}
              onClick={() => {
                haptics.tap()
                change(WATER_STEP)
              }}
              className="relative z-10 min-h-11 shrink-0 rounded-full bg-btn px-4 text-sm font-semibold text-btn-ink active:opacity-80"
            >
              Log water
            </button>
          </div>
          <HMeter label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`} fraction={ml / WATER_GOAL} tone="var(--h-water)" />
        </section>
      </KitCard>
    </section>
  )
}
