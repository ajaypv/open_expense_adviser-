// @vitest-environment jsdom
import '../../../test/dom'
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BodyCanvas } from './BodyCanvas'

const viewer = vi.hoisted(() => ({ current: null as unknown as ReturnType<typeof import('./testViewer').makeFakeViewer> }))
vi.mock('../../body/bodyViewer', async () => {
  const { makeFakeViewer: make } = await import('./testViewer')
  viewer.current = make()
  return { getBodyViewer: () => viewer.current }
})

const looks = { heart: { color: '#22c55e', glow: 0.8, pulse: false } }

describe('BodyCanvas', () => {
  it('puts the viewer in its box, hands it the colours and the picked part, and passes taps up', async () => {
    const onPick = vi.fn()
    const v = viewer.current
    const { unmount } = render(<BodyCanvas looks={looks} selected="heart" onPick={onPick} />)
    expect(screen.getByTestId('fake-viewer')).toBeInTheDocument()
    expect(v.calls.looks.at(-1)).toEqual(looks)
    expect(v.calls.selects.at(-1)).toBe('heart')
    act(() => v.pick('lungs'))
    expect(onPick).toHaveBeenCalledWith('lungs')
    unmount()
    expect(screen.queryByTestId('fake-viewer')).not.toBeInTheDocument()
  })

  it('says so when there is no 3D on this device', async () => {
    const v = viewer.current
    render(<BodyCanvas looks={{}} selected={null} onPick={() => {}} unavailableText="No 3D here." />)
    expect(screen.queryByText('No 3D here.')).not.toBeInTheDocument()
    await act(async () => v.settle(false))
    expect(await screen.findByText('No 3D here.')).toBeInTheDocument()
  })

  it('hands the one canvas to the body on top, and back when it closes', () => {
    const v = viewer.current
    const first = render(<BodyCanvas looks={{}} selected={null} onPick={() => {}} className="h-10" />)
    const firstBox = screen.getByTestId('fake-viewer').parentElement
    const second = render(<BodyCanvas looks={{}} selected="brain" onPick={() => {}} className="h-20" />)
    const secondBox = screen.getByTestId('fake-viewer').parentElement
    expect(secondBox).not.toBe(firstBox)
    expect(v.calls.selects.at(-1)).toBe('brain')
    second.unmount()
    expect(screen.getByTestId('fake-viewer').parentElement).toBe(firstBox)
    // The body that took it back aims the camera at what it wants: the whole body.
    expect(v.calls.selects.at(-1)).toBeNull()
    first.unmount()
  })

  it('does not turn the camera back when only the colours change', () => {
    const v = viewer.current
    const { rerender } = render(<BodyCanvas looks={{}} selected="heart" onPick={() => {}} />)
    const aimed = v.calls.selects.length
    rerender(<BodyCanvas looks={looks} selected="heart" onPick={() => {}} />)
    expect(v.calls.selects.length).toBe(aimed)
    expect(v.calls.looks.at(-1)).toEqual(looks)
  })
})

