import { cn } from '@/lib/utils'
import { mealOf, type FoodEntry } from '../../data/food'
import { foodEmoji } from '../../data/foodEmoji'
import { usePhoto } from '../usePhoto'

/** A soft colour for each part of the day, behind the picture of a meal that has no photo. */
export const MEAL_TINT = { Breakfast: '#f59e0b', Lunch: '#22a06b', Snack: '#e5534b', Dinner: '#6366f1' } as const

/**
 * The picture of a meal in a list: its photo, rounded square, or, with no photo, a tile tinted for the part of the day with a picture that goes with
 * what it is called (a dosa, a biryani, a chai), and a plate for a name it does not know.
 */
export function MealThumb({ meal, className }: { meal: Pick<FoodEntry, 'photo' | 'name' | 'at'>; className?: string }) {
  const src = usePhoto(meal.photo)
  const tint = MEAL_TINT[mealOf(meal.at)]
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-[1.75rem] leading-none', className)}
      style={src ? undefined : { background: `color-mix(in oklab, ${tint} 16%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${tint} 28%, transparent)` }}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : foodEmoji(meal.name, meal.at)}
    </span>
  )
}
