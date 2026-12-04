import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, animate, motion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CARD, BTN } from '@/lib/look'
import { useToday } from '../../../../data/useToday'
import { haptics } from '../../../core/haptics'
import { dayKey } from '../../../core/util'
import { totalsOf } from '../../../data/food'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { mealsOf, useHomeUi } from './homeData'
import { StreakChip } from './StreakChip'

const r0 = (n: number) => Math.round(n).toLocaleString()
const EASE = [0.2, 0.8, 0.2, 1] as const

// The same three colours as the Food and water card, so a macro is one colour wherever it shows.
const MACROS = [
  { key: 'protein', letter: 'P', name: 'Protein', tone: '#e0523f', kcalPerG: 4 },
  { key: 'carbs', letter: 'C', name: 'Carbs', tone: '#d9730d', kcalPerG: 4 },
  { key: 'fat', letter: 'F', name: 'Fat', tone: '#3b82c4', kcalPerG: 9 },
] as const

/** A number that counts from the old value to the new one when it changes, and just shows itself the first time. */
function CountTo({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const controls = animate(from.current, value, {
      duration: 0.6,
      ease: EASE,
      onUpdate: (v) => setShown(v),
      onComplete: () => {
        from.current = value
      },
    })
    return () => {
      from.current = value
      controls.stop()
    }
  }, [value])
  return <span className={className}>{r0(shown)}</span>
}

/** The meals logged on the selected day, newest first, or a plain line when there are none. */
export function MealList() {
  const today = useToday()
  const { day } = useHomeUi()
  const { openSheet } = useHealthUi()
  useVersion() // a meal was added, changed or removed elsewhere: draw again
  const isToday = dayKey(day) === dayKey(today)
  const meals = mealsOf(day).sort((a, b) => b.at - a.at)
  const total = totalsOf(meals)
  const title = isToday ? 'Recently logged' : `Logged ${day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`
  // The split of the day's calories between protein, carbs and fat (what each gram is worth), for the bar under the list.
  const kcalOf = MACROS.map((m) => total[m.key] * m.kcalPerG)
  const split = kcalOf.reduce((a, b) => a + b, 0) || 1

  return (
    <MotionConfig reducedMotion="user">
      <section aria-label={title} className="mt-6">
        {/* The streak is here, beside the meals it counts (days in a row with a meal logged), not up in the header. */}
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-lg font-semibold text-ink">{title}</h2>
          <StreakChip />
        </div>
        {/* A new day is a new list: the meals of the day left are not animated out one by one. */}
        <div key={dayKey(day)}>
          {!meals.length ? (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
              <Card className={CARD}>
                <CardContent className="flex items-center gap-3">
                  <motion.span
                    aria-hidden="true"
                    animate={{ rotate: [0, -8, 8, 0] }}
                    transition={{ duration: 1.6, ease: 'easeInOut', repeat: Infinity, repeatDelay: 3.5 }}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2"
                  >
                    <HealthIcon name="food" size={22} />
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <p className="text-ink-2">{isToday ? 'Tap + to add your first meal of the day' : 'No meals logged on this day'}</p>
                  </div>
                  {isToday && (
                    <Button
                      variant="secondary"
                      className={`${BTN} shrink-0 px-4`}
                      onClick={() => {
                        haptics.tap()
                        openSheet('food')
                      }}
                    >
                      Log a meal
                    </Button>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <Card className={`${CARD} gap-0 py-0`}>
              <CardContent className="px-0">
                <ul>
                  <AnimatePresence initial>
                    {meals.map((m, i) => {
                      const share = total.kcal > 0 ? m.kcal / total.kcal : 0
                      return (
                        <motion.li
                          key={m.id}
                          layout="position"
                          initial={{ opacity: 0, height: 0, y: -8 }}
                          animate={{ opacity: 1, height: 'auto', y: 0, transition: { duration: 0.4, ease: EASE, delay: Math.min(i, 5) * 0.05 } }}
                          exit={{ opacity: 0, height: 0, x: 28, transition: { duration: 0.3, ease: 'easeIn' } }}
                          className="overflow-hidden border-t border-line first:border-t-0"
                        >
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                            onClick={() => {
                              haptics.tap()
                              openSheet('meal', { id: m.id })
                            }}
                            aria-label={`${m.name}, ${r0(m.kcal)} kilocalories. Open to change it`}
                            className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:bg-surface-2 active:bg-surface-2"
                          >
                            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                              <HealthIcon name={m.source === 'photo' ? 'camera' : 'food'} size={20} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <b className="block truncate font-semibold text-ink">{m.name}</b>
                              <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                <small className="text-sm text-ink-2">{new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
                                {MACROS.map((x) => (
                                  <Badge key={x.key} variant="secondary" className="gap-1 bg-surface-2! px-2 text-xs font-medium text-ink-2!">
                                    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: x.tone }} />
                                    <span>{`${x.letter} ${r0(m[x.key])}g`}</span>
                                  </Badge>
                                ))}
                              </span>
                              {/* How much of the day's calories this meal was. */}
                              {meals.length > 1 && (
                                <span aria-hidden="true" className="mt-2 block h-1 overflow-hidden rounded-full bg-surface-2">
                                  <motion.span
                                    className="block h-full origin-left rounded-full bg-[var(--accent)]"
                                    initial={{ scaleX: 0 }}
                                    animate={{ scaleX: share }}
                                    transition={{ duration: 0.6, ease: EASE, delay: 0.15 + Math.min(i, 5) * 0.05 }}
                                  />
                                </span>
                              )}
                            </span>
                            <span className="text-right">
                              <b className="num block text-ink">{r0(m.kcal)}</b>
                              <small className="block text-xs text-ink-2">kcal</small>
                            </span>
                          </motion.button>
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>

                {/* The day so far: calories counted up, and how they split between protein, carbs and fat. */}
                <div className="border-t border-line px-4 pt-3 pb-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-ink-2">{meals.length === 1 ? '1 meal' : `${meals.length} meals`}</span>
                    <span aria-label={`${r0(total.kcal)} kilocalories in total`}>
                      <CountTo value={total.kcal} className="num text-lg font-semibold text-ink" />
                      <span className="ml-1 text-sm text-ink-2">kcal</span>
                    </span>
                  </div>
                  <div role="img" aria-label={`Calories from protein ${Math.round((kcalOf[0] / split) * 100)} percent, carbs ${Math.round((kcalOf[1] / split) * 100)} percent, fat ${Math.round((kcalOf[2] / split) * 100)} percent`} className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-2">
                    {MACROS.map((x, i) => (
                      <motion.span
                        key={x.key}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                        style={{ background: x.tone }}
                        initial={false}
                        animate={{ width: `${(kcalOf[i] / split) * 100}%` }}
                        transition={{ duration: 0.6, ease: EASE }}
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </section>
    </MotionConfig>
  )
}
