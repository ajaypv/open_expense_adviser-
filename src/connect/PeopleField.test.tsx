// @vitest-environment jsdom
import '../test/dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PEOPLE } from './data'
import { PeopleField } from './PeopleField'
import { ConnectProvider, useConnect } from './store'

function SheetState() {
  const { sheet } = useConnect()
  return <output aria-label="Opened profile">{sheet?.kind === 'person' ? sheet.id : ''}</output>
}

function setup(people = PEOPLE) {
  const user = userEvent.setup()
  render(<ConnectProvider><PeopleField people={people} /><SheetState /></ConnectProvider>)
  return { user, field: within(screen.getByRole('region', { name: 'People near you' })) }
}

describe('Gather people', () => {
  it('keeps selection across keyboard view changes and exposes wave and profile actions', async () => {
    const { user, field } = setup()
    await user.click(field.getByRole('button', { name: 'Kabir Shah, 0.9 km away, 88% match' }))
    expect(await field.findByRole('heading', { name: 'Kabir Shah' })).toBeInTheDocument()

    field.getByRole('tab', { name: 'Gather', exact: true }).focus()
    await user.keyboard('{ArrowRight}')
    expect(field.getByRole('tab', { name: 'Map', exact: true })).toHaveAttribute('aria-selected', 'true')
    expect(field.getByText('Sample locations, not live positions.')).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(field.getByRole('button', { name: 'Kabir Shah, 0.9 km away, 88% match' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(field.getByRole('button', { name: 'Wave at Kabir Shah' }))
    expect(field.getByRole('button', { name: 'Wave at Kabir Shah' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(field.getByRole('button', { name: "View Kabir Shah's profile" }))
    expect(screen.getByLabelText('Opened profile')).toHaveTextContent('kabir')
  })

  it('removes out-of-range portraits from accessible controls and clears their visible details', async () => {
    const { user, field } = setup()
    expect(field.queryByRole('button', { name: /Priya Menon,.*match/ })).not.toBeInTheDocument()
    await user.click(field.getByRole('tab', { name: '5 km' }))
    await user.click(field.getByRole('button', { name: /Priya Menon,.*match/ }))
    expect(await field.findByRole('heading', { name: 'Priya Menon' })).toBeInTheDocument()

    await user.click(field.getByRole('tab', { name: '1 km' }))
    expect(field.queryByRole('button', { name: /Priya Menon,.*match/ })).not.toBeInTheDocument()
    await waitFor(() => expect(field.queryByRole('heading', { name: 'Priya Menon' })).not.toBeInTheDocument())
    expect(await field.findByText(/Pick a person above/)).toBeInTheDocument()
    expect(field.getByRole('heading', { name: '3 people close by' })).toBeInTheDocument()
  })

  it('offers a working wider-radius action for empty results', async () => {
    const { user, field } = setup(PEOPLE.filter((p) => p.id === 'nisha'))
    expect(field.getByText('A little quiet here')).toBeInTheDocument()
    await user.click(field.getByRole('button', { name: 'Look within 5 km' }))
    expect(field.getByRole('tab', { name: '5 km' })).toHaveAttribute('aria-selected', 'true')
    expect(field.getByRole('heading', { name: '1 person close by' })).toBeInTheDocument()
    expect(field.getByRole('button', { name: /Nisha Rao,.*match/ })).toBeInTheDocument()
    expect(field.queryByText('A little quiet here')).not.toBeInTheDocument()
  })
})
