/**
 * Cal AI–style meal detail view matching the user's reference screenshot:
 * full-width top photo (with Back, Nutrition title, Close), rounded sheet body,
 * slot badge + servings stepper (- 1 +), 2x2 editable macro cards, Health score bar,
 * and Fix Results / Done split footer. Falls back to the full EntryForm on "Fix Results".
 */
import { useState } from 'react'
import {
  RiArrowLeftLine,
  RiCameraLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiDropLine,
  RiFireLine,
  RiHeartLine,
  RiLeafLine,
  RiPencilLine,
  RiSparklingLine,
  RiSubtractLine,
  RiAddLine,
  RiRestaurantLine,
  RiTimeLine,
} from '@remixicon/react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { r0 } from '../../core/util'
import * as Food from '../../data/food'
import { newPhotoId, savePhoto } from '../../data/foodPhotos'
import { photoToJpeg } from '../../data/gemini'
import { evaluateMealTiming } from '../../data/mealTiming'
import { useBackClose } from '../../../ui/backStack'
import { usePhoto } from '../usePhoto'

type MetricKey = 'kcal' | 'carbs' | 'protein' | 'fat'

function slotOf(at: number) {
  const h = new Date(at).getHours()
  if (h < 11) return 'Breakfast'
  if (h < 16) return 'Lunch'
  if (h < 19) return 'Snack'
  return 'Dinner'
}

/** Simple 1-10 estimate from protein density, fiber, and ultra-processed flag. */
function mealHealthScore(entry: { kcal: number; protein: number; fiber?: number; addedSugar?: number; ultraProcessed?: boolean }) {
  let score = 6
  if (entry.kcal > 0) {
    const proteinShare = (entry.protein * 4) / entry.kcal
    if (proteinShare >= 0.25) score += 2
    else if (proteinShare >= 0.15) score += 1
  }
  if ((entry.fiber ?? 0) >= 6) score += 1
  if ((entry.addedSugar ?? 0) > 15) score -= 1
  if (entry.ultraProcessed) score -= 2
  return Math.max(2, Math.min(10, score))
}

