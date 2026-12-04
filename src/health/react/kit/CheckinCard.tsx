import { useReducer } from 'react'
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { dayKey } from '../../core/util'
import { HABITS, answersOn, setAnswer } from '../../data/checkin'
import { HSegmented } from '../ui'
import { CardHead, KitCard, Sub } from './primitives'

const ASK = 'Ten seconds. It helps show what affects your sleep.'
const DONE = 'Thanks. Patterns show up on the Sleep page.'

export interface CheckinCardProps {
  /** The day the screen is showing. The check-in is only for today, so any other day draws nothing. Defaults to today. */
  day?: Date
}

/**
 * The daily check-in on Home: three yes/no questions (caffeine late in the day, alcohol, a late meal), saved the moment each is answered
 * and kept on the phone. They are what the Sleep page compares with the night that follows.
 */
export function CheckinCard({ day }: CheckinCardProps) {
  const today = useToday()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  if (day && dayKey(day) !== dayKey(today)) return null
  const have = answersOn(today)
  const answered = HABITS.filter((h) => have[h.key] !== undefined).length
  return (
    <KitCard slug="today">
      <CardHead icon="check" label="Daily check-in" slug="today" />
      <Sub>{answered === HABITS.length ? DONE : ASK}</Sub>
      <div className="mt-3 grid gap-3">
        {HABITS.map((h) => {
          const cur = have[h.key]
          return (
            <div key={h.key} className="flex items-center justify-between gap-3">
              <span className="min-w-0 text-ink">{h.ask}</span>
              <div className="w-36 shrink-0">
                <HSegmented<'yes' | 'no' | ''>
                  label={h.ask}
                  options={[['yes', 'Yes'], ['no', 'No']]}
                  value={cur === undefined ? '' : cur ? 'yes' : 'no'}
                  onChange={(v) => {
                    if (v === '') return
                    setAnswer(today, h.key, v === 'yes')
                    redraw()
                    requestRefresh()
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </KitCard>
  )
}
