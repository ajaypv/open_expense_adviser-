/**
 * The first thing on Home: the 3D body. It shows what the app knows (coloured parts) and what it does not (faint outlines with blue
 * beacons on the parts the best next step would light up), and one button for that next step. Tapping a part, or the expand button, opens
 * the full page (`onOpen`, the 'body' sheet).
 */
import { Card } from '@heroui/react/card'
import { useCallback, useEffect, useMemo } from 'react'
import { haptics } from '../../core/haptics'
import type { Domain, DomainId } from '../../data/gaps'
import type { Layer } from '../../data/layers'
import { REGION, REGIONS } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { activeNotes } from '../../data/records'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HButton, HIconButton } from '../ui'
import { registerRecordActions, runBodyAction } from './actions'
import { BodyCanvas } from './BodyCanvas'
import { bodyPaint, bodyState, bodyUi, useBodyUi } from './bodyState'
import { LayerPills } from './LayerPills'

const LAYER_DOMAIN: Partial<Record<Layer, DomainId>> = { nutrition: 'food', activity: 'activity', recovery: 'sleep', notes: 'notes' }

export function BodyPreview({ onOpen }: { onOpen: () => void }) {
  const { data, version } = useHealth()
  const { openSheet } = useHealthUi()
  const { layer } = useBodyUi()
  const st = useMemo(() => {
    void version // a meal, a note or a medicine changed elsewhere: work the colours out again
    return bodyState(data, layer)
  }, [data, layer, version])
  const paint = useMemo(() => bodyPaint(st, layer), [st, layer])

  useEffect(() => registerRecordActions(openSheet), [openSheet])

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
    <Card className="overflow-hidden p-0">
      <section aria-label="Your body">
        <BodyCanvas
          looks={paint.looks}
          pins={paint.pins}
          selected={null}
          onPick={pick}
          intro
          className="h-[clamp(260px,40vh,360px)]"
          unavailableText="The 3D view is not available on this device."
        >
          <div className="absolute left-2.5 right-16 top-2.5 z-10">
            <LayerPills />
          </div>
          <div className="absolute right-2 top-1.5 z-10">
            <HIconButton icon="expand" label="Open the body full size" onClick={onOpen} />
          </div>
        </BodyCanvas>
        <div className="flex flex-col gap-3 p-4">
          {needs && dom ? (
            <>
              <p className="text-ink">{dom.why}</p>
              <HButton onClick={() => runBodyAction(dom.action, openSheet)}>{dom.actionLabel}</HButton>
            </>
          ) : (
            <p className="text-ink">
              {layer === 'notes' && noted.length
                ? `Marked on your body: ${noted.join(', ')}. Tap a part to see the notes.`
                : names.length
                  ? `Worth a look: ${names.join(', ')}. Open the body for the reasons.`
                  : 'Nothing stands out. Tap a part to see what is behind its colour.'}
            </p>
          )}
          <p className="text-sm text-ink-2">{known ? `${known} of ${REGIONS.length} parts have data behind them` : 'No parts have data behind them yet'}</p>
        </div>
      </section>
    </Card>
  )
}
