// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNotifier } from '../../core/notify'
import * as R from '../../data/records'
import RecordsSheet from './RecordsSheet'

vi.mock('../HealthProvider', () => ({ useHealth: () => ({ data: null, version: 0, days: 1 }) }))

const toasts: string[] = []
beforeEach(() => {
  toasts.length = 0
  setNotifier((o) => toasts.push(o.message))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  R.removeAllHealthRecords()
  setNotifier(() => {})
})

function mount(props: Record<string, unknown> = {}) {
  const onClose = vi.fn()
  render(<RecordsSheet onClose={onClose} props={props} />)
  return onClose
}

const addMed = (over: Partial<Omit<R.Medication, 'id' | 'addedAt'>> = {}) =>
  R.addMedication({ name: 'Vitamin D', kind: 'supplement', dose: '1000 IU', times: [], source: 'manual', ...over })

describe('Medicines and notes', () => {
  it('shows a lab trend when saved reports contain matching dated results', () => {
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    vi.spyOn(R, 'documents').mockReturnValue([
      { id: 'one', name: 'one', mime: 'text/plain', addedAt: 1, summary: '', kind: 'lab', date: '2025-01-01', findings: [{ name: 'HbA1c', value: '5.2', unit: '%' }] },
      { id: 'two', name: 'two', mime: 'text/plain', addedAt: 2, summary: '', kind: 'lab', date: '2026-01-01', findings: [{ name: 'HbA1c', value: '5.4', unit: '%' }] },
    ])
    mount()
    const trend = screen.getByRole('button', { name: /HbA1c \(%\).*Latest: 5.4/ })
    expect(trend).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(trend)
    expect(trend).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('For tracking only, not a medical interpretation. Discuss results with your clinician.')).toBeInTheDocument()
  })

  it('says what to do when nothing is added yet', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'Medicines and notes' })).toBeInTheDocument()
    expect(screen.getByText('Nothing added yet. Add what you take to track doses and get reminders.')).toBeInTheDocument()
    expect(screen.getByText('Nothing noted. Notes mark the affected part on your body.')).toBeInTheDocument()
    // Reminders only work in the Android app: the card says so in a browser.
    expect(screen.getByText('Reminders work in the Android app. In a browser they are not available.')).toBeInTheDocument()
  })

  it('adds a medicine with a reminder time, and lists it with its dose and time', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add medicine or supplement' }))
    // A name is needed.
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(toasts).toContain('Add a name first.')
    await user.type(screen.getByLabelText('Name'), 'Metformin')
    await user.type(screen.getByLabelText('Dose'), '500 mg')
    await user.click(screen.getByRole('button', { name: 'Add a daily reminder time' }))
    expect(screen.getByRole('button', { name: 'Remove time 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add another time' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(R.medications()).toMatchObject([{ name: 'Metformin', dose: '500 mg', kind: 'medicine', times: ['08:00'], source: 'manual' }])
    const list = screen.getByRole('list', { name: 'Medicines and supplements' })
    expect(within(list).getByText('Metformin')).toBeInTheDocument()
    expect(within(list).getByText('500 mg')).toBeInTheDocument()
    expect(within(list).getByText(/8.*00/)).toBeInTheDocument()
  })

  it('opens straight on the form, filled in, when asked to (the chat and the next step do)', () => {
    mount({ editor: 'medicine', item: { name: 'Iron', dose: '20 mg', kind: 'supplement', source: 'chat' } })
    expect(screen.getByLabelText('Name')).toHaveValue('Iron')
    expect(screen.getByLabelText('Dose')).toHaveValue('20 mg')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(R.medications()).toMatchObject([{ name: 'Iron', kind: 'supplement', source: 'chat' }])
  })

  it('edits a medicine, stops it (it moves to Stopped) and can delete it', async () => {
    const user = userEvent.setup()
    addMed()
    mount()
    await user.click(screen.getByRole('button', { name: /Edit Vitamin D/ }))
    await user.clear(screen.getByLabelText('Dose'))
    await user.type(screen.getByLabelText('Dose'), '2000 IU')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(R.medications()[0].dose).toBe('2000 IU')

    await user.click(screen.getByRole('button', { name: /Edit Vitamin D/ }))
    await user.click(screen.getByRole('button', { name: 'Mark as stopped' }))
    expect(R.activeMedications()).toHaveLength(0)
    expect(screen.getByText('Stopped (1)')).toBeInTheDocument()

    await user.click(screen.getByText('Stopped (1)'))
    await user.click(screen.getByRole('button', { name: /Edit Vitamin D/ }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(R.medications()).toHaveLength(0)
    expect(screen.queryByText('Stopped (1)')).not.toBeInTheDocument()
  })

  it('adds an injury to a part of the body, and marks it resolved', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add injury or condition' }))
    await user.type(screen.getByLabelText('Title'), 'Sprained ankle')
    await user.selectOptions(screen.getByLabelText('Body part'), 'Bones')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(R.healthNotes()).toMatchObject([{ title: 'Sprained ankle', region: 'bones', kind: 'injury', status: 'active' }])
    const list = screen.getByRole('list', { name: 'Injuries and conditions' })
    expect(within(list).getByText('Bones')).toBeInTheDocument()
    expect(within(list).getByText('Active')).toBeInTheDocument()
    expect(within(list).getByText(/^Since /)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Edit Sprained ankle/ }))
    await user.click(screen.getByRole('button', { name: 'Mark as resolved' }))
    expect(R.healthNotes()[0].status).toBe('resolved')
    expect(within(screen.getByRole('list', { name: 'Injuries and conditions' })).getByText('Resolved')).toBeInTheDocument()
  })

  it('asks before deleting everything, and then deletes it', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Delete all medicines, notes and documents' }))
    expect(toasts).toContain('Nothing to delete.')

    addMed()
    R.addNote({ kind: 'condition', title: 'Asthma', region: 'lungs', date: 0, status: 'active', source: 'manual' })
    // Seen again from the top: a fresh page, since the lists were read when it opened.
    document.body.replaceChildren()
    mount()
    await user.click(screen.getByRole('button', { name: 'Delete all medicines, notes and documents' }))
    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    expect(R.medications()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Delete all medicines, notes and documents' }))
    await user.click(screen.getByRole('button', { name: 'Delete everything' }))
    expect(R.medications()).toHaveLength(0)
    expect(R.healthNotes()).toHaveLength(0)
    expect(toasts).toContain('Deleted.')
  })
})
