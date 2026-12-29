import { RiAddLine, RiArrowDownSLine, RiArrowUpSLine, RiSubtractLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../../core/haptics'
import { HSheet } from '../../ui'
import { HOME_PARTS, resetLayout, saveLayout, useHomeLayout, type HomeKey } from './homeLayout'

const label = new Map(HOME_PARTS.map((p) => [p.key, p]))

const action = 'size-11 shrink-0 rounded-full text-text-primary outline-none disabled:opacity-30 focus-visible:ring-2 focus-visible:ring-border-focus-ring'

function Group({ title, keys, shown, onMove, onToggle }: { title: string; keys: HomeKey[]; shown: boolean; onMove: (k: HomeKey, dir: -1 | 1) => void; onToggle: (k: HomeKey, show: boolean) => void }) {
  return (
    <section aria-label={title}>
      <h3 className="text-caption-1-medium text-text-secondary">{title}</h3>
      <ul className="divide-y divide-separator-border">
        {keys.length === 0 && <li className="py-3 text-body-2-regular text-text-secondary">Nothing is on Home. Add a section below.</li>}
        {keys.map((k, i) => {
          const p = label.get(k)!
          return (
            <li key={k} className="flex items-center py-1">
              <div className="min-w-0 flex-1">
                <span className="block text-body-2-medium text-text-primary">{p.label}</span>
                {!shown && <span className="block text-caption-1-regular text-text-secondary">{p.sub}</span>}
              </div>
              {shown && (
                <>
                  <Button variant="ghost" size="icon" aria-label={`Move ${p.label} up`} disabled={i === 0} onClick={() => onMove(k, -1)} className={action}>
                    <RiArrowUpSLine aria-hidden="true" className="size-5" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Move ${p.label} down`} disabled={i === keys.length - 1} onClick={() => onMove(k, 1)} className={action}>
                    <RiArrowDownSLine aria-hidden="true" className="size-5" />
                  </Button>
                </>
              )}
              <Button variant="secondary" size="icon" aria-label={`${shown ? 'Remove' : 'Add'} ${p.label}`} onClick={() => onToggle(k, !shown)} className={action}>
                {shown ? <RiSubtractLine aria-hidden="true" className="size-5" /> : <RiAddLine aria-hidden="true" className="size-5" />}
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Customise Home: what shows under the day strip and in what order. Every change is saved at once. */
export function LayoutSheet({ onClose }: { onClose: () => void }) {
  const layout = useHomeLayout()
  const on = layout.order.filter((k) => k !== 'body' && !layout.hidden.includes(k))
  const off = layout.order.filter((k) => k !== 'body' && layout.hidden.includes(k))

  const commit = (next: typeof layout) => {
    haptics.select()
    saveLayout(next)
  }
  const move = (k: HomeKey, dir: -1 | 1) => {
    const i = on.indexOf(k)
    const j = i + dir
    if (j < 0 || j >= on.length) return
    const other = on[j]
    commit({ order: layout.order.map((key) => key === k ? other : key === other ? k : key), hidden: layout.hidden })
  }
  const toggle = (k: HomeKey, show: boolean) => commit({ order: layout.order, hidden: show ? layout.hidden.filter((x) => x !== k) : [...layout.hidden, k] })

  return (
    <HSheet open onClose={onClose} title="Customise Home" className="ai-scope">
      <p className="mb-3 text-caption-1-regular text-text-secondary">Reorder or hide sections. Changes save automatically.</p>
      <div className="grid gap-4">
        <Group title="On Home" keys={on} shown onMove={move} onToggle={toggle} />
        {off.length > 0 && <Group title="Not on Home" keys={off} shown={false} onMove={move} onToggle={toggle} />}
      </div>
      <div className="mt-4">
        <Button variant="secondary" className="min-h-11 w-full rounded-xl text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" onClick={resetLayout}>
          Reset to default
        </Button>
      </div>
    </HSheet>
  )
}
