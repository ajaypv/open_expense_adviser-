import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import type { FoodEntry } from '../../data/food'
import { HealthIcon } from '../../ui/HealthIcon'
import { usePhoto } from '../usePhoto'

/** The picture of a meal in a list, round, or the icon of how it was added when it has no picture. */
export function MealThumb({ meal, className }: { meal: Pick<FoodEntry, 'photo' | 'source'>; className?: string }) {
  const src = usePhoto(meal.photo)
  return (
    <Avatar aria-hidden="true" className={cn('size-10 shrink-0 bg-surface-2 text-ink', className)}>
      {src && <AvatarImage src={src} alt="" className="object-cover" />}
      <AvatarFallback className="bg-surface-2 text-ink">
        <HealthIcon name={meal.source === 'photo' ? 'camera' : meal.source === 'search' ? 'search' : meal.source === 'chat' ? 'chat' : 'food'} size={18} />
      </AvatarFallback>
    </Avatar>
  )
}
