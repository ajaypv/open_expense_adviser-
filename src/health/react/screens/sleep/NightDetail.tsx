import { useState } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { haptics } from '../../../core/haptics'
import { SLEEP_TARGET } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import type { SleepSession } from '../../../data/types'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useHealthUi } from '../../HealthUi'
import { DetailBlock as Block, DetailLine as Line } from '../../kit/detail'
import { StageBar } from '../../kit'
import { RaysBackdrop } from '../../kit/RaysBackdrop'
import { Hypnogram } from './Hypnogram'
import { SleepDial } from './SleepDial'
import { SleepHeart } from './SleepHeart'

const EASE = [0.2, 0.8, 0.2, 1] as const
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** Today, Yesterday, or the weekday and date: when a night ended. */
function whenOf(iso: string, now = new Date()): string {
  const end = new Date(iso)
  if (sameDay(end, now)) return 'Today'
  if (sameDay(end, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday'
  return end.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * One night in full, the way the best sleep apps lay it out: the night on a clock face with the time asleep in its middle; Duration (asleep,
 * in bed, efficiency); Schedule (in bed, woke up); then Quality: the stage chart and the heart rate through the night. A row of chips
 * above picks an earlier night, and the whole page draws again for it. Opened on the latest night.
 */
export function NightDetail({ sessions }: { sessions: SleepSession[] }) {
  const { openSheet } = useHealthUi()
  const [pick, setPick] = useState(0)
  const nights = sessions.slice(0, 8)
  const s = nights[Math.min(pick, nights.length - 1)]
  if (!s) return null

  const efficiency = s.totalMinutes > 0 ? Math.min(100, Math.round((s.asleepMinutes / s.totalMinutes) * 100)) : null

  return (
    <MotionConfig reducedMotion="user">
      <div className="ai-scope font-gsans relative isolate">
        {/* Moonlight from the top, brighter and wider the nearer the night came to what you need. Redrawn for the night picked. */}
        <RaysBackdrop key={`rays-${s.start}`} color="#6c66e0" darkColor="#8b86f0" strength={Math.min(1, s.asleepMinutes / SLEEP_TARGET)} className="absolute -inset-x-5 -top-2 -z-10 h-80" />
        <h4 className="text-[1.375rem] font-medium leading-tight text-ink">{pick === 0 ? 'Last sleep' : `Sleep on ${whenOf(s.end)}`}</h4>
        <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-ink-2">
          <HealthIcon name="moon" size={16} />
          <span>{`${whenOf(s.end)}${s.source ? ` · ${s.source}` : ''}`}</span>
        </p>

        {/* Pick another night. */}
        {nights.length > 1 && (
          <div role="group" aria-label="Pick a night" className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {nights.map((n, i) => (
              <Button
                key={n.start}
                type="button"
                variant={i === pick ? 'default' : 'secondary'}
                aria-pressed={i === pick}
                onClick={() => {
                  if (i === pick) return
                  haptics.select()
                  setPick(i)
                }}
                className={cn('min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold', i === pick ? 'bg-btn! text-btn-ink!' : 'bg-surface-2! text-ink!')}
              >
                {i === 0 ? 'Last night' : new Date(n.end).toLocaleDateString([], { weekday: 'short', day: 'numeric' })}
              </Button>
            ))}
          </div>
        )}

        {/* The night, drawn again when another is picked. */}
        <motion.div key={`night-${s.start}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }} className="mt-6">
          <SleepDial session={s} />

          <Block title="Duration">
            <div className="mt-2">
              <Line icon="moon" title="Asleep" sub="People usually need 7–9 hours" value={fmtMinutes(s.asleepMinutes)} />
              <Line icon="bed" title="In bed" value={fmtMinutes(s.totalMinutes)} />
              {efficiency !== null && <Line icon="percent" title="Efficiency" sub="Time spent in bed asleep. Aim for 85–95%." value={`${efficiency}%`} />}
            </div>
          </Block>

          <Block title="Schedule">
            <div className="mt-2">
              <Line icon="bed" title="Got in bed" value={clock(s.start)} />
              <Line icon="timer" title="Woke up" value={clock(s.end)} />
            </div>
          </Block>

          <Block title="Quality">
            <div className="mt-3 flex items-center gap-4">
              <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
                <HealthIcon name="activity" size={24} />
              </span>
              <h5 className="min-w-0 flex-1 text-[1.0625rem] font-medium text-ink">Sleep stages</h5>
              <button
                type="button"
                aria-label="About sleep stages"
                onClick={() => {
                  haptics.tap()
                  openSheet('info', {
                    title: 'Sleep stages',
                    parts: [
                      { title: 'Awake', text: 'Time in bed before and after sleep, and any time you were awake in the night.' },
                      { title: 'REM', text: 'Your brain is more active and works through memories and problems. You may dream, and breathing can be less regular.' },
                      { title: 'Light', text: 'Your body slows down and your brain begins to settle. It is common for over half of your sleep to be light.' },
                      { title: 'Deep', text: 'Your body repairs muscles and strengthens its defences. It is harder to wake from this stage.' },
                    ],
                  })
                }}
                className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 active:bg-surface-2"
              >
                <HealthIcon name="info" size={22} />
              </button>
            </div>
            {/* The chart when the source gives the time of each stage; otherwise one bar of how the night was split. */}
            {s.segments?.length ? <Hypnogram session={s} /> : <StageBar stages={s.stages} />}

            <div className="mt-10">
              <SleepHeart session={s} />
            </div>
          </Block>
        </motion.div>
      </div>
    </MotionConfig>
  )
}
