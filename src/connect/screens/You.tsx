import { Switch } from '../../components/motion/switch'
import { haptics } from '../../health/core/haptics'
import { sounds } from '../../health/core/sounds'
import { INTERESTS, ME } from '../data'
import { useConnect } from '../store'
import { Block } from '../ui'

/** You: how you appear to others. What you do, whether you can be found, and a plain account of what is shared and what is not. */
export default function You() {
  const { interests, toggleInterest, visible, setVisible, waved, joined } = useConnect()
  return (
    <div className="space-y-7">
      <section className="flex items-center gap-4 rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
        <span
          className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[var(--c-accent)] text-xl font-bold text-[var(--c-accent-ink)]"
          aria-hidden="true"
        >
          Y
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{ME.name}</p>
          <p className="truncate text-sm text-ink-2">{ME.area}</p>
          <p className="mt-1 text-xs tabular-nums text-ink-2">
            {waved.size} waved · {joined.size} {joined.size === 1 ? 'plan' : 'plans'}
          </p>
        </div>
      </section>

      <Block title="What you do" hint="This is how you are matched with people and plans.">
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((i) => {
            const on = interests.includes(i.id)
            return (
              <button
                key={i.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  haptics.select()
                  toggleInterest(i.id)
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-[background-color,color,box-shadow,transform] duration-200 active:scale-95 motion-reduce:transition-none"
                style={
                  on
                    ? { background: i.color, color: '#fff', boxShadow: `0 4px 14px color-mix(in oklab, ${i.color} 40%, transparent)` }
                    : { background: 'var(--surface)', color: 'var(--ink)', boxShadow: '0 0 0 1px var(--ring)' }
                }
              >
                <span className="size-2 rounded-full" style={{ background: on ? '#fff' : i.color }} aria-hidden="true" />
                {i.label}
              </button>
            )
          })}
        </div>
      </Block>

      <Block title="Who can find you">
        <div className="overflow-hidden rounded-3xl bg-surface shadow-[0_0_0_1px_var(--ring)]">
          <div className="flex items-center justify-between gap-4 p-4">
            <span className="min-w-0">
              <span className="block font-semibold">Show me on the map</span>
              <span className="mt-0.5 block text-sm text-ink-2">{visible ? 'People near you can see you and wave.' : 'You can look, but nobody can see you.'}</span>
            </span>
            <Switch className="ai-scope" sound={sounds.enabled()} checked={visible} onCheckedChange={setVisible} ariaLabel="Show me on the map" />
          </div>
        </div>
        <ul className="mt-3 space-y-2 px-1 text-sm text-ink-2">
          <li>Others see a rounded distance, such as “about 1 km”, never your exact spot.</li>
          <li>Your name, the activities you picked and your usual times. Nothing from Money or Health.</li>
          <li>You decide who you talk to: nobody can message you before you wave back.</li>
        </ul>
      </Block>

      <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink-2">
        This is a preview with sample people. Nothing you do here is sent anywhere or saved, and your location is not read yet.
      </p>
    </div>
  )
}
