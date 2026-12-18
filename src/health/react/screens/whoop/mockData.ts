export type ScoreId = 'sleep' | 'recovery' | 'strain'
export type MetricId = 'hrv' | 'restingHeartRate' | 'respiratoryRate' | 'spo2' | 'skinTemperature' | 'steps' | 'calories'

export interface MockSleepWindow {
  bedtime: number
  wakeTime: number
}

export interface MockSleepSession extends MockSleepWindow {
  asleepMinutes: number
  deepMinutes: number
  remMinutes: number
  latency: number
  wakeEvents: number
  highStressPercent: number
  stageSamples: number[]
  heartRateSamples: number[]
}

interface MockActivity {
  id: string
  kind: 'sleep' | 'workout'
  title: string
  time: string
  startMinute: number
  endMinute: number
  strain?: number
  duration: string
  summary: string
}

interface MockPlanItem {
  id: string
  title: string
  detail: string
  done: boolean
}

export interface WhoopMockDay {
  id: string
  daysAgo: number
  scores: Record<ScoreId, number>
  sleep: { duration: string; need: string; needMinutes: number; efficiency: number; consistency: number; deep: string; rem: string; session: MockSleepSession }
  recovery: { label: string; description: string }
  strain: { label: string; target: string }
  healthspan: { age: number; pace: number }
  stress: { value: number; label: string; hours: string[]; values: number[] }
  metrics: Record<MetricId, number>
  activities: MockActivity[]
  plan: MockPlanItem[]
  coach: string
}

export const SCORE_INFO: Record<ScoreId, { title: string; max: number; color: string }> = {
  sleep: { title: 'Sleep', max: 100, color: 'var(--chart-1)' },
  recovery: { title: 'Recovery', max: 100, color: 'var(--chart-2)' },
  strain: { title: 'Strain', max: 21, color: 'var(--chart-3)' },
}

export const DASHBOARD_METRICS: { id: MetricId; title: string; unit: string; usual: string; description: string }[] = [
  { id: 'hrv', title: 'Heart rate variability', unit: 'ms', usual: '55-75 ms', description: 'A fictional overnight HRV reading, shown beside a fictional personal baseline.' },
  { id: 'restingHeartRate', title: 'Resting heart rate', unit: 'bpm', usual: '49-57 bpm', description: 'A fictional resting heart rate. This demo does not read a watch or Health Connect.' },
  { id: 'respiratoryRate', title: 'Respiratory rate', unit: 'br/min', usual: '14.0-15.5 br/min', description: 'A fictional overnight breathing rate. The sample usual range is not a clinical reference.' },
  { id: 'spo2', title: 'Blood oxygen', unit: '%', usual: '96-99%', description: 'A fictional oxygen saturation reading, not a medical assessment.' },
  { id: 'skinTemperature', title: 'Skin temperature', unit: '\u00b0C', usual: '-0.3 to +0.3 \u00b0C', description: 'A fictional difference from a personal temperature baseline, not a body temperature.' },
  { id: 'steps', title: 'Steps', unit: 'steps', usual: '8,000 daily goal', description: 'A fictional daily step total. It does not contribute to your real step goal.' },
  { id: 'calories', title: 'Calories', unit: 'kcal', usual: '2,200-2,600 kcal', description: 'Fictional total energy expenditure, not a meal log or a recommended food intake.' },
]

