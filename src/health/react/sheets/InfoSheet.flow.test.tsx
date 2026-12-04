// @vitest-environment jsdom
import '../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { INFO } from '../../data/info'
import { HealthUiProvider } from '../HealthUi'
import { InfoButton } from '../kit'
import { HealthSheetHost } from './index'
import InfoSheet from './InfoSheet'

describe('InfoSheet', () => {
  it('says what it is, what is usual and what moves it, for a known number', () => {
    render(<InfoSheet onClose={() => {}} props={{ info: 'resting' }} />)
    const i = INFO.resting
    expect(screen.getByRole('heading', { name: i.title })).toBeInTheDocument()
    expect(screen.getByText('What it is')).toBeInTheDocument()
    expect(screen.getByText(i.what)).toBeInTheDocument()
    expect(screen.getByText('What is usual')).toBeInTheDocument()
    expect(screen.getByText(i.usual)).toBeInTheDocument()
    expect(screen.getByText('What moves it')).toBeInTheDocument()
    for (const m of i.moves) expect(screen.getByText(m)).toBeInTheDocument()
    expect(screen.getByText(/General information, not medical advice/)).toBeInTheDocument()
  })

  it('has a note for every key of the info table', () => {
    for (const key of Object.keys(INFO) as (keyof typeof INFO)[]) {
      const { unmount } = render(<InfoSheet onClose={() => {}} props={{ info: key }} />)
      expect(screen.getByRole('heading', { name: INFO[key].title })).toBeInTheDocument()
      unmount()
    }
  })

  it('shows words a screen gives it, and leaves out what it was not given', () => {
    render(<InfoSheet onClose={() => {}} props={{ title: 'Water goal', what: 'How much you aim to drink.' }} />)
    expect(screen.getByRole('heading', { name: 'Water goal' })).toBeInTheDocument()
    expect(screen.getByText('How much you aim to drink.')).toBeInTheDocument()
    expect(screen.queryByText('What is usual')).not.toBeInTheDocument()
    expect(screen.queryByText('What moves it')).not.toBeInTheDocument()
  })

  it('closes from its button', () => {
    const onClose = vi.fn()
    render(<InfoSheet onClose={onClose} props={{ info: 'hrv' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('opens from an InfoButton through the sheet host, and closes again', async () => {
    render(
      <HealthUiProvider>
        <InfoButton info="spo2" />
        <HealthSheetHost />
      </HealthUiProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: `About ${INFO.spo2.title}` }))
    expect(await screen.findByText(INFO.spo2.what)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(INFO.spo2.what)).not.toBeInTheDocument()
  })
})
