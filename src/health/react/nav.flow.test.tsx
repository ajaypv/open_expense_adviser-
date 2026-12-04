// @vitest-environment jsdom
import '../../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppModeProvider } from '../../ui/appMode'
import { HealthBottomNav } from './nav'

// The bar is only ever on screen in Health, so it is drawn with the app in that mode.
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('app.mode', 'health')
})

const draw = (switchOnly = false, onScan?: () => void) =>
  render(
    <AppModeProvider>
      <HealthBottomNav current="today" onSelect={() => {}} onScan={onScan} switchOnly={switchOnly} />
    </AppModeProvider>,
  )

describe('HealthBottomNav', () => {
  it('has Home, Heart, Sleep, Activity and AI, then the switch back to Money', () => {
    draw()
    const buttons = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Home', 'Heart', 'Sleep', 'Activity', 'AI', 'Money'])
    expect(buttons[5]).toHaveAccessibleName('Switch to Money')
  })

  it('ends with Scan, which opens the meal camera and is not a place', () => {
    const onScan = vi.fn()
    draw(false, onScan)
    const buttons = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Home', 'Heart', 'Sleep', 'Activity', 'AI', 'Switch to Money', 'Scan food'])
    fireEvent.click(buttons[6])
    expect(onScan).toHaveBeenCalledTimes(1)
    expect(buttons[6]).not.toHaveAttribute('aria-current')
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
