import { haptics } from '../../../core/haptics'
import { HealthIcon } from '../../../ui/HealthIcon'
import { HButton, HSheet } from '../../ui'
import { HOME_PARTS, resetLayout, saveLayout, useHomeLayout, type HomeKey } from './homeLayout'

const label = new Map(HOME_PARTS.map((p) => [p.key, p]))

const pill = 'min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold active:opacity-80'

function Group({ title, keys, shown, onMove, onToggle }: { title: string; keys: HomeKey[]; shown: boolean; onMove: (k: HomeKey, dir: -1 | 1) => void; onToggle: (k: HomeKey, show: boolean) => void }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 text-sm font-semibold text-ink-2">{title}</h3>
      <ul className="rounded-3xl bg-surface-2 px-3">
        {keys.length === 0 && <li className="py-3 text-[0.9375rem] text-ink-2">{shown ? 'Nothing is on Home. Add a section below.' : 'Everything is on Home.'}</li>}
        {keys.map((k, i) => {
          const p = label.get(k)!
          return (
            <li key={k} className="flex items-center gap-2 border-b border-line py-2.5 last:border-b-0">
              <div className="min-w-0 flex-1">
                <b className="block font-semibold text-ink">{p.label}</b>
                <small className="block text-sm text-ink-2">{p.sub}</small>
              </div>
              {shown && (
                <>
                  <button
                    type="button"
                    aria-label={`Move ${p.label} up`}
                    disabled={i === 0}
                    onClick={() => onMove(k, -1)}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink disabled:opacity-35"
                  >
                    <span className="-rotate-90">
                      <HealthIcon name="chevron" size={18} />
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${p.label} down`}
                    disabled={i === keys.length - 1}
                    onClick={() => onMove(k, 1)}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink disabled:opacity-35"
                  >
                    <span className="rotate-90">
                      <HealthIcon name="chevron" size={18} />
                    </span>
                  </button>
                </>
              )}
              <button type="button" aria-label={`${shown ? 'Remove' : 'Add'} ${p.label}`} onClick={() => onToggle(k, !shown)} className={`${pill} ${shown ? 'bg-surface text-ink' : 'bg-btn text-btn-ink'}`}>
                {shown ? 'Remove' : 'Add'}
              </button>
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
  const on = layout.order.filter((k) => !layout.hidden.includes(k))
  const off = layout.order.filter((k) => layout.hidden.includes(k))

  const commit = (next: typeof layout) => {
    haptics.select()
    saveLayout(next)
  }
  const move = (k: HomeKey, dir: -1 | 1) => {
    const shown = on.slice()
    const i = shown.indexOf(k)
    const j = i + dir
    if (j < 0 || j >= shown.length) return
    ;[shown[i], shown[j]] = [shown[j], shown[i]]
    commit({ order: [...shown, ...off], hidden: layout.hidden })
  }
  const toggle = (k: HomeKey, show: boolean) => commit({ order: layout.order, hidden: show ? layout.hidden.filter((x) => x !== k) : [...layout.hidden, k] })

  return (
    <HSheet open onClose={onClose} title="Customise Home">
      <p className="mb-3 text-sm text-ink-2">Choose what shows under the day strip, and in what order.</p>
      <div className="grid gap-4">
        <Group title="On Home" keys={on} shown onMove={move} onToggle={toggle} />
        <Group title="Not on Home" keys={off} shown={false} onMove={move} onToggle={toggle} />
      </div>
      <div className="mt-4">
        <HButton tone="soft" onClick={resetLayout}>
          Reset to default
        </HButton>
      </div>
    </HSheet>
  )
}