export const WHOOP_MOCK_DAYS: WhoopMockDay[] = [
  {
    id: 'today', daysAgo: 0,
    scores: { sleep: 86, recovery: 78, strain: 12.4 },
    sleep: {
      duration: '7h 42m', need: '8h 57m', needMinutes: 537, efficiency: 94, consistency: 88, deep: '1h 34m', rem: '1h 51m',
      session: { bedtime: 1386, wakeTime: 438, asleepMinutes: 462, deepMinutes: 94, remMinutes: 111, latency: 8, wakeEvents: 3, highStressPercent: 0.4,
        stageSamples: [3, 1, 0, 0, 1, 2, 1, 0, 1, 2, 2, 1, 3, 1, 2, 3],
        heartRateSamples: [64, 59, 53, 50, 54, 60, 55, 49, 53, 58, 61, 54, 65, 56, 60, 68] },
    },
    recovery: { label: 'Recovered', description: 'The sample profile is well recovered after a consistent night. This is demo copy, not guidance based on your health.' },
    strain: { label: 'Moderate', target: '12.0-15.0' },
    healthspan: { age: 31.2, pace: 0.9 },
    stress: { value: 1.3, label: 'Medium', hours: ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00'], values: [0.3, 0.2, 0.4, 1.8, 1.1, 2.2, 1.3] },
    metrics: { hrv: 68, restingHeartRate: 52, respiratoryRate: 14.7, spo2: 98, skinTemperature: 0.2, steps: 10243, calories: 2370 },
    activities: [
      { id: 'sleep', kind: 'sleep', title: 'Sleep', time: '11:06 pm - 7:18 am', startMinute: 1386, endMinute: 438, duration: '7h 42m asleep', summary: '86% sleep performance' },
      { id: 'run', kind: 'workout', title: 'Running', time: '8:10 am - 8:52 am', startMinute: 490, endMinute: 532, strain: 9.8, duration: '42 minutes', summary: '9.8 activity strain' },
      { id: 'strength', kind: 'workout', title: 'Strength training', time: '12:20 pm - 12:55 pm', startMinute: 740, endMinute: 775, strain: 6.4, duration: '35 minutes', summary: '6.4 activity strain' },
    ],
    plan: [
      { id: 'movement', title: 'Move with intention', detail: 'Sample strain target: 12.0-15.0', done: true },
      { id: 'routine', title: 'Make time to unwind', detail: 'Sample evening routine: 20 minutes away from screens', done: false },
      { id: 'bedtime', title: 'Keep a consistent bedtime', detail: 'Sample sleep planner: in bed by 10:15 pm', done: false },
    ],
    coach: 'A strong recovery and a consistent night set the tone in this sample day. Explore the dials to see how the mock metrics fit together.',
  },
  {
    id: 'yesterday', daysAgo: 1,
    scores: { sleep: 73, recovery: 54, strain: 15.8 },
    sleep: {
      duration: '6h 38m', need: '9h 05m', needMinutes: 545, efficiency: 89, consistency: 71, deep: '1h 12m', rem: '1h 24m',
      session: { bedtime: 12, wakeTime: 459, asleepMinutes: 398, deepMinutes: 72, remMinutes: 84, latency: 12, wakeEvents: 5, highStressPercent: 4.2,
        stageSamples: [3, 1, 0, 1, 2, 3, 1, 0, 1, 2, 3, 1, 2, 1, 3, 3],
        heartRateSamples: [69, 63, 56, 59, 65, 70, 61, 55, 60, 66, 72, 62, 67, 63, 70, 73] },
    },
    recovery: { label: 'Holding steady', description: 'The sample profile has a lower recovery after a shorter night. These numbers are fictional and do not describe your condition.' },
    strain: { label: 'High', target: '10.0-13.0' },
    healthspan: { age: 31.3, pace: 1.0 },
    stress: { value: 1.8, label: 'Medium', hours: ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00'], values: [0.5, 0.4, 0.6, 1.5, 2.4, 2.1, 1.8] },
    metrics: { hrv: 57, restingHeartRate: 56, respiratoryRate: 15.1, spo2: 97, skinTemperature: 0.1, steps: 12810, calories: 2590 },
    activities: [
      { id: 'sleep', kind: 'sleep', title: 'Sleep', time: '12:12 am - 7:39 am', startMinute: 12, endMinute: 459, duration: '6h 38m asleep', summary: '73% sleep performance' },
      { id: 'cycling', kind: 'workout', title: 'Cycling', time: '5:10 pm - 6:20 pm', startMinute: 1030, endMinute: 1100, strain: 14.1, duration: '1h 10m', summary: '14.1 activity strain' },
    ],
    plan: [
      { id: 'movement', title: 'Move with intention', detail: 'Sample strain target: 10.0-13.0', done: true },
      { id: 'routine', title: 'Make time to unwind', detail: 'Sample evening routine: a quiet walk', done: true },
      { id: 'bedtime', title: 'Keep a consistent bedtime', detail: 'Sample sleep planner: in bed by 10:30 pm', done: false },
    ],
    coach: 'This sample contrasts a shorter night with a harder training day. No recommendations here are generated from your personal data.',
  },
  {
    id: 'two-days-ago', daysAgo: 2,
    scores: { sleep: 92, recovery: 88, strain: 8.6 },
    sleep: {
      duration: '8h 16m', need: '8h 59m', needMinutes: 539, efficiency: 96, consistency: 93, deep: '1h 48m', rem: '2h 02m',
      session: { bedtime: 1355, wakeTime: 432, asleepMinutes: 496, deepMinutes: 108, remMinutes: 122, latency: 6, wakeEvents: 2, highStressPercent: 0.2,
        stageSamples: [3, 1, 0, 0, 1, 2, 1, 0, 0, 1, 2, 2, 1, 0, 2, 3],
        heartRateSamples: [61, 55, 49, 47, 51, 57, 52, 48, 46, 51, 57, 59, 52, 48, 58, 64] },
    },
    recovery: { label: 'Recovered', description: 'The sample profile has a longer night and a lighter day. This is a fictional example, not a health assessment.' },
    strain: { label: 'Light', target: '13.0-16.0' },
    healthspan: { age: 31.2, pace: 0.9 },
    stress: { value: 0.7, label: 'Low', hours: ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00'], values: [0.2, 0.2, 0.3, 0.8, 1.1, 0.9, 0.7] },
    metrics: { hrv: 74, restingHeartRate: 50, respiratoryRate: 14.4, spo2: 98, skinTemperature: -0.1, steps: 7820, calories: 2210 },
    activities: [
      { id: 'sleep', kind: 'sleep', title: 'Sleep', time: '10:35 pm - 7:12 am', startMinute: 1355, endMinute: 432, duration: '8h 16m asleep', summary: '92% sleep performance' },
      { id: 'walk', kind: 'workout', title: 'Walking', time: '4:00 pm - 4:48 pm', startMinute: 960, endMinute: 1008, strain: 5.2, duration: '48 minutes', summary: '5.2 activity strain' },
    ],
    plan: [
      { id: 'movement', title: 'Move with intention', detail: 'Sample strain target: 13.0-16.0', done: false },
      { id: 'routine', title: 'Make time to unwind', detail: 'Sample evening routine: gentle stretching', done: true },
      { id: 'bedtime', title: 'Keep a consistent bedtime', detail: 'Sample sleep planner: in bed by 10:00 pm', done: true },
    ],
    coach: 'A lighter day follows a longer night in this mock profile. Change the day to compare the complete sample dashboard.',
  },
]
