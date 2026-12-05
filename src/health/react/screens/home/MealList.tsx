import { MotionConfig, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ProjectFolder } from '@/components/motion/project-folder'
import SwipeRow from '@/components/SwipeRow'
import { CARD, BTN } from '@/lib/look'
import { FolderCard } from '../../../../ui/FolderCard'
import { useToday } from '../../../../data/useToday'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { dayKey } from '../../../core/util'
import { addFood, removeFood, totalsOf } from '../../../data/food'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useHealthUi } from '../../HealthUi'
import { CountTo } from '../../kit/CountTo'
import { useVersion } from '../../kit/useVersion'
import { mealsOf, useHomeUi } from './homeData'
import { StreakChip } from './StreakChip'

const r0 = (n: number) => Math.round(n).toLocaleString()
const EASE = [0.2, 0.8, 0.2, 1] as const

// A meal's row is this tall, and rows are this far apart.
const ROW = 72
const GAP = 10

// The same three colours as the Food and water card, so a macro is one colour wherever it shows.
const MACROS = [
  { key: 'protein', letter: 'P', name: 'Protein', tone: '#e0523f', kcalPerG: 4 },
  { key: 'carbs', letter: 'C', name: 'Carbs', tone: '#d9730d', kcalPerG: 4 },
  { key: 'fat', letter: 'F', name: 'Fat', tone: '#3b82c4', kcalPerG: 9 },
] as const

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
      <section aria-label={title} className="mt-8">
        {/* The streak is here, beside the meals it counts (days in a row with a meal logged), not up in the header. */}
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">{title}</h2>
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
            <>
              {/* The meals as a folder: its cards fan out as it is touched, and open to all of them in turn. */}
              <div className="mb-3 flex justify-center">
                <ProjectFolder
                  title={isToday ? 'Today’s meals' : 'Meals'}
                  description={`${r0(total.kcal)} kcal`}
                  itemLabel="meal"
                  ariaLabel={`${title}: ${meals.length === 1 ? '1 meal' : `${meals.length} meals`}, ${r0(total.kcal)} kilocalories. Open to see them.`}
                  previews={meals.map((m) => ({
                    id: m.id,
                    content: (
                      <FolderCard
                        icon={<HealthIcon name={m.source === 'photo' ? 'camera' : 'food'} size={20} />}
                        hue="var(--h-nutrition, #c97a12)"
                        title={m.name}
                        sub={new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        tail={`${r0(m.kcal)} kcal`}
                      />
                    ),
                  }))}
                />
              </div>
              {/* The day so far: calories counted up, and how they split between protein, carbs and fat. */}
              <Card className={`${CARD} gap-0`}>
                <CardContent className="px-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-ink-2">{meals.length === 1 ? '1 meal' : `${meals.length} meals`}</span>
                    <span aria-label={`${r0(total.kcal)} kilocalories in total`}>
                      <CountTo value={total.kcal} className="num text-lg font-semibold text-ink" />
                      <span className="ml-1 text-sm text-ink-2">kcal</span>
                    </span>
                  </div>
                  <div role="img" aria-label={`Calories from protein ${Math.round((kcalOf[0] / split) * 100)} percent, carbs ${Math.round((kcalOf[1] / split) * 100)} percent, fat ${Math.round((kcalOf[2] / split) * 100)} percent`} className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-surface-2">
                    {MACROS.map((x, i) => (
                      <motion.span
                        key={x.key}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                        style={{ background: x.tone, opacity: 0.8 }}
                        initial={false}
                        animate={{ width: `${(kcalOf[i] / split) * 100}%` }}
                        transition={{ duration: 0.6, ease: EASE }}
                      />
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/*
                The meals as rows: tap one to change it, swipe it to the left to bring up Delete (swipe all the way and it goes), and Undo
                brings it back. Rows have their own sideways drag, so they do not turn the Home page.
              */}
              <div data-no-pager className="mt-3">
                {meals.map((m) => {
                  const clock = new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                  const change = () => {
                    haptics.tap()
                    openSheet('meal', { id: m.id })
                  }
                  return (
                    <SwipeRow
                      key={m.id}
                      label={m.name}
                      height={ROW}
                      radius={16}
                      rowColor="var(--surface)"
                      textColor="var(--ink)"
                      drawerColor="var(--surface-2)"
                      actionColor="var(--critical)"
                      commitAt={0.5}
                      resistance={0.8}
                      actionWidth={88}
                      style={{ marginBottom: GAP }}
                      actions={[{ id: 'delete', label: 'Delete' }]}
                      onPress={change}
                      onCommit={() => {
                        const { id, ...rest } = m
                        haptics.success()
                        removeFood(id)
                        requestRefresh()
                        toast(`Deleted ${m.name}`, {
                          label: 'Undo',
                          run: () => {
                            addFood(rest)
                            requestRefresh()
                          },
                        })
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`${m.name}, ${r0(m.kcal)} kilocalories. Open to change it`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            change()
                          }
                        }}
                        className="flex w-full min-w-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      >
                        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                          <HealthIcon name={m.source === 'photo' ? 'camera' : 'food'} size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate font-semibold text-ink">{m.name}</b>
                          <small className="mt-0.5 block truncate text-sm text-ink-2">{`${clock} · ${MACROS.map((x) => `${x.letter} ${r0(m[x.key])}g`).join(' · ')}`}</small>
                        </span>
                        <span className="text-right">
                          <b className="num block text-ink">{r0(m.kcal)}</b>
                          <small className="block text-xs text-ink-2">kcal</small>
                        </span>
                      </div>
                    </SwipeRow>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </MotionConfig>
  )
}
