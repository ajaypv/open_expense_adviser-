import { useState } from 'react'
import { MotionConfig } from 'motion/react'
import { Button } from '@/components/motion/button/base'
import { Card, CardContent } from '@/components/ui/card'
import SwipeRow from '@/components/SwipeRow'
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DAY, dayKey, r0, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { HealthIcon } from '../../ui/HealthIcon'
import { useHealth } from '../HealthProvider'
import { MealThumb } from './MealThumb'

const DAYS_AT_A_TIME = 7
const ROW = 72
const GAP = 8
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function heading(day: Date, today: Date) {
  const diff = Math.round((startOfDay(today).getTime() - startOfDay(day).getTime()) / DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })
}

/**
 * The meals that were logged, newest first, a heading for each day with that day's calories. Each meal is a row with its picture (or an
 * icon): tap it to change it, swipe it to the left to bring up Delete (swipe all the way and it goes), and Undo brings it back, as on the
 * Home page. Shows a week at a time and a button for the days before.
 */
export function MealLog({ onEdit, onChange }: { onEdit: (id: string) => void; onChange?: () => void }) {
  const today = useToday()
  useHealth()
  const [shown, setShown] = useState(DAYS_AT_A_TIME)
  const [, setTick] = useState(0)

  const all = [...Food.foodEntries()].sort((a, b) => b.at - a.at)
  const days: { key: string; day: Date; meals: Food.FoodEntry[] }[] = []
  for (const e of all) {
    const key = dayKey(new Date(e.at))
    const last = days[days.length - 1]
    if (last && last.key === key) last.meals.push(e)
    else days.push({ key, day: startOfDay(new Date(e.at)), meals: [e] })
  }

  const changed = () => {
    setTick((n) => n + 1)
    onChange?.()
    requestRefresh()
  }

  if (!days.length) {
    return (
      <Card className="rounded-3xl border-border-button-default bg-transparent py-0 shadow-none">
        <CardContent className="flex items-center gap-3 p-4">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-foreground-icon-secondary">
            <HealthIcon name="food" size={22} />
          </span>
          <p className="text-body-2-regular text-text-secondary">No meals logged yet. Add the first one above: a photo, a description or typing it in.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-6">
        {days.slice(0, shown).map(({ key, day, meals }) => {
          const t = Food.totalsOf(meals)
          const title = heading(day, today)
          return (
            <section key={key} aria-label={title}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="text-body-2-semibold text-text-primary">{title}</h3>
                <span className="text-caption-1-regular tabular-nums text-text-secondary">{`${r0(t.kcal)} kcal`}</span>
              </div>
              <div data-no-pager>
                {meals.map((e) => {
                  const change = () => {
                    haptics.select()
                    onEdit(e.id)
                  }
                  return (
                    <SwipeRow
                      key={e.id}
                      label={e.name}
                      height={ROW}
                      radius={16}
                      rowColor="var(--bg)"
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
                        const { id, ...rest } = e
                        haptics.success()
                        Food.removeFood(id)
                        changed()
                        toast(`Deleted ${e.name}`, {
                          label: 'Undo',
                          run: () => {
                            Food.addFood(rest)
                            changed()
                          },
                        })
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`Edit ${e.name}`}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault()
                            change()
                          }
                        }}
                        className="flex w-full min-w-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                      >
                        <MealThumb meal={e} />
                        <span className="min-w-0 flex-1">
                          <b className="block truncate text-body-2-medium text-text-primary"><bdi>{e.name}</bdi></b>
                          <small className="mt-0.5 block truncate text-caption-2-regular text-text-secondary">{`${clock(e.at)} · P ${r0(e.protein)} · C ${r0(e.carbs)} · F ${r0(e.fat)} g`}</small>
                        </span>
                        <span className="shrink-0 text-end">
                          <b className="block text-body-semibold text-text-primary tabular-nums">{r0(e.kcal)}</b>
                          <small className="block text-caption-2-regular text-text-secondary">kcal</small>
                        </span>
                      </div>
                    </SwipeRow>
                  )
                })}
              </div>
            </section>
          )
        })}
        {days.length > shown && (
          <Button variant="secondary" className="min-h-11 rounded-xl text-body-2-medium text-text-primary" onClick={() => setShown((n) => n + DAYS_AT_A_TIME)}>
            Show earlier days
          </Button>
        )}
      </div>
    </MotionConfig>
  )
}
