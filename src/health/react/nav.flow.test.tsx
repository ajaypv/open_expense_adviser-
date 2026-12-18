// @vitest-environment jsdom
import '../../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppModeProvider } from '../../ui/appMode'
import type { TabId } from '../core/store'
import { HealthBottomNav } from './nav'

// The bar is only ever on screen in Health, so it is drawn with the app in that mode.
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('app.mode', 'health')
})

const draw = (switchOnly = false, onScan?: () => void, current: TabId = 'today', onSelect: (id: TabId) => void = () => {}) =>
  render(
    <AppModeProvider>
      <HealthBottomNav current={current} onSelect={onSelect} onScan={onScan} switchOnly={switchOnly} />
    </AppModeProvider>,
  )

describe('HealthBottomNav', () => {
  it('has Home, Vitals, Activity and Coach (More is gone: its settings are in the Profile)', () => {
    draw()
    const nav = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(nav.getAllByRole('tab').map((t) => t.getAttribute('data-tabs-value'))).toEqual(['today', 'vitals', 'journal', 'ai'])
    expect(nav.getAllByRole('tab').map((t) => t.textContent?.slice(0, t.textContent.length / 2))).toEqual(['Home', 'Vitals', 'Activity', 'Coach'])
    expect(nav.queryByRole('button', { name: /Switch to/ })).toBeNull()
  })

  it('ends with Scan, which opens the meal camera and is not a place', () => {
    const onScan = vi.fn()
    draw(false, onScan)
    const scan = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Scan food' })
    fireEvent.click(scan)
    expect(onScan).toHaveBeenCalledTimes(1)
    expect(scan).not.toHaveAttribute('aria-selected')
  })

  it('marks Vitals as the current place on any of heart, sleep and activity, and goes to the one that was open last', () => {
    const onSelect = vi.fn()
    const first = draw(false, undefined, 'sleep', onSelect)
    const vitals = () => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('tab', { name: 'Vitals' })
    expect(vitals()).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(vitals())
    expect(onSelect).toHaveBeenLastCalledWith('sleep')
    first.unmount()
    // Back from Home, the bar opens Vitals on the page it was left on.
    draw(false, undefined, 'today', onSelect)
    expect(vitals()).toHaveAttribute('aria-selected', 'false')
    fireEvent.click(vitals())
    expect(onSelect).toHaveBeenLastCalledWith('sleep')
  })

  it('has no Scan while Health has nothing to show', () => {
    draw(true, () => {})
    expect(screen.queryByRole('button', { name: 'Scan food' })).toBeNull()
  })

  it('keeps Home and Activity accessible without Health Connect for local features', () => {
    const onSelect = vi.fn()
    draw(true, undefined, 'today', onSelect)
    const nav = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(nav.getAllByRole('tab').map(t => t.getAttribute('data-tabs-value'))).toEqual(['today', 'journal'])
    fireEvent.click(nav.getByRole('tab', { name: 'Activity' }))
    expect(onSelect).toHaveBeenCalledWith('journal')
  })
})
