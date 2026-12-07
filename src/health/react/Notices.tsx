import { Loader } from '../../components/motion/loader'
import { TextShimmer } from '../../components/motion/text-shimmer'
import { HButton, HCard } from './ui'
import { useHealth } from './HealthProvider'

/** What the Health side says instead of its screens while it has nothing to show: starting, no Health Connect, not connected, or an error. */
export function HealthNotice() {
  const health = useHealth()
  if (health.status === 'starting' || health.status === 'syncing') {
    return (
      <div role="status" aria-busy="true" aria-label="Loading your health data" className="flex flex-col gap-3">
        <div className="flex items-center justify-center gap-3 py-6 text-ink-2">
          <span aria-hidden="true" className="flex">
            <Loader variant="spinner" size={22} className="text-ink-2" />
          </span>
          <TextShimmer>{health.status === 'syncing' ? 'Reading your health data…' : 'Getting ready…'}</TextShimmer>
        </div>
        <div aria-hidden="true" className="flex flex-col gap-3 opacity-70">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-surface-2" />
          ))}
        </div>
      </div>
    )
  }
  if (health.status === 'unavailable') return <Notice title="Health Connect is not available" text={health.message} />
  if (health.status === 'needs-access') {
    return (
      <Notice
        title="Connect Health Connect"
        text="Allow the app to read your steps, heart rate, sleep and workouts. Everything stays on this phone."
        action={<HButton onClick={() => void health.connect()}>Connect</HButton>}
      />
    )
  }
  return (
    <Notice
      title="Could not read your health data"
      text={health.message}
      action={
        <HButton tone="soft" onClick={() => void health.refresh()}>
          Try again
        </HButton>
      }
    />
  )
}

function Notice({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <HCard>
      <div className="flex flex-col items-start gap-3 p-1">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <p className="text-ink-2">{text}</p>
        {action}
      </div>
    </HCard>
  )
}
