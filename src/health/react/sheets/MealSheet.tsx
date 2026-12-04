/**
 * A meal, to look over and save or change. Three ways in:
 *  - `openSheet('meal', { estimate })`: the ingredients of an estimate, each with an amount to change; nothing is saved until Save meal;
 *  - `openSheet('meal', { id })`: a meal already in the log, to change its name, numbers, day and time, or to delete;
 *  - `openSheet('meal')`: a new meal typed in.
 * With `from: 'food'` it goes back to the food page when it is done.
 */
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import * as Food from '../../data/food'
import type { FoodEstimate } from '../../data/gemini'
import { EntryForm, type EntryValues } from '../food/EntryForm'
import { MealEditor } from '../food/MealEditor'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HButton, HEmpty, HSheet } from '../ui'
import type { SheetViewProps } from './index'

export default function MealSheet({ onClose, props }: SheetViewProps) {
  const { openSheet } = useHealthUi()
  const now = useToday()
  useHealth()
  const estimate = props.estimate as FoodEstimate | undefined
  const id = typeof props.id === 'string' ? props.id : undefined
  const entry = id ? Food.foodEntries().find((e) => e.id === id) : undefined
  const back = props.from === 'food'
  const done = () => {
    if (back) openSheet('food')
    else onClose()
  }

  const title = estimate ? 'Check the meal' : id ? 'Edit meal' : 'Add a meal'

  function save(v: EntryValues) {
    if (entry) Food.updateFood(entry.id, { name: v.name, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, at: v.at ?? entry.at })
    else Food.addFood({ at: v.at ?? Date.now(), name: v.name, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, source: 'manual' })
    haptics.success()
    requestRefresh()
    toast(entry ? 'Meal changed' : 'Added to your food log')
    done()
  }

  return (
    <HSheet open onClose={back ? () => openSheet('food') : onClose} title={title}>
      {estimate ? (
        <MealEditor
          estimate={estimate}
          onSaved={() => {
            toast('Added to your food log')
            done()
          }}
          onSkip={done}
        />
      ) : id && !entry ? (
        <HEmpty title="Not in your log" text="That meal is not in the food log any more." action={<HButton tone="soft" onClick={done}>Back</HButton>} />
      ) : (
        <EntryForm
          initial={entry ? { name: entry.name, kcal: entry.kcal, protein: entry.protein, carbs: entry.carbs, fat: entry.fat, at: entry.at } : { at: now.getTime() }}
          withTime
          idPrefix="edit"
          submitLabel={entry ? 'Save changes' : 'Add to my food log'}
          onSubmit={save}
        >
          {entry && (
            <HButton
              tone="soft"
              onClick={() => {
                const { id: gone, ...rest } = entry
                Food.removeFood(gone)
                requestRefresh()
                toast(`Deleted ${entry.name}`, { label: 'Undo', run: () => { Food.addFood(rest); requestRefresh() } })
                done()
              }}
            >
              Delete
            </HButton>
          )}
        </EntryForm>
      )}
    </HSheet>
  )
}
