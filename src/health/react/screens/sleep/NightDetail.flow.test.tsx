// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SleepSession } from '../../../data/types'
import { NightDetail } from './NightDetail'

vi.mock('../../HealthUi', () => ({ useHealthUi: () => ({ openSheet: vi.fn() }) }))
vi.mock('../../../data/health', () => ({ Health: { readSamples: vi.fn(async () => ({ samples: [] })) } }))

const at = (d: number, h: number, m = 0) => new Date(2026, 0, 10 - d, h, m).getTime()
const night = (ago: number, withSegments: boolean): SleepSession => ({
  start: new Date(at(ago, 4, 25)).toISOString(),
  end: new Date(at(ago, 6, 56)).toISOString(),
  totalMinutes: 151,
  asleepMinutes: 143,
  stages: { light: 80, deep: 20, rem: 35, awake: 8 },
  segments: withSegments
    ? [
        { stage: 'light', start: at(ago, 4, 25), end: at(ago, 5, 30) },
        { stage: 'deep', start: at(ago, 5, 30), end: at(ago, 5, 50) },
        { stage: 'awake', start: at(ago, 5, 50), end: at(ago, 5, 58) },
        { stage: 'rem', start: at(ago, 5, 58), end: at(ago, 6, 33) },
        { stage: 'light', start: at(ago, 6, 33), end: at(ago, 6, 56) },
      ]
    : undefined,
  source: 'Samsung Health',
})

describe('One night in full', () => {
  it('lays out the duration, the schedule and the stages of the night', () => {
    render(<NightDetail sessions={[night(0, true), night(1, true)]} />)
    expect(screen.getByRole('heading', { name: 'Last sleep' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'In bed 2h 31m, asleep 2h 23m' })).toBeInTheDocument()

    const duration = within(screen.getByRole('region', { name: 'Duration' }))
    expect(duration.getByText('2h 23m')).toBeInTheDocument()
    expect(duration.getByText('2h 31m')).toBeInTheDocument()
    expect(duration.getByText('95%')).toBeInTheDocument() // 143 of 151 minutes

    const schedule = within(screen.getByRole('region', { name: 'Schedule' }))
    expect(schedule.getByText(/4:25/)).toBeInTheDocument()
    expect(schedule.getByText(/6:56/)).toBeInTheDocument()

    const chart = screen.getByRole('img', { name: /^Sleep stages through the night: Awake 8m, REM 35m, Light 1h 20m, Deep 20m$/ })
    expect(chart).toBeInTheDocument()
  })

  it('draws a single bar when the source gives no stage times', () => {
    render(<NightDetail sessions={[night(0, false)]} />)
    expect(screen.queryByRole('img', { name: /^Sleep stages through the night/ })).not.toBeInTheDocument()
    expect(screen.getByText('Deep 20m')).toBeInTheDocument()
    // one night: nothing to pick between
    expect(screen.queryByRole('group', { name: 'Pick a night' })).not.toBeInTheDocument()
  })

  it('shows another night when it is picked', () => {
    render(<NightDetail sessions={[night(0, true), night(2, true)]} />)
    const pick = within(screen.getByRole('group', { name: 'Pick a night' }))
    const [last, other] = pick.getAllByRole('button')
    expect(last).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(other)
    expect(other).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: /^Sleep on / })).toBeInTheDocument()
  })

  it('says when no heart rate was recorded during the night', async () => {
    render(<NightDetail sessions={[night(0, true)]} />)
    expect(await screen.findByText('No heart rate was recorded during this sleep.')).toBeInTheDocument()
  })
})
