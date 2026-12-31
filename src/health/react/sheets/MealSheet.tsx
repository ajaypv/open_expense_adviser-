/**
 * A meal, to look over and save or change. Three ways in:
 *  - `openSheet('meal', { estimate })`: the ingredients of an estimate, each with an amount to change; nothing is saved until Save meal;
 *  - `openSheet('meal', { id })`: a meal already in the log, to change its name, numbers, day and time, or to delete;
 *  - `openSheet('meal')`: a new meal typed in.
 * A meal in the log also shows its picture, with a way to add, change or remove it. With `from: 'food'` it goes back to the food page when it is done.
 */
import { useReducer, useState } from 'react'
import { CameraIcon, ImagesIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BTN } from '@/lib/look'
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import * as Food from '../../data/food'
import { newPhotoId, savePhoto } from '../../data/foodPhotos'
import { photoToJpeg } from '../../data/gemini'
import type { FoodEstimate } from '../../data/gemini'
import { EntryForm, type EntryValues } from '../food/EntryForm'
import { MealEditor } from '../food/MealEditor'
import { MealDetailView } from './MealDetailView'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { usePhoto } from '../usePhoto'
import { HButton, HEmpty, HSheet } from '../ui'
import type { SheetViewProps } from './index'

/** The picture of a logged meal, large, with buttons to take another, choose one from the gallery or a screenshot, or take it off. */
function MealPhoto({ id, photo, onChange }: { id: string; photo?: string; onChange: () => void }) {
  const src = usePhoto(photo, 'full')
  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const packed = await photoToJpeg(file)
      const pid = newPhotoId()
      void savePhoto(pid, packed.dataUrl)
      Food.updateFood(id, { photo: pid })
      haptics.success()
      requestRefresh()
      onChange()
    } catch {
      toast('Could not read that picture')
    }
  }
  const tile = 'flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-surface-2 px-4 font-semibold text-ink active:opacity-80 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink'
  return (
    <section aria-label="Photo" className="flex flex-col gap-2">
      {src && <img src={src} alt="Photo of this meal" className="max-h-72 w-full rounded-2xl object-cover" />}
      <div className="flex flex-wrap gap-2">
        <label className={tile}>
          <CameraIcon aria-hidden="true" className="size-4" />
          {src ? 'Retake' : 'Take photo'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void pick(e.currentTarget)} />
        </label>
        <label className={tile}>
          <ImagesIcon aria-hidden="true" className="size-4" />
          Choose photo
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.currentTarget)} />
        </label>
        {src && (
          <Button
            type="button"
            variant="secondary"
            className={BTN}
            onClick={() => {
              haptics.tap()
              Food.updateFood(id, { photo: undefined })
              requestRefresh()
              onChange()
            }}
          >
            <Trash2Icon aria-hidden="true" />
            Remove photo
          </Button>
        )}
      </div>
    </section>
  )
}

export default function MealSheet({ onClose, props }: SheetViewProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [editingFull, setEditingFull] = useState(false)
  const { openSheet } = useHealthUi()
  const now = useToday()
  useHealth()
  const estimate = props.estimate as FoodEstimate | undefined
  const id = typeof props.id === 'string' ? props.id : undefined
  const entry = id ? Food.foodEntries().find((e) => e.id === id) : undefined
  const back = props.from === 'food'
  const foodProps = props.dietBalance === true ? { dietBalance: true } : undefined
  const done = () => {
    if (back) openSheet('food', foodProps)
    else onClose()
  }

  const title = estimate ? 'Check the meal' : id ? 'Edit meal' : 'Add a meal'

  function save(v: EntryValues) {
    if (entry) Food.updateFood(entry.id, { name: v.name, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, fiber: v.fiber, addedSugar: v.addedSugar, ultraProcessed: v.ultraProcessed, at: v.at ?? entry.at })
    else Food.addFood({ at: v.at ?? Date.now(), name: v.name, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, fiber: v.fiber, addedSugar: v.addedSugar, ultraProcessed: v.ultraProcessed, source: 'manual' })
    haptics.success()
    requestRefresh()
    toast(entry ? 'Meal changed' : 'Added to your food log')
    done()
  }

  if (entry && !estimate && !editingFull) {
    return (
      <MealDetailView
        entry={entry}
        onClose={done}
        onEditFull={() => setEditingFull(true)}
        onDeleted={done}
      />
    )
  }

  return (
    <HSheet open onClose={back ? () => openSheet('food', foodProps) : onClose} title={title}>
      {estimate ? (
        <MealEditor
          estimate={estimate}
          photo={typeof props.photo === 'string' ? props.photo : undefined}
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
          initial={entry ? { name: entry.name, kcal: entry.kcal, protein: entry.protein, carbs: entry.carbs, fat: entry.fat, fiber: entry.fiber, addedSugar: entry.addedSugar, ultraProcessed: entry.ultraProcessed, at: entry.at } : { at: now.getTime() }}
          withTime
          idPrefix="edit"
          submitLabel={entry ? 'Save changes' : 'Add to my food log'}
          onSubmit={save}
          top={entry ? <MealPhoto id={entry.id} photo={entry.photo} onChange={redraw} /> : undefined}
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
