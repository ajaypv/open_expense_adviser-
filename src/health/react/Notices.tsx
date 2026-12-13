import { Footprints, Heart, Moon } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { Health } from '../data/health'
import { toast } from '../core/notify'
import { HButton, HCard } from './ui'
import { useHealth } from './HealthProvider'
import { HOME_PARTS, homeOrder, useHomeLayout, type HomeKey } from './screens/home/homeLayout'

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata'

const TALL: Partial<Record<HomeKey, string>> = { rings: 'h-56', pager: 'h-40', vitality: 'h-44', week: 'h-36', upnext: 'h-32' }

/** Home before its data has arrived: every section is already on the page, each as a card with its own name, and fills in when its data is read. */
export function HomeTabsGhost() {
  return (
    <div className="inline-flex items-center rounded-full bg-surface-2 p-0.5 shadow-[inset_0_0_0_1px_var(--ring)]" aria-hidden="true">
      {['Timeline', 'Overview', 'Next'].map((t) => (
        <span key={t} className={'inline-flex min-h-10 items-center rounded-full px-3 text-[0.8125rem] font-semibold ' + (t === 'Overview' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{t}</span>
      ))}
    </div>
  )
}

const ROWS = [
  { name: 'Sleep', Icon: Moon },
  { name: 'Recovery', Icon: Heart },
  { name: 'Activity', Icon: Footprints },
]

export function HomeSkeleton() {
  const order = homeOrder(useHomeLayout()).filter((k) => k !== 'body' && k !== 'rings')
  const pulse = 'animate-pulse motion-reduce:animate-none'
  return (
    <div role="status" aria-busy="true" aria-label="Loading your health data" className="flex flex-col gap-3">
      <header className="mt-5">
        <h1 className="text-[1.75rem] font-medium leading-tight tracking-tight text-ink">Today at a glance</h1>
        <time className="mt-1 block text-[0.9375rem] text-ink-2">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</time>
      </header>
      <div aria-hidden="true" className={'h-48 rounded-3xl bg-surface-2/60 ' + pulse} />
      <section aria-label="Today" className="rounded-3xl bg-surface-2 p-5">
        <p className="text-[1.375rem] font-medium text-ink">Today</p>
        <div className="mt-3 flex items-center gap-4">
          <div aria-hidden="true" className={'size-[8.5rem] shrink-0 rounded-full bg-surface/70 ' + pulse} />
          <div className="grid min-w-0 flex-1 gap-3">
            {ROWS.map(({ name, Icon }) => (
              <div key={name}>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-surface/70 text-ink"><Icon className="size-3.5" /></span>
                  <span className="flex-1 text-[0.9375rem] text-ink">{name}</span>
                  <span aria-hidden="true" className={'h-4 w-8 rounded-md bg-surface/70 ' + pulse} />
                </div>
                <div aria-hidden="true" className={'mt-2 h-1.5 rounded-full bg-surface/70 ' + pulse} />
              </div>
            ))}
          </div>
        </div>
      </section>
      {order.map((k) => (
        <section key={k} className="rounded-3xl bg-surface-2 p-4">
          <p className="text-sm font-semibold text-ink-2">{HOME_PARTS.find((p) => p.key === k)?.label}</p>
          <div aria-hidden="true" className={'mt-3 rounded-2xl bg-surface/70 ' + pulse + ' ' + (TALL[k] ?? 'h-20')} />
        </section>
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
