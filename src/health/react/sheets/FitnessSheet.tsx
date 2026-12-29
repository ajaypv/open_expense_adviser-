import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { Input } from '@/components/ui/input'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { requestRefresh } from '../../core/events'
import { dayKey, errText } from '../../core/util'
import { addFitnessEntry, fitnessEntries, FITNESS_TESTS, removeFitnessEntry, type FitnessEntry, type FitnessKind } from '../../data/fitnessTests'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

const instructions: Record<FitnessKind, string> = {
  pushups: 'Record repetitions you completed comfortably. Stop if you feel pain or unwell.',
  sitRise: 'Enter your sit-and-rise score out of 10 if you have assessed it. Use a stable support if needed and stop if unsteady.',
  balance: 'For an eyes-closed attempt, stand next to a stable support with someone nearby. Skip this test if you feel unsteady or might fall.',
  grip: 'Enter a reading from a grip dynamometer in kilograms. Do not squeeze through pain.',
}

export default function FitnessSheet({ onClose }: SheetViewProps) {
  const fade = useScrollFade()
  const [kind, setKind] = useState<FitnessKind>('pushups')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const started = useRef(0)
  useEffect(() => {
    if (!running) return
    const tick = () => {
      const elapsed = Math.min(600, Math.max(0, (Date.now() - started.current) / 1000))
      setSeconds(elapsed)
      if (elapsed >= 600) { setRunning(false); setValue('600') }
    }
    const id = window.setInterval(tick, 200)
    const hide = () => {
      if (document.hidden) {
        setRunning(false)
        setValue('')
        setError('Timer stopped because the app went into the background. No result was saved.')
      }
    }
    document.addEventListener('visibilitychange', hide)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', hide) }
  }, [running])
  let entries: FitnessEntry[] = []
  let readError = ''
  try { entries = fitnessEntries() } catch (e) { readError = `Could not read fitness history: ${errText(e)}` }
  const history = entries.filter((entry) => entry.kind === kind)
  const byDay = new Map<string, number>()
  for (const entry of [...history].reverse()) byDay.set(dayKey(new Date(entry.at)), entry.value)
  const dates = [...byDay.keys()].sort()
  const save = () => {
    if (!value.trim()) { setError('Enter a result first.'); return }
    try {
      addFitnessEntry(kind, Number(value))
      setConfirming(null)
      setValue('')
      setError('')
      setVersion((n) => n + 1)
      requestRefresh()
    } catch (e) { setError(`Could not save result: ${errText(e)}`) }
  }
  const del = (id: string) => {
    try {
      removeFitnessEntry(id)
      setConfirming(null)
      setVersion((n) => n + 1)
      setError('')
      requestRefresh()
    } catch (e) { setError(`Could not delete result: ${errText(e)}`) }
  }
  const test = FITNESS_TESTS[kind]
  return (
    <HSheet open onClose={onClose} title="Home fitness tests" variant="page" fill>
      <div className="relative min-h-0 flex-1">
        <div onScroll={fade.onScroll} tabIndex={0} role="region" aria-label="Fitness tests content" className="h-full overflow-y-auto overscroll-contain pb-8 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <div className="flex flex-col gap-4">
            <div role="group" aria-label="Choose a fitness test" className="grid grid-cols-2 gap-2">
              {(Object.keys(FITNESS_TESTS) as FitnessKind[]).map((id) => <Button key={id} variant={kind === id ? 'primary' : 'outline'} aria-pressed={kind === id} disabled={running}
                onClick={() => {
                  if (id === kind) return
                  setKind(id); setValue(''); setError(''); setSeconds(0); setConfirming(null)
                }} className="h-auto min-h-12 whitespace-normal rounded-xl border-border-button-default px-2 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{FITNESS_TESTS[id].label}</Button>)}
            </div>
            <p className="text-body-2-regular text-text-secondary">{instructions[kind]} {kind !== 'pushups' && 'Stop if you feel unwell.'}</p>
            {kind === 'balance' && <div className="flex items-center gap-3">
              <Button type="button" variant="secondary" onClick={() => {
                if (running) { setRunning(false); setValue(String(Math.min(600, Math.max(0, Math.round((Date.now() - started.current) / 100) / 10)))) }
                else { started.current = Date.now(); setSeconds(0); setValue(''); setError(''); setRunning(true) }
              }} className="min-h-11 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">{running ? 'Stop timer' : 'Start timer'}</Button>
              <span role="timer" className="text-body-2-medium text-text-primary tabular-nums">{seconds.toFixed(1)} s</span>
            </div>}
            <label className="flex flex-col gap-1 text-body-2-medium text-text-primary">Result ({test.unit})
              <Input type="number" inputMode={test.whole ? 'numeric' : 'decimal'} min={0} max={test.max} step={test.whole ? 1 : 'any'} value={value} disabled={running} onChange={(e) => setValue(e.target.value)} className="min-h-11 rounded-xl border-border-button-default bg-transparent text-body-regular text-text-primary focus-visible:ring-border-focus-ring" />
            </label>
            <Button type="button" disabled={running || Boolean(readError)} onClick={save} className="min-h-11 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">Save result</Button>
            {(readError || error) && <p role="alert" className="text-caption-1-regular text-text-error-primary">{readError || error}</p>}
            <p className="text-caption-1-regular text-text-secondary">For personal tracking only. These are not medical tests and don’t change your body-age estimate.</p>
            <section aria-label={`${test.label} history`} className="flex flex-col gap-3" key={`${kind}-${version}`}>
              <h2 className="text-headline-semibold text-text-primary">{test.label} history</h2>
              {dates.length >= 2 && <LineChart categories={dates} series={[{ id: kind, name: test.label, color: 'var(--chart-1)', values: dates.map((date) => byDay.get(date) ?? null) }]} label={`${test.label} history`} curve="linear">
                <LineChartPlot height={160} showGrid={false} /><LineChartTooltip />
              </LineChart>}
              {history.length === 0 ? <p className="text-body-2-regular text-text-secondary">No results saved yet.</p> : <ul className="flex flex-col divide-y divide-separator-border">
                {history.slice(0, 20).map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-body-2-regular text-text-primary">{new Date(entry.at).toLocaleDateString()} · {entry.value} {test.unit}</span>
                  {confirming === entry.id ? <div role="group" aria-label="Delete this result?" className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setConfirming(null)} className="min-h-11 rounded-xl px-3 text-body-2-medium">Cancel</Button>
                    <Button variant="outline" onClick={() => del(entry.id)} className="min-h-11 rounded-xl px-3 text-body-2-medium text-text-error-primary">Confirm delete</Button>
                  </div> : <Button variant="ghost" aria-label={`Delete ${test.label} result ${new Date(entry.at).toLocaleString()}`} onClick={() => setConfirming(entry.id)} className="min-h-11 rounded-xl text-body-2-medium text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">Delete</Button>}
                </li>)}
              </ul>}
            </section>
          </div>
        </div>
        <ScrollFade progress={fade.progress} surfaceClassName="from-background-full" />
      </div>
    </HSheet>
  )
}
