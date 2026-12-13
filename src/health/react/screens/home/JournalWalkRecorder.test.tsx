// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { JournalWalkRecorder } from './JournalWalkRecorder'

describe('JournalWalkRecorder automatic detection', () => {
  it('explains the no-location behavior and lets the user toggle detection', () => {
    const toggle = vi.fn(async () => {})
    render(
      <JournalWalkRecorder
        visible
        walk={null}
        error=""
        notice=""
        automaticDetection={false}
        automaticDetectionError=""
        automaticDetectionBusy={false}
        onStart={async () => {}}
        onStop={async () => {}}
        onToggleAutomaticDetection={toggle}
      />,
    )

    expect(screen.getByText(/uses Android activity recognition, not location/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Turn on automatic detection' }))
    expect(toggle).toHaveBeenCalledOnce()
  })
})
