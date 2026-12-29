import { useEffect, useReducer } from 'react'
import { RiAddLine, RiCameraLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { cx } from '@/utils/cx'
import { useToday } from '../../../data/useToday'
import { r0, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { scanPhotoIds } from '../../data/bodyScan'
import { prunePhotos } from '../../data/foodPhotos'
import { calorieGoal, macroTargets } from '../../data/goals'
import { HealthIcon } from '../../ui/HealthIcon'
import { DietBalanceDetails } from '../food/DietBalanceDetails'
import { NutritionSummary } from '../food/NutritionSummary'
import { MealLog } from '../food/MealLog'
import { LogAgain, WeekKept } from '../food/QuickLog'
import { PhotoDiary } from '../food/PhotoDiary'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

const MACROS = [
  { key: 'protein', name: 'Protein', tone: 'var(--h-activity)' },
  { key: 'carbs', name: 'Carbs', tone: 'var(--h-nutrition)' },
  { key: 'fat', name: 'Fat', tone: 'var(--h-water)' },
] as const

const PANEL = 'gap-0 rounded-3xl border-border-button-default bg-transparent py-0 shadow-none'

/** Today in one glance: calories against the goal as a bar, what is left, and the three macros. */
function TodayCard() {
  const today = useToday()
  const goal = calorieGoal()
  const from = startOfDay(today).getTime()
  const list = Food.inRange(from, Date.now())
  const t = Food.totalsOf(list)
  const left = goal - t.kcal
  const targets = macroTargets(goal)
  return (
    <Card className={PANEL} aria-label="Today's nutrition">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="flex" style={{ color: 'var(--h-nutrition)' }}>
              <HealthIcon name="food" size={18} />
            </span>
            <span className="text-body-2-medium text-text-primary">Calories logged today</span>
          </div>
          <span className="shrink-0 text-caption-2-regular text-text-secondary">{list.length} {list.length === 1 ? 'log' : 'logs'}</span>
        </div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-title-1-bold text-text-primary tabular-nums">{r0(t.kcal)}</b>
          <span className="text-caption-1-regular text-text-secondary">{`kcal of ${r0(goal)}`}</span>
        </p>
        <Progress
          value={Math.min(100, (t.kcal / goal) * 100)}
          aria-valuenow={Math.min(100, (t.kcal / goal) * 100)}
          aria-label="Calories against the daily goal"
          style={{ color: 'var(--h-nutrition)' }}
          className="h-1 bg-background-tertiary-default *:data-[slot=progress-indicator]:bg-current"
        />
        <p className="text-caption-1-regular text-text-secondary">
          {list.length ? (left >= 0 ? `${r0(left)} kcal left for today` : `${r0(-left)} kcal over the goal`) : 'Nothing logged yet today'}
        </p>
        {list.length > 0 && (
          <dl className="grid grid-cols-3 gap-2 border-t border-separator-border pt-3 text-center">
            {MACROS.map((m, index) => (
              <div key={m.key} className={cx('flex flex-col gap-1', index > 0 && 'border-s border-separator-border')}>
                <dt className="order-2 flex items-center justify-center gap-1 text-caption-2-regular text-text-secondary">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: m.tone }} />
                  {m.name}
                </dt>
                <dd className="order-1 text-body-2-semibold text-text-primary tabular-nums">
                  {r0(t[m.key])}
                  <span className="text-caption-2-regular text-text-secondary">{` / ${targets[m.key]} g`}</span>
                </dd>
                <div aria-hidden="true" className="order-3 mx-3 h-1 overflow-hidden rounded-full bg-separator-border">
                  <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (t[m.key] / targets[m.key]) * 100)}%`, background: m.tone }} />
                </div>
              </div>
            ))}
          </dl>
        )}
      </CardContent>
    </Card>
  )
}

export default function FoodSheet({ onClose, props }: SheetViewProps) {
  const fade = useScrollFade()
  const { openSheet } = useHealthUi()
  useHealth()
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  // Keep deleted meals' photos for Undo and preserve body-scan screenshots.
  useEffect(() => {
    void prunePhotos(new Set([...Food.photoIds(), ...scanPhotoIds()]))
  }, [])

  const reopen = (extra: Record<string, unknown> = {}) => openSheet('meal', { from: 'food', ...(props.dietBalance === true ? { dietBalance: true } : {}), ...extra })

  return (
    <HSheet open onClose={onClose} title="Food" variant="page" fill className="ai-scope">
      <div className="relative min-h-0 flex-1">
        <div onScroll={fade.onScroll} role="region" aria-label="Food content" tabIndex={0}
          className="h-full overflow-y-auto overscroll-contain pb-8 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <div className="flex flex-col gap-6">
            <div role="group" aria-label="Log a meal" className="flex gap-2">
              <Button type="button" onClick={() => openSheet('chat', { start: 'type' })}
                className="min-h-12 flex-1 rounded-xl px-4 text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiAddLine aria-hidden="true" className="size-4" />
                Add meal
              </Button>
              <Button type="button" variant="secondary" onClick={() => openSheet('chat', { start: 'meal' })}
                className="min-h-12 flex-1 rounded-xl px-4 text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiCameraLine aria-hidden="true" className="size-4" />
                Take photo
              </Button>
            </div>
            {props.dietBalance === true && <DietBalanceDetails onEdit={(id) => reopen({ id })} />}
            <TodayCard />
            <LogAgain onChange={redraw} />
            <NutritionSummary />
            <WeekKept />

            {Food.photoIds().size > 0 && (
              <section aria-label="Photos" className="flex flex-col gap-3">
                <h2 className="text-body-semibold text-text-primary">Photos</h2>
                <PhotoDiary onOpen={(id) => reopen({ id })} />
              </section>
            )}

            <section aria-label="Meals by day" className="flex flex-col gap-3">
              <h2 className="text-body-semibold text-text-primary">Meals by day</h2>
              <MealLog onEdit={(id) => reopen({ id })} onChange={redraw} />
            </section>
          </div>
        </div>
        <ScrollFade progress={fade.progress} surfaceClassName="from-background-full" />
      </div>
    </HSheet>
  )
}
