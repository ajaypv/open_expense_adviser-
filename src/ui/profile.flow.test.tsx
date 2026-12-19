// @vitest-environment jsdom
import '../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TABS } from './BottomNav'
import { ProfileBack, ProfileButton, ProfileProvider } from './profile'

describe('Profile button', () => {
  it('opens the profile from a round button, and the bar no longer has a Settings tab', () => {
    const open = vi.fn()
    render(
      <ProfileProvider value={{ open, close: () => {} }}>
        <ProfileButton />
      </ProfileProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Profile and settings' }))
    expect(open).toHaveBeenCalledTimes(1)
    expect(TABS.map((t) => t.id)).toEqual(['home', 'activity', 'insights', 'map'])
  })
  it('is a way back to Home on the Profile screen', () => {
    const close = vi.fn()
    render(
      <ProfileProvider value={{ open: () => {}, close }}>
        <ProfileBack />
      </ProfileProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(close).toHaveBeenCalledTimes(1)
  })
  it('draws nothing when the app has not given it anywhere to go', () => {
    render(<ProfileButton />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
