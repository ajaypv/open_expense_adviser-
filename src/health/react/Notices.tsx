import { cx } from '@/utils/cx'
import { Capacitor } from '@capacitor/core'
import { Health } from '../data/health'
import { toast } from '../core/notify'
import { HButton, HCard } from './ui'
import { useHealth } from './HealthProvider'
import { HOME_PARTS, homeOrder, useHomeLayout, type HomeKey } from './screens/home/homeLayout'

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata'

const TALL: Partial<Record<HomeKey, string>> = { rings: 'h-60', pager: 'h-40', quick: 'h-14' }

export function HomeTabsGhost() {
  return (
    <div className="inline-flex items-center rounded-full bg-surface-2 p-0.5 shadow-[inset_0_0_0_1px_var(--ring)]" aria-hidden="true">
      {['Timeline', 'Overview', 'Next'].map((t) => (
        <span key={t} className={'inline-flex min-h-10 items-center rounded-full px-3 text-[0.8125rem] font-semibold ' + (t === 'Overview' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{t}</span>
      ))}
    </div>
  )
}

export function HomeSkeleton() {
  const order = homeOrder(useHomeLayout()).filter((k) => k !== 'body')
  return (
    <div role="status" aria-busy="true" aria-label="Loading your health data" className="flex flex-col gap-2">
      <div aria-hidden="true" className="my-2 h-6 w-32 rounded-full bg-background-secondary-default" />
      {order.map((k) => (
        <div key={k} aria-hidden="true" className={cx('rounded-3xl bg-background-secondary-default px-4 py-3 text-body-2-medium text-text-secondary', TALL[k] ?? 'h-12')}>
          {HOME_PARTS.find((p) => p.key === k)?.label}
        </div>
      ))}
    </div>
  )
}
/** What the Health side says instead of its screens while it has nothing to show: starting, no Health Connect, not connected, or an error. */
export function HealthNotice() {
  const health = useHealth()
  if (health.status === 'starting' || health.status === 'syncing') {
    return (
      <div role="status" aria-busy="true" aria-label="Loading your health data" className="flex flex-col gap-3">
        <div aria-hidden="true" className="flex flex-col gap-3 opacity-70">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-surface-2" />
          ))}
        </div>
      </div>
    )
  }
  if (health.status === 'unavailable') {
    // The phone's own Health Connect is missing or old (Android 13 and lower keep it in Google Play; 14 and up have it built in and updated by Play).
    const needsApp = /install|update/i.test(health.message)
    if (needsApp && Capacitor.isNativePlatform()) {
      return (
        <Notice
          title="Install Health Connect"
          text="Health Connect is the free Google app that keeps your steps, sleep and heart rate in one place on this phone. Install or update it, then come back: this page checks again by itself."
          action={
            <div className="flex flex-wrap gap-2">
              <HButton onClick={() => window.open(PLAY_URL, '_blank', 'noopener')}>Get Health Connect</HButton>
              <HButton tone="soft" onClick={() => void health.recheck()}>I installed it</HButton>
            </div>
          }
        />
      )
    }
    return <Notice title="Health Connect is not available" text={health.message} />
  }
  if (health.status === 'needs-access') {
    return (
      <Notice
        title="Connect Health Connect"
        text="Health Connect is installed. Allow the app to read your steps, heart rate, sleep and workouts: tap Allow and switch the data on. Everything stays on this phone. If the prompt does not appear, turn it on in Health Connect's own settings under App permissions."
        action={
          <div className="flex flex-wrap gap-2">
            <HButton onClick={() => void health.connect()}>Allow access</HButton>
            <HButton tone="soft" onClick={() => void Health.openHealthConnectSettings().catch(() => toast('Open Health Connect from your phone settings.'))}>Open Health Connect</HButton>
          </div>
        }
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
