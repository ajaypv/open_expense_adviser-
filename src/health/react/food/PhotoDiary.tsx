import * as Food from '../../data/food'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../core/haptics'
import { usePhoto } from '../usePhoto'

const MAX = 12

function Shot({ meal, onOpen }: { meal: Food.FoodEntry; onOpen: (id: string) => void }) {
  const src = usePhoto(meal.photo)
  const day = new Date(meal.at).toLocaleDateString([], { day: 'numeric', month: 'short' })
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={`Photo of ${meal.name}, ${day}`}
      onClick={() => {
        haptics.select()
        onOpen(meal.id)
      }}
      className="relative size-24 shrink-0 snap-start overflow-hidden rounded-2xl border border-border-button-default bg-background-secondary-default p-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      {src && <img src={src} alt="" className="size-full object-cover" />}
      <span className="absolute start-2 bottom-2 rounded-full bg-background-primary-default/90 px-2 py-1 text-start text-caption-2-medium text-text-primary">{day}</span>
    </Button>
  )
}

/** A row of the pictures of recent meals, newest first, to scroll sideways; tap one to open its meal. Nothing is drawn without pictures. */
export function PhotoDiary({ onOpen }: { onOpen: (id: string) => void }) {
  const shots = Food.foodEntries()
    .filter((e) => e.photo)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX)
  if (!shots.length) return null
  return (
    <div role="list" aria-label="Photos of your meals" className="flex snap-x gap-2 overflow-x-auto pb-1">
      {shots.map((m) => (
        <div role="listitem" key={m.id} className="shrink-0">
          <Shot meal={m} onOpen={onOpen} />
        </div>
      ))}
    </div>
  )
}
