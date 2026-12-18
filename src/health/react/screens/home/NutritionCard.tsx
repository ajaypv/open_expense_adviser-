import { Button } from '@/components/motion/button/base'
import { cx } from '@/utils/cx'
import { useToday } from '../../../../data/useToday'
import { haptics } from '../../../core/haptics'
import { dayKey, r0, startOfDay } from '../../../core/util'
import { inRange, totalsOf } from '../../../data/food'
import { dietBalanceOn, yesterdayFoodDay } from '../../../data/dietBalance'
import { MEALS, minutesOf } from '../../../data/routine'
import { WATER_GOAL, waterOn } from '../../../data/water'
import { weightPoints } from '../../../data/weight'
import { useHealthUi } from '../../HealthUi'
import { useHealth } from '../../HealthProvider'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { WaterBottle } from '../../kit/WaterBottle'
import { dietBalanceColor } from '../../kit/tones'

const dayParts = [
  { label: 'Morning', from: MEALS.breakfast.from, to: MEALS.breakfast.to },
  { label: 'Lunch', from: MEALS.lunch.from, to: MEALS.lunch.to },
  { label: 'Evening', from: MEALS.lunch.to, to: 19 * 60 },
  { label: 'Night', from: 19 * 60, to: MEALS.breakfast.from },
]

export function NutritionCard() {
  const { data } = useHealth()
  const today = useToday()
  const todayKey = dayKey(today)
  const balance = dietBalanceOn(yesterdayFoodDay(today))
  const { openSheet } = useHealthUi()
  const meals = inRange(startOfDay(today).getTime(), Date.now())
  const calories = totalsOf(meals).kcal
  const water = waterOn(today)
  const weights = weightPoints(data?.insights?.trends.weight).filter((point) => point.day <= todayKey)
  const latest = weights[weights.length - 1]
  const weightDate = latest
    ? latest.day === todayKey ? 'Today' : new Date(`${latest.day}T00:00:00`).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: latest.day.slice(0, 4) === String(today.getFullYear()) ? undefined : 'numeric',
    })
    : 'Tap to log'
  const loggedMeals = meals.map((meal, index) => ({ ...meal, logNumber: index + 1, minute: minutesOf(meal.at) }))
  const borderMarkers = dayParts.flatMap((part, partIndex) => {
    const logs = loggedMeals.filter((meal) => part.from < part.to
      ? meal.minute >= part.from && meal.minute < part.to
      : meal.minute >= part.from || meal.minute < part.to).sort((a, b) => a.at - b.at)
    return logs.map((meal, index) => ({
      label: `Food log ${meal.logNumber}: ${meal.name}, ${part.label}, ${new Date(meal.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`,
      color: 'var(--h-nutrition)',
      position: 10 + partIndex * 20 + 20 * (index + 1) / (logs.length + 1),
    }))
  })
  const buttonClass = 'ai-scope h-auto min-h-14 w-full min-w-0 flex-col gap-0 rounded-xl px-1 py-1 text-text-primary hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring'

  return (
    <div className="p-1">
      <ReferenceGauge value={0} color={balance.score === null ? 'var(--axis)' : dietBalanceColor(balance)} label="Daily habits" compact wide missing borderMode="outline" borderMarkers={borderMarkers}>
        <Button variant="ghost" aria-haspopup="dialog"
          aria-label={`Meals: ${meals.length} food ${meals.length === 1 ? 'log' : 'logs'} today, ${r0(calories)} kcal logged. Open food log.`}
          aria-description={balance.score === null ? `Diet balance: ${balance.status}. ${balance.reason}` : `Outline colour: yesterday's diet balance, ${balance.score} out of 100, ${balance.status.toLowerCase()}.`}
          onClick={() => { haptics.select(); openSheet('food', { dietBalance: true }) }}
          className={buttonClass}>
          <span className="flex h-5 items-center text-body-2-semibold">Meals</span>
          <span className="text-title-2-bold tabular-nums">{meals.length.toLocaleString()}</span>
          <span className="whitespace-nowrap text-caption-2-regular text-text-secondary">{r0(calories)} kcal</span>
        </Button>
        <Button variant="ghost" aria-haspopup="dialog"
          aria-label={`Water: ${r0(water)} ml logged today. Open water log.`}
          onClick={() => { haptics.select(); openSheet('water') }}
          className={cx(buttonClass, 'rounded-none border-s border-e border-separator-border')}>
          <span className="flex h-5 items-center justify-center gap-1 text-body-2-semibold">
            <WaterBottle ml={water} goal={WATER_GOAL} className="h-5 w-auto" animation="static" />
            Water
          </span>
          <span className="flex items-baseline justify-center gap-1 whitespace-nowrap">
            <span className="text-title-2-bold tabular-nums">{water < 1000 ? r0(water) : (water / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
            <span className="text-caption-1-medium text-text-secondary">{water < 1000 ? 'ml' : 'L'}</span>
          </span>
          <span className="text-caption-2-regular text-text-secondary">Today</span>
        </Button>
        <Button variant="ghost" aria-haspopup="dialog"
          aria-label={latest ? `Weight: ${latest.kg.toFixed(1)} kg, recorded ${latest.day}. Open weight history.` : 'No weight recorded. Log weight.'}
          onClick={() => { haptics.select(); openSheet('weight') }}
          className={buttonClass}>
          <span className="flex h-5 items-center text-body-2-semibold">Weight</span>
          {latest ? (
            <span className="flex items-baseline justify-center gap-1 whitespace-nowrap">
              <span className="text-title-2-bold tabular-nums">{latest.kg.toFixed(1)}</span>
              <span className="text-caption-1-medium text-text-secondary">kg</span>
            </span>
          ) : <span className="text-body-2-medium">Log weight</span>}
          <span className="whitespace-nowrap text-caption-2-regular text-text-secondary">{weightDate}</span>
        </Button>
      </ReferenceGauge>
    </div>
  )
}
