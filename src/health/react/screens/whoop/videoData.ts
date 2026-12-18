import type { WhoopMockDay } from './mockData'

export type DetailView = 'recovery' | 'strain' | 'stress'
export const stressZones = [
  { id: 'low', label: 'Low', color: 'var(--axis)' },
  { id: 'medium', label: 'Medium', color: 'var(--h-activity)' },
  { id: 'high', label: 'High', color: 'var(--h-sleep)' },
] as const

export function referenceWeek(day: WhoopMockDay, days: readonly WhoopMockDay[], today: Date) {
  const seed = [61, 91, 62, 53, 67, 25, 45]
  return Array.from({ length: 7 }, (_, index) => {
    const daysAgo = day.daysAgo + 6 - index
    const fixture = days.find((item) => item.daysAgo === daysAgo)
    const seedIndex = (seed.length - 1 - daysAgo % seed.length + seed.length) % seed.length
    const date = new Date(today)
    date.setDate(date.getDate() - daysAgo)
    return {
      label: `${new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date)} ${date.getDate()}`,
      recovery: fixture?.scores.recovery ?? seed[seedIndex],
      hrv: fixture?.metrics.hrv ?? [59, 72, 61, 56, 68, 51, 57][seedIndex],
      respiratory: fixture?.metrics.respiratoryRate ?? [14.2, 14.8, 14.1, 13.9, 14.2, 13.8, 13.9][seedIndex],
      sleep: fixture?.scores.sleep ?? [85, 69, 64, 80, 71, 91, 79][seedIndex],
      strain: fixture?.scores.strain ?? [9.1, 15.2, 8.4, 13.9, 12.2, 6.8, 11.4][seedIndex],
    }
  })
}

export function referenceStress(day: WhoopMockDay) {
  const activityWindows = day.activities.filter((activity) => activity.kind === 'workout')
  const samples = Array.from({ length: 96 }, (_, index) => {
    const minute = index * 15
    const { bedtime, wakeTime } = day.sleep.session
    const sleeping = bedtime < wakeTime ? minute >= bedtime && minute < wakeTime : minute < wakeTime || minute >= bedtime
    const activity = !sleeping && activityWindows.some((window) => window.startMinute < window.endMinute
      ? minute >= window.startMinute && minute < window.endMinute
      : minute >= window.startMinute || minute < window.endMinute)
    const wave = Math.abs(Math.sin(index * 1.73 + 0.8) * Math.cos(index * 0.37 - 0.5))
    const value = sleeping ? 0.18 + wave * 0.55 : Math.min(3, 0.35 + wave * (activity ? 3 : 2.2) * day.stress.value / 1.3)
    return { label: `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`, value, sleeping, activity }
  })
  const groups = [
    { id: 'total', title: 'Total day', description: 'Stress throughout the sample day, including sleep and activities.', samples },
    { id: 'nonactivity', title: 'Non-activity', description: 'Stress outside the sample activity and sleep windows.', samples: samples.filter((sample) => !sample.sleeping && !sample.activity) },
    { id: 'sleep', title: 'Sleep', description: 'Stress during the illustrative sleep windows.', samples: samples.filter((sample) => sample.sleeping) },
  ].map((group) => {
    const minutes = stressZones.map((_, zone) => group.samples.filter((sample) => (sample.value < 1 ? 0 : sample.value < 2 ? 1 : 2) === zone).length * 15)
    return { ...group, minutes, typical: [minutes[0] + minutes[2] * 0.25, minutes[1], minutes[2] * 0.75] }
  })
  const { bedtime, wakeTime } = day.sleep.session
  const sleepWindows = bedtime < wakeTime ? [{ start: bedtime, end: wakeTime }] : [{ start: 0, end: wakeTime }, { start: bedtime, end: 1440 }]
  return { samples, groups, sleepWindows, activityWindows }
}

export function clockDuration(minutes: number) {
  const rounded = Math.round(minutes)
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}
