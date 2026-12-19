import { haptics } from '../../core/haptics'
import { LAYERS } from '../../data/layers'
import { bodyUi, useBodyUi } from './bodyState'

/** What to show on the body (Overview, Nutrition, Activity, Recovery, Notes). Shared by Home and the full page: both follow one choice. */
export function LayerPills({ className = '' }: { className?: string }) {
  const { layer } = useBodyUi()
  return (
    <div
      role="group"
      aria-label="What to show on the body"
      className={`flex gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {LAYERS.map((l) => (
        <button
          key={l.id}
          type="button"
          aria-pressed={layer === l.id}
          onClick={() => {
            if (layer === l.id) return
            haptics.select()
            bodyUi.setLayer(l.id)
          }}
          className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-medium shadow-[0_0_0_1px_var(--ring)] backdrop-blur transition-colors duration-200 motion-reduce:transition-none ${
            layer === l.id ? 'bg-btn text-btn-ink' : 'bg-surface/85 text-ink'
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}
