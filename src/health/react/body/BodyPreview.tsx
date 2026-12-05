/**
 * The first thing on Home: the 3D body. When the app opens it plays a short tour (see `tourEngine`): the body stands in the middle, slides to
 * the left and turns slowly while the right-hand side takes you through what is affecting it, one headline at a time, zooming to each part.
 * Then it settles into the ordinary view: glows on the parts, the story in a sentence, and the day laid out as a ribbon. Tapping a part, or
 * the expand button, opens the full page (`onOpen`, the 'body' sheet). It minimises by itself a few seconds after the tour to a thumbnail
 * beside Refresh (`BodyMini`), and opens again from there (see `bodyDock`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { haptics } from '../../core/haptics'
import type { Domain, DomainId } from '../../data/gaps'
import type { Layer } from '../../data/layers'
import { REGION, REGIONS } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { activeNotes } from '../../data/records'
import { story } from '../../data/story'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HButton, HIconButton } from '../ui'
import { registerRecordActions, runBodyAction } from './actions'
import { BodyCanvas } from './BodyCanvas'
import { AUTO_MINIMISE_MS, bodyDock, useBodyDock } from './bodyDock'
import { bodyPaint, bodyState, bodyUi, useBodyUi } from './bodyState'
import { TourPanel } from './BodyTour'
import { tourSteps, useBodyTour } from './tourEngine'
import { DayRibbon } from './DayRibbon'
import { LayerPills } from './LayerPills'

const LAYER_DOMAIN: Partial<Record<Layer, DomainId>> = { nutrition: 'food', activity: 'activity', recovery: 'sleep', notes: 'notes' }

export function BodyPreview({ onOpen }: { onOpen: () => void }) {
  const { data, version } = useHealth()
  const { openSheet } = useHealthUi()
  const { layer } = useBodyUi()
  const open = useBodyDock()
  const root = useRef<HTMLDivElement>(null)
  const st = useMemo(() => {
    void version // a meal, a note or a medicine changed elsewhere: work the colours out again
    return bodyState(data, layer)
  }, [data, layer, version])

  // The tour plays by itself the first time the preview is open in this run, and on request after that. The steps are made from the body's
  // state when it starts, always in the overview, so they do not change under it as the tour changes the layer.
  const tour = useBodyTour({
    auto: !bodyDock.toured,
    active: open,
    build: () => tourSteps(bodyState(data, 'overview')),
    onDone: () => bodyDock.markToured(),
  })
  const touring = tour.phase === 'tour'
  const step = touring ? tour.steps[tour.index] : undefined
  const settled = tour.phase === 'done'

  // After the tour, which glow is being talked about (tapped, or its figure in the story tapped) is `focus`: it is larger on the body, and the
  // line under the story says what is behind it. During the tour it is the step's own part.
  const [pickedFocus, setFocus] = useState<RegionId | null>(null)
  const focus = step?.region ?? pickedFocus
  const toggleFocus = useCallback((region: RegionId) => {
    haptics.select()
    setFocus((f) => (f === region ? null : region))
  }, [])
  const paint = useMemo(() => bodyPaint(st, layer, { glow: layer === 'overview', focus }), [st, layer, focus])
  // The number on each marker, to put on its figure in the story and in the day list, so the two can be matched.
  const numbers = useMemo(() => new Map(paint.pins.flatMap((p) => (p.n ? [[p.region, p.n] as const] : []))), [paint.pins])
  const tale = useMemo(() => story(st.drivers), [st.drivers])
  const focused = pickedFocus ? st.drivers.find((d) => d.region === pickedFocus) : undefined

  useEffect(() => registerRecordActions(openSheet), [openSheet])
  // The opening show counts as today's from the moment it starts, even if the app is closed before it ends.
  useEffect(() => {
    if (open && !bodyDock.settled) bodyDock.markShown()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Opened with the app, the preview minimises by itself, once: a few seconds after the tour has finished, or as soon as the page is scrolled
  // (which also ends the tour), whichever is first. If the person has opened or closed it themselves it stays as they left it.
  useEffect(() => {
    if (!open || bodyDock.settled) return
    const scroller = root.current?.closest('main')
    const onScroll = () => {
      if ((scroller?.scrollTop ?? 0) > 48) bodyDock.autoMinimise()
    }
    scroller?.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller?.removeEventListener('scroll', onScroll)
  }, [open])
  useEffect(() => {
    if (!open || !settled || bodyDock.settled) return
    const timer = window.setTimeout(() => bodyDock.autoMinimise(), AUTO_MINIMISE_MS)
    return () => window.clearTimeout(timer)
  }, [open, settled])

  // Tapping a part opens the full view on it.
  const pick = useCallback(
    (region: RegionId | null) => {
      if (!region) return
      haptics.tap()
      bodyUi.select(region)
      onOpen()
    },
    [onOpen],
  )

  const dom: Domain | null = layer === 'overview' ? st.a.next : st.a.domains[LAYER_DOMAIN[layer]!]
  const needs = !!dom && (layer === 'overview' || dom.level < 2) && !(dom.id === 'notes' && dom.level > 0)
  const names = st.view.focus.map((id) => REGION[id].label.toLowerCase())
  const noted = [...new Set(activeNotes().flatMap((n) => (n.region ? [REGION[n.region].label.toLowerCase()] : [])))]
  const known = st.a.known.size

  return (
    // Minimising folds the card away (its height eases to nothing) and the thumbnail beside Refresh takes the 3D canvas; opening is the
    // other way round. While folded it can't be focused or read.
    <div ref={root} inert={!open} aria-hidden={!open} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="min-h-0 overflow-hidden pt-3">
        {/* No card round it: the body stands on a soft glow that fades into the page, and the text under it sits on the page itself. */}
        <section aria-label="Your body">
          {/* A thin bar above the body, not on it, so the buttons never cover anything. */}
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">Your body</h2>
            <div className="flex items-center gap-2">
              {settled && <HIconButton icon="play" label="Replay the tour" onClick={tour.replay} />}
              <HIconButton icon="shrink" label="Minimise the body preview" onClick={() => bodyDock.setOpen(false)} />
              <HIconButton icon="expand" label="Open the body full size" onClick={onOpen} />
            </div>
          </div>

          {/* The one 3D canvas is here while the preview is open, and in the thumbnail while it is not: an empty stage holds the height as it folds.
              In the tour the body slides to the left (its stage narrows) and the panel takes the right. */}
          <div className="relative mt-1">
            {open ? (
              <BodyCanvas
                looks={paint.looks}
                pins={paint.pins}
                selected={step?.region ?? null}
                onPick={pick}
                onPin={toggleFocus}
                rotate={touring}
                intro
                className={`body-stage-open h-[clamp(260px,40vh,360px)] transition-[width] duration-700 ease-in-out motion-reduce:transition-none ${touring ? 'w-[46%]' : 'w-full'}`}
                unavailableText="The 3D view is not available on this device."
              />
            ) : (
              <div className="body-stage body-stage-open h-[clamp(260px,40vh,360px)]" />
            )}
            {open && tour.phase === 'intro' && (
              <p className="tour-in pointer-events-none absolute inset-x-0 bottom-2 m-0 text-center text-sm text-ink-2">
                <span>A quick look at your day</span>
              </p>
            )}
            {open && <TourPanel tour={tour} />}
          </div>

          {/* The rest unfolds once the tour is over (or skipped). */}
          <div inert={!settled} className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out motion-reduce:transition-none ${settled ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-col gap-3 pb-1 pt-3">
                <LayerPills className="-mx-5 px-5" />
                {/* The story: the words for the glows. Each figure in it is one of them, and a tap on either does the same thing. */}
                {layer === 'overview' && tale.length > 0 && (
                  <div>
                    <p className="text-base leading-7 text-ink">
                      {tale.map((p, i) =>
                        p.driver ? (
                          <button
                            key={i}
                            type="button"
                            aria-pressed={pickedFocus === p.region}
                            onClick={() => toggleFocus(p.region)}
                            className={`rounded-md px-1.5 py-0.5 font-semibold ${
                              p.tone === 'watch'
                                ? 'bg-[color-mix(in_srgb,var(--pin-watch)_14%,transparent)] text-[var(--pin-watch)]'
                                : 'bg-[color-mix(in_srgb,var(--pin-good)_14%,transparent)] text-[var(--pin-good)]'
                            } ${pickedFocus === p.region ? 'shadow-[0_0_0_1.5px_currentColor]' : ''}`}
                          >
                            {numbers.get(p.region) && (
                              <span aria-hidden="true" className="mr-1 inline-flex size-[1.125rem] items-center justify-center rounded-full bg-current align-[-0.1em]">
                                <span className="text-[0.6875rem] font-bold leading-none text-[var(--bg)]">{numbers.get(p.region)}</span>
                              </span>
                            )}
                            {p.text}
                          </button>
                        ) : (
                          <span key={i}>{p.text}</span>
                        ),
                      )}
                    </p>
                    {focused && (
                      <p className="mt-2 text-sm text-ink-2" aria-live="polite">
                        {`${focused.title} · ${REGION[focused.region].label}: ${focused.value}, ${focused.note}.`}
                      </p>
                    )}
                  </div>
                )}
                {needs && dom ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <p className="min-w-0 flex-1 basis-48 text-sm text-ink-2">{dom.why}</p>
                    <HButton onClick={() => runBodyAction(dom.action, openSheet)}>{dom.actionLabel}</HButton>
                  </div>
                ) : layer === 'overview' && tale.length > 0 ? null : (
                  <p className="text-sm text-ink">
                    {layer === 'notes' && noted.length
                      ? `Marked on your body: ${noted.join(', ')}. Tap a part to see the notes.`
                      : names.length
                        ? `Worth a look: ${names.join(', ')}. Open the body for the reasons.`
                        : 'Nothing stands out. Tap a part to see what is behind its colour.'}
                  </p>
                )}
                {layer === 'overview' && data && <DayRibbon data={data} drivers={st.drivers} numbers={numbers} focus={pickedFocus} onFocus={toggleFocus} />}
                <p className="text-xs text-ink-2">{known ? `${known} of ${REGIONS.length} parts have data behind them` : 'No parts have data behind them yet'}</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
