/**
 * The building blocks the Health screens (Home, Heart, Sleep, Activity, Food, AI) are made of. Import from here, never from the files:
 *
 *   import { MetricCard, SleepInsightCard, SectionHero } from '../kit'
 *
 * Almost everything takes the `AppData` read by `useHealth()` as `data`. A card that is a shortcut to another screen takes `go` (the
 * tab it opens). Cards that draw what the person logged (meals, check-in answers, walking, goals) read it themselves and redraw when
 * `useHealth().version` changes, so a screen does not have to pass it down.
 *
 * Whatever draws a colour also writes the number or word beside it. Charts are inline SVG / CSS, so dark mode and reduced motion follow
 * the app's own tokens.
 */

// Layout helpers shared by every card
export { KitCard, Section, CardGrid, CardHead, Value, Sub, Source, Note, Bullet, Legend, PBar, GoLink, OverlayButton } from './primitives'
export type { KitCardProps } from './primitives'
export { GROUP_SLUG, toneOf, TONE, STAGE_TONE, ZONE_TONE, LEVEL_TONE, STATUS_TONE } from './tones'
export type { Slug, Tone } from './tones'
export { series, splitUnit, hm, n0, hour12, dayName } from './format'
export { Ring, GoalSheet } from './Ring'
export type { RingProps, GoalSheetProps } from './Ring'

// Metric cards, sleep and workout lists
export { MetricCard, LastSleepCard, StageBar, SleepList, WorkoutList, HourlyBars, Bars, BarStrip, AccessNote } from './components'
export type { MetricCardProps, LastSleepCardProps, StageBarProps, SleepListProps, WorkoutListProps, HourlyBarsProps, BarsProps, BarStripProps, AccessNoteProps } from './components'

// Insights: sleep score, recovery, 30-day trends, workouts
export { SleepInsightCard, RecoveryDetail, TrendCards, WorkoutSection } from './insights'
export type { InsightProps } from './insights'

// Detail cards
export { StressCard } from './StressCard'
export type { StressCardProps } from './StressCard'
export { Spo2Card } from './Spo2Card'
export { HealthMonitorCard } from './HealthMonitorCard'
export { SleepNeedCard } from './SleepNeedCard'
export { ImpactsCard } from './ImpactsCard'
export { CheckinCard } from './CheckinCard'
export type { CheckinCardProps } from './CheckinCard'

// Charts
export { Spark } from './Spark'
export type { SparkProps } from './Spark'
export { BarChart } from './BarChart'
export type { BarChartProps } from './BarChart'

// The info "i" button (the sheet it opens is sheets/InfoSheet.tsx)
export { InfoButton } from './InfoButton'
export type { InfoSheetProps } from './InfoButton'

// The top of Heart / Sleep / Activity
export { SectionHero, HeartHero, SleepHero, ActivityHero, BigRingCard, MiniRingCard } from './SectionHero'
export type { SectionHeroProps, BigRingCardProps, MiniRingCardProps } from './SectionHero'

// Nutrition, walking
export { NutritionRing, NutritionRings } from './NutritionRings'
export type { NutritionRingProps, NutritionRingsProps } from './NutritionRings'
export { WalkingCard } from './WalkingCard'

// AI summary and the numbers behind it
export { AiCharts, AiChart, StepsWeekChart, SleepNightsChart } from './AiCharts'
export type { AiChartProps, AiChartsProps } from './AiCharts'
export { AiSummaryCard, AiSummaryPanel, AiSummaryPage } from './AiSummary'
export type { AiSummaryCardProps, AiSummaryPanelProps, AiSummaryPageProps } from './AiSummary'
