import { Button } from '@/components/motion/button/base'
import { useToday } from '../../../../data/useToday'
import { haptics } from '../../../core/haptics'
import { startOfDay } from '../../../core/util'
import { inRange } from '../../../data/food'
import { dietBalanceOn, yesterdayFoodDay } from '../../../data/dietBalance'
import { waterOn } from '../../../data/water'
import { useHealthUi } from '../../HealthUi'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { useVersion } from '../../kit/useVersion'

export function NutritionCard() {
  useVersion()
  const today = useToday()
  const { openSheet } = useHealthUi()
  const meals = inRange(startOfDay(today).getTime(), Date.now())
  const waterLogged = waterOn(today) > 0
  const loggedMarkers = [
    ...meals.map((meal, index) => ({ label: `Food log ${index + 1}: ${meal.name}`, color: 'var(--h-nutrition)' })),
    ...(waterLogged ? [{ label: 'Water logged today (daily total)', color: 'var(--h-water)' }] : []),
  ]
  const borderMarkers = loggedMarkers.map((marker, index) => ({
    ...marker,
    position: 20 + 60 * (index + 1) / (loggedMarkers.length + 1),
  }))
  const balance = dietBalanceOn(yesterdayFoodDay(today))
  const color = balance.score === null ? 'var(--ink-2)' : balance.status === 'Balanced' ? 'var(--h-activity)' : 'var(--h-nutrition)'

  return (
    <Button variant="ghost"
      aria-label={`Diet: yesterday ${balance.score === null ? 'not scored' : `${balance.score}%`}, ${balance.status}. ${meals.length} food ${meals.length === 1 ? 'log' : 'logs'} today. ${waterLogged ? 'Water logged today.' : 'No water logged today.'} Review diet balance and food log.`}
      onClick={() => { haptics.select(); openSheet('food', { dietBalance: true }) }}
      className="ai-scope h-auto w-full min-w-0 flex-col gap-1 rounded-3xl p-1 text-text-primary hover:bg-transparent focus-visible:ring-2 focus-visible:ring-border-focus-ring">
      <span aria-hidden="true" className="block w-full">
        <ReferenceGauge value={balance.score ?? 0} color={color} label="Diet" status={balance.status} compact wide missing={balance.score === null}
          valueCaption="Yesterday" borderMarkers={borderMarkers}
          count={meals.length} caption={meals.length === 1 ? 'Log today' : 'Logs today'} />
      </span>
    </Button>
  )
}
