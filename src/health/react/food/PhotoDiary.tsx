import * as Food from '../../data/food'
import { haptics } from '../../core/haptics'
import { usePhoto } from '../usePhoto'

const MAX = 12

function Shot({ meal, onOpen }: { meal: Food.FoodEntry; onOpen: (id: string) => void }) {
  const src = usePhoto(meal.photo)
  const day = new Date(meal.at).toLocaleDateString([], { day: 'numeric', month: 'short' })
  return (
    <button
      type="button"
      aria-label={`Photo of ${meal.name}, ${day}`}
      onClick={() => {
        haptics.select()
        onOpen(meal.id)
      }}
      className="relative size-24 shrink-0 snap-start overflow-hidden rounded-2xl bg-surface-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:opacity-80"
    >
      {src && <img src={src} alt="" className="size-full object-cover" />}
      <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-1 pt-4 text-left text-xs font-medium text-white">{day}</span>
    </button>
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
    <div role="list" aria-label="Photos of your meals" className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1">
      {shots.map((m) => (
        <div role="listitem" key={m.id} className="shrink-0">
          <Shot meal={m} onOpen={onOpen} />
        </div>
      ))}
    </div>
  )
}
