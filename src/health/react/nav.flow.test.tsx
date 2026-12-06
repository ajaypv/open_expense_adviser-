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
  it('has Home, Vitals and Coach, then the switch back to Money', () => {
    draw()
    const buttons = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Home', 'Vitals', 'Coach', 'Money'])
    expect(buttons[3]).toHaveAccessibleName('Switch to Money')
  })

  it('ends with Scan, which opens the meal camera and is not a place', () => {
    const onScan = vi.fn()
    draw(false, onScan)
    const buttons = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Home', 'Vitals', 'Coach', 'Switch to Money', 'Scan food'])
    fireEvent.click(buttons[4])
    expect(onScan).toHaveBeenCalledTimes(1)
    expect(buttons[4]).not.toHaveAttribute('aria-current')
  })

  it('marks Vitals as the current place on any of heart, sleep and activity, and goes to the one that was open last', () => {
    const onSelect = vi.fn()
    const first = draw(false, undefined, 'sleep', onSelect)
    const vitals = () => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Vitals' })
    expect(vitals()).toHaveAttribute('aria-current', 'page')
    fireEvent.click(vitals())
    expect(onSelect).toHaveBeenLastCalledWith('sleep')
    first.unmount()
    // Back from Home, the bar opens Vitals on the page it was left on.
    draw(false, undefined, 'today', onSelect)
    expect(vitals()).not.toHaveAttribute('aria-current')
    fireEvent.click(vitals())
    expect(onSelect).toHaveBeenLastCalledWith('sleep')
  })

  it('has no Scan while Health has nothing to show', () => {
    draw(true, () => {})
    expect(screen.queryByRole('button', { name: 'Scan food' })).toBeNull()
  })

  it('leaves only the switch to Money while Health has nothing to show, so the way back is never lost', () => {
    draw(true)
    const buttons = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toHaveAccessibleName('Switch to Money')
  })
})
