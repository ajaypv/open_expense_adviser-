/**
 * TONIGHT'S SLEEP card built with shadcn/ui (Card, Badge, Switch) and beUI (Button).
 * Uses real bedtime target / suggested bedtime and sleep need.
 */
import { useState } from 'react'
import { RiArrowRightSLine, RiMoonLine, RiTimeLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { formatClockMinutes, useClockFormat } from '../../../core/clockFormat'
import { haptics } from '../../../core/haptics'
import { bedtimeTarget } from '../../../data/bedtime'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { useHealthUi } from '../../HealthUi'

const ALARM_KEY = 'h2ai.sleep.alarm.on'

function readAlarmOn(): boolean {
  try {
    return localStorage.getItem(ALARM_KEY) !== '0'
  } catch {
    return true
  }
}

function fmtClock(minutesFromMidnight: number) {
  return formatClockMinutes(minutesFromMidnight)
}

export function TonightSleepCard({ data }: { data: AppData }) {
  useClockFormat()
  const { setTab } = useHealthUi()
  const [alarmOn, setAlarmOn] = useState<boolean>(readAlarmOn)

  const needMinutes = data.insights?.sleep?.need.total ?? SLEEP_TARGET
  const savedBed = bedtimeTarget()
  const suggestedStr = data.insights?.sleep?.bedtime?.avg
  const bedMinutes = (() => {
    if (savedBed !== null) return savedBed
    if (suggestedStr) {
      const [h, m] = suggestedStr.split(':').map(Number)
      if (Number.isFinite(h) && Number.isFinite(m)) return h * 60 + m
    }
    return 22 * 60 + 30
  })()
  const wakeMinutes = (bedMinutes + needMinutes) % 1440

  const toggleAlarm = (checked: boolean) => {
    haptics.select()
    setAlarmOn(checked)
    try {
      localStorage.setItem(ALARM_KEY, checked ? '1' : '0')
    } catch {
      /* blocked */
    }
  }

  return (
    <Card aria-label="Tonight's sleep" className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4">
      <CardHeader className="gap-1 px-4 pb-3">
        <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
          Tonight&apos;s sleep
        </CardTitle>
        <CardAction className="flex items-center gap-2">
          <Badge variant="secondary" className="text-[10px] font-bold uppercase tracking-wider">
            {alarmOn ? 'Alarm on' : 'Alarm off'}
          </Badge>
          <Switch
            checked={alarmOn}
            onCheckedChange={toggleAlarm}
            aria-label="Toggle sleep alarm"
          />
        </CardAction>
      </CardHeader>

      <CardContent className="px-4">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              haptics.select()
              setTab('sleep')
            }}
            className="h-auto flex-col items-start gap-1 rounded-xl px-1 py-1 text-start"
          >
            <span className="tabular-nums flex items-center gap-1.5 text-title-3-semibold text-text-primary">
              <RiMoonLine data-icon="inline-start" aria-hidden="true" className="text-text-secondary" />
              {fmtClock(bedMinutes)}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
              {savedBed !== null ? 'Target bedtime' : 'Recommended'}
            </span>
          </Button>

          <div className="relative flex flex-1 items-center justify-center px-1">
            <div className="w-full border-t border-dashed border-separator-border" />
            <Badge variant="secondary" className="tabular-nums absolute px-2.5 py-0.5 text-[11px] font-bold">
              {fmtMinutes(needMinutes)}
            </Badge>
          </div>

          <div className="flex flex-col items-end gap-1 text-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                haptics.select()
                setTab('sleep')
              }}
              className="tabular-nums h-9 gap-1.5 rounded-xl px-2.5 text-body-semibold"
            >
              <RiTimeLine data-icon="inline-start" aria-hidden="true" className="text-text-secondary" />
              {fmtClock(wakeMinutes)}
              <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" className="size-4 text-text-secondary opacity-70 rtl:rotate-180" />
            </Button>
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
              Wake target
            </span>
          </div>
        </div>

        <Button
          variant="secondary"
          onClick={() => toggleAlarm(!alarmOn)}
          className="mt-4 h-10 w-full rounded-xl text-[11px] font-bold uppercase tracking-wider"
        >
          <RiTimeLine data-icon="inline-start" aria-hidden="true" className="size-4" />
          {alarmOn ? 'Alarm set · Tap to turn off' : 'Set alarm'}
        </Button>
      </CardContent>
    </Card>
  )
}