export function MealDetailView({
  entry,
  onClose,
  onEditFull,
  onDeleted,
}: {
  entry: Food.FoodEntry
  onClose: () => void
  onEditFull: () => void
  onDeleted: () => void
}) {
  const reduce = useReducedMotion() ?? false
  const photoUrl = usePhoto(entry.photo, 'full')
  const [servings, setServings] = useState(1)
  const [vals, setVals] = useState({
    kcal: Math.round(entry.kcal),
    protein: Math.round(entry.protein),
    carbs: Math.round(entry.carbs),
    fat: Math.round(entry.fat),
  })
  const [editing, setEditing] = useState<MetricKey | null>(null)
  const [draft, setDraft] = useState('')

  useBackClose(true, onClose)

  const scaled = {
    kcal: Math.round(vals.kcal * servings),
    protein: Math.round(vals.protein * servings),
    carbs: Math.round(vals.carbs * servings),
    fat: Math.round(vals.fat * servings),
  }

  const score = mealHealthScore({ ...entry, kcal: scaled.kcal, protein: scaled.protein })
  const scoreColor = score >= 7 ? 'var(--health-recovery, #2E947F)' : score >= 5 ? 'var(--h-nutrition, #E07A2E)' : 'var(--danger, #EF4444)'
  const timing = evaluateMealTiming(entry.at)
  const timingColor = timing.status === 'optimal' ? 'var(--health-recovery, #2E947F)' : 'var(--h-nutrition, #E07A2E)'

  const pickPhoto = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const packed = await photoToJpeg(file)
      const pid = newPhotoId()
      void savePhoto(pid, packed.dataUrl)
      Food.updateFood(entry.id, { photo: pid })
      haptics.success()
      requestRefresh()
      toast('Photo updated')
    } catch {
      toast('Could not read that picture')
    }
  }

  const startEdit = (key: MetricKey) => {
    haptics.tap()
    setEditing(key)
    setDraft(String(vals[key]))
  }

  const commitEdit = () => {
    if (!editing) return
    const n = Number(draft)
    if (Number.isFinite(n) && n >= 0) {
      setVals((prev) => ({ ...prev, [editing]: Math.round(n) }))
    }
    setEditing(null)
  }

  const saveAndClose = () => {
    const changed =
      scaled.kcal !== Math.round(entry.kcal) ||
      scaled.protein !== Math.round(entry.protein) ||
      scaled.carbs !== Math.round(entry.carbs) ||
      scaled.fat !== Math.round(entry.fat)
    if (changed) {
      Food.updateFood(entry.id, scaled)
      haptics.success()
      requestRefresh()
      toast('Meal updated')
    }
    onClose()
  }

  const handleDelete = () => {
    const { id: gone, ...rest } = entry
    Food.removeFood(gone)
    requestRefresh()
    toast(`Deleted ${entry.name}`, {
      label: 'Undo',
      run: () => {
        Food.addFood(rest)
        requestRefresh()
      },
    })
    onDeleted()
  }

  const metrics: { key: MetricKey; label: string; value: string; color: string; Icon: typeof RiFireLine }[] = [
    { key: 'kcal', label: 'Calories', value: `${r0(scaled.kcal)}`, color: 'var(--h-nutrition, #E07A2E)', Icon: RiFireLine },
    { key: 'carbs', label: 'Carbs', value: `${r0(scaled.carbs)}g`, color: 'var(--health-strain, #2168C1)', Icon: RiLeafLine },
    { key: 'protein', label: 'Protein', value: `${r0(scaled.protein)}g`, color: 'var(--health-sleep, #A75D33)', Icon: RiRestaurantLine },
    { key: 'fat', label: 'Fats', value: `${r0(scaled.fat)}g`, color: 'var(--h-water, #0B7EC8)', Icon: RiDropLine },
  ]

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${entry.name} nutrition`}
      initial={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
      animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
      transition={{ duration: reduce ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="health-overview ai-scope fixed inset-0 z-50 flex h-dvh w-full flex-col bg-bg text-ink"
    >
      {/* Top photo hero */}
      <div className="relative h-[38%] min-h-56 w-full shrink-0 overflow-hidden bg-surface">
        {photoUrl ? (
          <img src={photoUrl} alt={entry.name} className="size-full object-cover" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-background-secondary-default px-4 text-center">
            <span className="tabular-nums text-display-1-bold font-bold leading-none" style={{ color: 'var(--h-nutrition, #E07A2E)' }}>
              {r0(scaled.kcal)}
            </span>
            <span className="text-caption-1-medium uppercase tracking-widest text-text-secondary">kcal</span>
            <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink shadow-sm">
              <RiCameraLine aria-hidden="true" className="size-3.5" />
              Add photo
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickPhoto(e.currentTarget)} />
            </label>
          </div>
        )}

        {/* Scrim gradient */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent" />

        {/* Overlay header */}
        <header className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button
            type="button"
            aria-label="Back"
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition active:scale-95"
          >
            <RiArrowLeftLine aria-hidden="true" className="size-5" />
          </button>
          <span className="text-body-semibold font-bold text-white drop-shadow">Nutrition</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Delete meal"
              onClick={handleDelete}
              className="flex size-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition active:scale-95"
            >
              <RiDeleteBinLine aria-hidden="true" className="size-4.5" />
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex size-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition active:scale-95"
            >
              <RiCloseLine aria-hidden="true" className="size-5" />
            </button>
          </div>
        </header>
      </div>

      {/* Rounded overlapping body */}
      <div className="relative -mt-6 flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-line bg-bg px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
          {/* Slot badge + name + servings stepper */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Badge variant="secondary" className="mb-1.5 text-[11px] font-semibold">
                {slotOf(entry.at)}
              </Badge>
              <h1 className="truncate text-title-2-bold font-bold text-text-primary">{entry.name}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface p-1">
              <button
                type="button"
                aria-label="Decrease servings"
                disabled={servings <= 0.5}
                onClick={() => { haptics.tap(); setServings((s) => Math.max(0.5, +(s - 0.5).toFixed(1))) }}
                className="flex size-8 items-center justify-center rounded-full text-text-primary transition active:scale-90 disabled:opacity-40"
              >
                <RiSubtractLine className="size-4" />
              </button>
              <span className="tabular-nums min-w-7 text-center text-body-2-semibold font-bold text-text-primary">
                {servings}
              </span>
              <button
                type="button"
                aria-label="Increase servings"
                onClick={() => { haptics.tap(); setServings((s) => Math.min(10, +(s + 0.5).toFixed(1))) }}
                className="flex size-8 items-center justify-center rounded-full text-text-primary transition active:scale-90"
              >
                <RiAddLine className="size-4" />
              </button>
            </div>
          </div>

          {/* 2x2 Editable macro cards */}
          <div className="grid grid-cols-2 gap-2.5">
            {metrics.map(({ key, label, value, color, Icon }) => (
              <Card key={key} className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
                <CardContent className="flex items-center justify-between gap-2 px-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background-secondary-default"
                      style={{ color }}
                    >
                      <Icon className="size-4.5" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <span className="block text-[11px] text-text-secondary">{label}</span>
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                        {value}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Edit ${label}`}
                    onClick={() => startEdit(key)}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-text-secondary transition hover:bg-background-secondary-default"
                  >
                    <RiPencilLine className="size-3.5" />
                  </button>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Inline quick edit bar */}
          <AnimatePresence>
            {editing && (
              <motion.form
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                onSubmit={(e) => { e.preventDefault(); commitEdit() }}
                className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2.5"
              >
                <span className="pl-1 text-xs font-semibold capitalize text-text-secondary">{editing}</span>
                <Input
                  type="number"
                  inputMode="decimal"
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="tabular-nums h-9 flex-1 rounded-xl"
                />
                <Button type="submit" variant="primary" size="sm" className="h-9 rounded-xl px-3">
                  Set
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)} className="h-9 rounded-xl px-2">
                  Cancel
                </Button>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Health score bar */}
          <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5">
            <CardContent className="flex items-center gap-3 px-4">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default"
                style={{ color: 'var(--h-water, #0B7EC8)' }}
              >
                <RiHeartLine className="size-5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-body-2-semibold text-text-primary">Health score</span>
                  <span className="tabular-nums text-body-2-semibold font-bold" style={{ color: scoreColor }}>
                    {score}/10
                  </span>
                </div>
                <Progress
                  value={score * 10}
                  aria-label={`Meal health score: ${score} out of 10`}
                  className="hatched-progress h-2.5 rounded-md [&>[data-slot=progress-indicator]]:rounded-md [&>[data-slot=progress-indicator]]:bg-current"
                  style={{ color: scoreColor }}
                />
              </div>
            </CardContent>
          </Card>

          {/* Meal timing & physiological effect */}
          <Card
            className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5"
            style={
              timing.status !== 'optimal'
                ? { borderColor: `color-mix(in srgb, ${timingColor} 40%, transparent)` }
                : undefined
            }
          >
            <CardContent className="flex items-start gap-3 px-4">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default"
                style={{ color: timingColor }}
              >
                <RiTimeLine className="size-5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body-2-semibold text-text-primary">
                    Eaten {timing.timeLabel}
                  </span>
                  <Badge
                    variant="secondary"
                    className="text-[10.5px] font-bold"
                    style={{
                      color: timingColor,
                      backgroundColor: `color-mix(in srgb, ${timingColor} 14%, transparent)`,
                    }}
                  >
                    {timing.statusLabel} · Ideal {timing.window.rangeLabel}
                  </Badge>
                </div>
                <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                  {timing.explanation}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom split actions */}
        <div className="mx-auto mt-6 grid w-full max-w-lg grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onEditFull} className="h-12 rounded-full font-bold">
            <RiSparklingLine data-icon="inline-start" aria-hidden="true" />
            Fix Results
          </Button>
          <Button variant="primary" onClick={saveAndClose} className="h-12 rounded-full font-bold">
            Done
          </Button>
        </div>
      </div>
    </motion.div>
  )
}
