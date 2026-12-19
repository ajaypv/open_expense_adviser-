/** The names of the health icons, and which one belongs to a measurement or a workout. The pictures are in HealthIcon.tsx. */
import type { HealthDataType } from '@capgo/capacitor-health'

export const ICON_NAMES = [
  'activity', 'bed', 'bike', 'brain', 'camera', 'candy', 'check', 'help', 'copy', 'droplet', 'dumbbell', 'more', 'flame', 'flower',
  'steps', 'gauge', 'heart', 'pulse', 'home', 'mountain', 'pin', 'medal', 'moon', 'walk', 'percent', 'plus', 'refresh', 'ruler', 'scale',
  'search', 'thermo', 'timer', 'trend', 'food', 'meat', 'waves', 'wind', 'close', 'zap', 'battery', 'trash', 'vibrate', 'shield', 'info',
  'briefcase', 'expand', 'sparkles', 'assistant', 'file', 'chat', 'images', 'send', 'chevron', 'scan', 'shrink', 'play',
] as const

export type IconName = (typeof ICON_NAMES)[number]

const METRIC_ICON: Partial<Record<HealthDataType, IconName>> = {
  steps: 'steps', distance: 'walk', distanceCycling: 'bike', flightsClimbed: 'mountain', calories: 'flame', totalCalories: 'zap', mindfulness: 'flower',
  heartRate: 'pulse', restingHeartRate: 'heart', heartRateVariability: 'trend', oxygenSaturation: 'waves', respiratoryRate: 'wind', vo2Max: 'gauge', bloodPressure: 'droplet',
  weight: 'scale', height: 'ruler', bodyFat: 'percent', bodyTemperature: 'thermo', basalBodyTemperature: 'thermo', basalCalories: 'battery', bloodGlucose: 'candy',
  dietaryEnergyConsumed: 'food', dietaryProtein: 'meat', dietaryWater: 'droplet',
}
export const metricIcon = (id: HealthDataType): IconName => METRIC_ICON[id] ?? 'activity'

const WORKOUT_ICON: Record<string, IconName> = {
  running: 'walk', runningTreadmill: 'walk', walking: 'steps', hiking: 'mountain', cycling: 'bike', bikingStationary: 'bike',
  swimming: 'waves', swimmingPool: 'waves', yoga: 'flower', strengthTraining: 'dumbbell', traditionalStrengthTraining: 'dumbbell', weightlifting: 'dumbbell',
  stairClimbing: 'mountain', elliptical: 'activity',
}
export const workoutIcon = (type: string): IconName => WORKOUT_ICON[type] ?? 'medal'
