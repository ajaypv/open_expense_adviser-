/**
 * Pure meal-timing analyzer: evaluates when a meal was eaten against healthy circadian
 * windows and explains in plain language what happens physiologically (energy, digestion,
 * overnight fasting gap, and sleep quality).
 */
export type MealSlotKey = 'breakfast' | 'lunch' | 'snack' | 'dinner'
export type TimingStatus = 'optimal' | 'early' | 'late'

export interface MealWindow {
  slot: MealSlotKey
  label: string
  /** Window in decimal hours (e.g. 7.0 = 7:00 AM, 9.5 = 9:30 AM). */
  startH: number
  endH: number
  rangeLabel: string
  optimalNote: string
  earlyNote: string
  lateNote: string
}

export const MEAL_WINDOWS: Record<MealSlotKey, MealWindow> = {
  breakfast: {
    slot: 'breakfast',
    label: 'Breakfast',
    startH: 7.0,
    endH: 9.5,
    rangeLabel: '7:00 – 9:30 AM',
    optimalNote: 'Great timing — aligns with your morning cortisol rise for steady energy and focus.',
    earlyNote: 'Very early breakfast — keep it light with protein and hydration so digestion stays calm.',
    lateNote: 'Late breakfast — eating closer to midday can compress meal spacing and spike midday hunger.',
  },
  lunch: {
    slot: 'lunch',
    label: 'Lunch',
    startH: 12.0,
    endH: 14.5,
    rangeLabel: '12:00 – 2:30 PM',
    optimalNote: 'Peak insulin sensitivity window — carbs and protein are processed most efficiently now.',
    earlyNote: 'Early lunch — you may get hungry before dinner; a small protein snack around 4:30 PM helps.',
    lateNote: 'Late lunch — may push dinner closer to bedtime and cause an afternoon energy dip.',
  },
  snack: {
    slot: 'snack',
    label: 'Snack',
    startH: 15.5,
    endH: 17.5,
    rangeLabel: '3:30 – 5:30 PM',
    optimalNote: 'Smart afternoon bridge — prevents blood-sugar dips and keeps dinner portions balanced.',
    earlyNote: 'Close to lunch — make sure hunger is physical rather than habit or thirst.',
    lateNote: 'Late snack — close to dinner time; opt for light fruit, nuts, or water.',
  },
  dinner: {
    slot: 'dinner',
    label: 'Dinner',
    startH: 18.5,
    endH: 20.5,
    rangeLabel: '6:30 – 8:30 PM',
    optimalNote: 'Ideal finish — gives 2.5–3+ hrs to digest before sleep, supporting lower RHR and deeper sleep.',
    earlyNote: 'Early dinner — great for a longer overnight fast; sip water or herbal tea if hungry later.',
    lateNote: 'Late dinner — active digestion during sleep can elevate resting HR and reduce deep sleep.',
  },
}

export function slotKeyOf(atMs: number): MealSlotKey {
  const h = new Date(atMs).getHours()
  if (h < 11) return 'breakfast'
  if (h < 15.5) return 'lunch'
  if (h < 18) return 'snack'
  return 'dinner'
}

export interface MealTimingResult {
  slot: MealSlotKey
  window: MealWindow
  status: TimingStatus
  statusLabel: string
  timeLabel: string
  explanation: string
  diffMin: number
}

const clockFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function evaluateMealTiming(atMs: number): MealTimingResult {
  const d = new Date(atMs)
  const hDec = d.getHours() + d.getMinutes() / 60
  const slot = slotKeyOf(atMs)
  const win = MEAL_WINDOWS[slot]
  const timeLabel = clockFmt.format(d)

  if (hDec < win.startH) {
    return {
      slot,
      window: win,
      status: 'early',
      statusLabel: 'Early',
      timeLabel,
      diffMin: Math.round((win.startH - hDec) * 60),
      explanation: win.earlyNote,
    }
  }
  if (hDec > win.endH) {
    return {
      slot,
      window: win,
      status: 'late',
      statusLabel: 'Late',
      timeLabel,
      diffMin: Math.round((hDec - win.endH) * 60),
      explanation: win.lateNote,
    }
  }
  return {
    slot,
    window: win,
    status: 'optimal',
    statusLabel: 'On time',
    timeLabel,
    diffMin: 0,
    explanation: win.optimalNote,
  }
}

export interface DailyTimingSummary {
  eatingWindowHrs: number | null
  overnightFastHrs: number | null
  firstTime: string | null
  lastTime: string | null
  onTimeCount: number
  totalCount: number
  headline: string
  slots: {
    key: MealSlotKey
    label: string
    rangeLabel: string
    actual: MealTimingResult | null
  }[]
}

export function summarizeDailyTiming(meals: { at: number }[]): DailyTimingSummary {
  const sorted = [...meals].sort((a, b) => a.at - b.at)
  const evaluated = sorted.map((m) => evaluateMealTiming(m.at))
  const onTimeCount = evaluated.filter((e) => e.status === 'optimal').length

  let eatingWindowHrs: number | null = null
  let overnightFastHrs: number | null = null
  let firstTime: string | null = null
  let lastTime: string | null = null

  if (sorted.length >= 1) {
    firstTime = clockFmt.format(new Date(sorted[0].at))
    lastTime = clockFmt.format(new Date(sorted[sorted.length - 1].at))
  }
  if (sorted.length >= 2) {
    const spanHrs = (sorted[sorted.length - 1].at - sorted[0].at) / 3_600_000
    eatingWindowHrs = Math.round(spanHrs * 10) / 10
    overnightFastHrs = Math.round(Math.max(0, 24 - spanHrs) * 10) / 10
  }

  const slotKeys: MealSlotKey[] = ['breakfast', 'lunch', 'snack', 'dinner']
  const slots = slotKeys.map((key) => ({
    key,
    label: MEAL_WINDOWS[key].label,
    rangeLabel: MEAL_WINDOWS[key].rangeLabel,
    actual: evaluated.find((e) => e.slot === key) ?? null,
  }))

  let headline = 'Log meals to track your eating window and ideal circadian timing.'
  if (eatingWindowHrs !== null && overnightFastHrs !== null) {
    if (eatingWindowHrs <= 11) {
      headline = `${eatingWindowHrs}h eating window · ${overnightFastHrs}h overnight fast — ideal for recovery & blood sugar.`
    } else if (eatingWindowHrs <= 13) {
      headline = `${eatingWindowHrs}h eating window — trimming dinner slightly earlier boosts overnight repair.`
    } else {
      headline = `Wide ${eatingWindowHrs}h eating window — late meals can raise resting HR and fragment deep sleep.`
    }
  } else if (sorted.length === 1) {
    headline = evaluated[0].explanation
  }

  return {
    eatingWindowHrs,
    overnightFastHrs,
    firstTime,
    lastTime,
    onTimeCount,
    totalCount: evaluated.length,
    headline,
    slots,
  }
}
