// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppModeProvider, useAppMode } from '../../../ui/appMode'
import { setNotifier } from '../../core/notify'
import type { AppData } from '../../data/health'
import * as R from '../../data/records'
import { HealthUiProvider, useHealthUi } from '../HealthUi'
import MoreScreen from './More'
import { HealthSettings } from './more/HealthSettings'

const health = vi.hoisted(() => ({ data: null as unknown, connect: vi.fn() }))
// No Health Connect in a browser: opening its settings fails, and the screen says where to go instead.
vi.mock('../../data/health', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../data/health')>()),
  Health: { openHealthConnectSettings: () => Promise.reject(new Error('not available')) },
}))
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ data: health.data, version: 0, days: 1, connect: health.connect }) }))

function Probe() {
  const { sheet } = useHealthUi()
  const { mode } = useAppMode()
  return (
    <p data-testid="probe">
      {sheet ? sheet.id : 'none'} / {mode}
    </p>
  )
}

const toasts: string[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
  localStorage.clear()
  localStorage.setItem('app.mode', 'health')
  health.data = null
  health.connect.mockClear()
})
afterEach(() => {
  R.removeAllHealthRecords()
  setNotifier(() => {})
})

/** `settings`: the Settings part, which lives in the Profile now, instead of More. */
function mount(settings = false) {
  render(
    <AppModeProvider>
      <HealthUiProvider>
        {settings ? <HealthSettings /> : <MoreScreen />}
        <Probe />
      </HealthUiProvider>
    </AppModeProvider>,
  )
}

describe('The More tab', () => {
  it('opens Screen time without Health Connect and explains the browser limitation', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'View screen time' }))
    expect(screen.getByText(/Available in the Android app. Browsers and iPhones/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hide screen time' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('lists the places the app keeps things, and each opens its own page', () => {
    mount()
    expect(screen.getByText('Doses, reminders, injuries and conditions')).toBeInTheDocument()
    expect(screen.getByText('Log a meal from a photo or a few words')).toBeInTheDocument()
    expect(screen.getByText(/^Off\. See how long you spend/)).toBeInTheDocument()
    expect(screen.getByText('8,000 steps · 2,000 calories a day')).toBeInTheDocument()
    for (const [name, sheet] of [
      [/^Medicines and notes/, 'records'],
      [/^Food/, 'food'],
      [/^Places/, 'places'],
      [/^Daily goals/, 'goals'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name }))
      expect(screen.getByTestId('probe')).toHaveTextContent(`${sheet} /`)
    }
  })

  it('counts what is kept', () => {
    R.addMedication({ name: 'Iron', kind: 'supplement', dose: '', times: [], source: 'manual' })
    R.addNote({ kind: 'injury', title: 'Knee', region: 'bones', date: 0, status: 'active', source: 'manual' })
    mount()
    expect(screen.getByText('1 medicine · 1 note')).toBeInTheDocument()
  })

  it('keeps the Gemini key on the phone, says what Google sees, and removes it again', async () => {
    const user = userEvent.setup()
    mount()
    expect(screen.getByText('No key yet')).toBeInTheDocument()
    expect(screen.getByText(/Google may use what you send, including photos/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add Gemini key' }))
    // A key is needed.
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(toasts).toContain('Paste your key first')
    const key = screen.getByLabelText('Gemini API key')
    expect(key).toHaveAttribute('type', 'password')
    await user.type(key, ' abc123 ')
    await user.type(screen.getByLabelText('Gemini model'), 'gemini-2.5-flash')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(localStorage.getItem('h2ai.gemini.key')).toBe('abc123')
    expect(localStorage.getItem('h2ai.gemini.model')).toBe('gemini-2.5-flash')
    expect(screen.getByText('A key is saved on this phone')).toBeInTheDocument()
    expect(screen.getByText('Model: gemini-2.5-flash')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove key' }))
    expect(localStorage.getItem('h2ai.gemini.key')).toBeNull()
    expect(localStorage.getItem('h2ai.gemini.model')).toBeNull()
    expect(screen.getByText('No key yet')).toBeInTheDocument()
    expect(toasts).toContain('Key removed from this phone')
  })

  it('turns haptic feedback off and on (in the Profile)', async () => {
    const user = userEvent.setup()
    mount(true)
    const sw = screen.getByRole('switch', { name: /Haptic feedback/ })
    expect(sw).toBeChecked()
    await user.click(sw)
    expect(localStorage.getItem('h2ai.haptics')).toBe('0')
    expect(sw).not.toBeChecked()
    await user.click(sw)
    expect(localStorage.getItem('h2ai.haptics')).toBe('1')
  })

  it('links the privacy policy, and says what is not shown and why', () => {
    health.data = { denied: ['sleep'], empty: ['weight'], problems: ['steps: timed out'] } as unknown as AppData
    mount(true)
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/health-privacypolicy.html')
    expect(screen.getByText('Not allowed yet: sleep.')).toBeInTheDocument()
    expect(screen.getByText('No data in this range: weight.')).toBeInTheDocument()
    expect(screen.getByText('Errors: steps: timed out')).toBeInTheDocument()
  })

  it('asks for Health Connect access, and goes back to Money (in the Profile)', async () => {
    mount(true)
    fireEvent.click(screen.getByRole('button', { name: 'Allow access' }))
    expect(health.connect).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Open Health Connect' }))
    await waitFor(() => expect(toasts).toContain('Open Health Connect from your phone settings.'))

    expect(screen.getByTestId('probe')).toHaveTextContent('/ health')
    fireEvent.click(screen.getByRole('button', { name: 'Back to Money' }))
    expect(screen.getByTestId('probe')).toHaveTextContent('/ money')
    expect(localStorage.getItem('app.mode')).toBe('money')
  })

  it('shows the reminders card (in a browser it says they need the Android app)', () => {
    mount()
    expect(screen.getByText('Reminders work in the Android app. In a browser they are not available.')).toBeInTheDocument()
  })
})
