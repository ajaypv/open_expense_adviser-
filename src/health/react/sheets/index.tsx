/**
 * Draws the sheet that `openSheet(...)` asked for. Each sheet is its own file, fetched when first opened, and receives `onClose` and
 * the props it was opened with. To add a sheet: add its id to `SheetId` in HealthUi.tsx, create `XSheet.tsx` here with a default export, and add it below.
 */
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { useHealthUi, type SheetId, type SheetProps } from '../HealthUi'

export interface SheetViewProps {
  onClose: () => void
  props: SheetProps
}

const REGISTRY: Record<SheetId, LazyExoticComponent<ComponentType<SheetViewProps>>> = {
  add: lazy(() => import('./AddSheet')),
  chat: lazy(() => import('./ChatSheet')),
  copy: lazy(() => import('./CopySheet')),
  food: lazy(() => import('./FoodSheet')),
  meal: lazy(() => import('./MealSheet')),
  records: lazy(() => import('./RecordsSheet')),
  places: lazy(() => import('./PlacesSheet')),
  body: lazy(() => import('./BodySheet')),
  breathing: lazy(() => import('./BreathingSheet')),
  info: lazy(() => import('./InfoSheet')),
  water: lazy(() => import('./WaterSheet')),
  goals: lazy(() => import('./GoalsSheet')),
  walk: lazy(() => import('./WalkSheet')),
  scan: lazy(() => import('./ScanSheet')),
  weight: lazy(() => import('./WeightSheet')),
  quotes: lazy(() => import('./QuotesSheet')),
  fitness: lazy(() => import('./FitnessSheet')),
}

export function HealthSheetHost() {
  const { sheet, closeSheet } = useHealthUi()
  if (!sheet) return null
  const View = REGISTRY[sheet.id]
  return (
    <Suspense fallback={null}>
      <View key={sheet.id} onClose={closeSheet} props={sheet.props} />
    </Suspense>
  )
}
