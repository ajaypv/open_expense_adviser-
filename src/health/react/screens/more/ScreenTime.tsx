import { App } from '@capacitor/app'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { ScreenTime, formatScreenTime, screenTimeSupported, type ScreenTimeDay } from '@/native/screenTime'

export function ScreenTimeCard() {
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="screen-time-title" className="ai-scope rounded-3xl border border-border-button-default bg-background-primary-default p-4">
      <h2 id="screen-time-title" className="text-title-3-semibold text-text-primary">Screen time</h2>
      <p className="mt-2 text-body-2-regular text-text-secondary">See which apps you use and for how long. Read from Android only when this view is open.</p>
      <Button variant="secondary" className="mt-3 min-h-11 text-body-medium" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide screen time' : 'View screen time'}
      </Button>
      {open && <ScreenTimeDetails />}
    </section>
  )
}

function ScreenTimeDetails() {
  const supported = screenTimeSupported()
  const [daysAgo, setDaysAgo] = useState(0)
  const [access, setAccess] = useState<boolean | null>(null)
  const [data, setData] = useState<ScreenTimeDay | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [settingsBusy, setSettingsBusy] = useState(false)
  const generation = useRef(0)
  const mounted = useRef(false)

  const refresh = useCallback(async () => {
    if (!supported) return
    const request = ++generation.current
    setLoading(true)
    setData(null)
    setError('')
    try {
      const status = await ScreenTime.status()
      if (!mounted.current || request !== generation.current) return
      setAccess(status.access)
      if (!status.supported) throw new Error('Screen time is unavailable in this Android build.')
      if (status.access) {
        const next = await ScreenTime.readDay({ daysAgo })
        if (mounted.current && request === generation.current) setData(next)
      }
    } catch (e) {
      if (mounted.current && request === generation.current) {
        setError(e instanceof Error ? e.message : 'Could not read Android screen time.')
      }
    } finally {
      if (mounted.current && request === generation.current) setLoading(false)
    }
  }, [supported, daysAgo])

  useEffect(() => {
    let disposed = false
    mounted.current = true
    void refresh()
    if (!supported) return () => { mounted.current = false }
    const listener = App.addListener('appStateChange', ({ isActive }) => {
      if (disposed) return
      if (isActive) void refresh()
      else {
        ++generation.current
        setData(null)
      }
    })
    void listener.catch((e: unknown) => {
      if (!disposed) setError(e instanceof Error ? e.message : 'Could not watch for changes to Usage Access. Use Refresh.')
    })
    return () => {
      disposed = true
      mounted.current = false
      ++generation.current
      void listener.then(handle => handle.remove()).catch((e: unknown) => console.error('Screen time listener cleanup failed', e))
    }
  }, [refresh, supported])

  async function openSettings() {
    setSettingsBusy(true)
    setError('')
    setData(null)
    try {
      await ScreenTime.openAccessSettings()
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Could not open Android Usage Access settings.')
    } finally {
      if (mounted.current) setSettingsBusy(false)
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <p className="text-body-2-regular text-text-secondary">App names and usage times stay on this device. Not saved by this app, uploaded, or included in AI summaries or exports. No notification or accessibility access is needed.</p>
      {!supported ? (
        <p role="status" className="text-body-regular text-text-secondary">Available in the Android app. Browsers and iPhones cannot provide Android app usage. No sample usage is shown.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Screen time day">
            <Button variant={daysAgo === 0 ? 'primary' : 'secondary'} className="min-h-11 text-body-medium" aria-pressed={daysAgo === 0} onClick={() => setDaysAgo(0)}>Today</Button>
            <Button variant={daysAgo === 1 ? 'primary' : 'secondary'} className="min-h-11 text-body-medium" aria-pressed={daysAgo === 1} onClick={() => setDaysAgo(1)}>Yesterday</Button>
            <Button variant="secondary" className="min-h-11 text-body-medium" disabled={loading} onClick={() => void refresh()}>Refresh screen time</Button>
          </div>
          {access === false && <p className="text-body-regular text-text-secondary">Allow Usage Access for Alifebook in Android Settings, then return here. You can revoke access there at any time.</p>}
          <Button variant="secondary" className="min-h-11 self-start text-body-medium" disabled={settingsBusy} onClick={() => void openSettings()}>
            {access ? 'Manage Usage Access' : 'Allow Usage Access'}
          </Button>
          {loading && <p role="status" className="text-body-regular text-text-secondary">Reading Android usage...</p>}
          {error && <p role="alert" className="text-body-regular text-text-error-primary">{error}</p>}
          {data && (
            <>
              <div>
                <p className="text-body-medium text-text-secondary">{daysAgo === 0 ? 'Today' : 'Yesterday'} · {new Date(data.start).toLocaleDateString(undefined, { timeZone: data.timeZone, month: 'short', day: 'numeric' })}</p>
                <p className="text-title-1-medium text-text-primary">{formatScreenTime(data.totalMs)}</p>
                <p className="text-caption-1-regular text-text-tertiary">Estimated active app time · {data.timeZone}</p>
              </div>
              {data.apps.length === 0 ? (
                <p role="status" className="text-body-regular text-text-secondary">No app activity was reported for this day. Android may not have retained its usage history.</p>
              ) : (
                <ol aria-label="App usage" className="divide-y divide-separator-border">
                  {data.apps.map(app => (
                    <li key={app.packageName} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="break-words text-body-medium text-text-primary"><bdi>{app.label}</bdi></p>
                        {app.label !== app.packageName && <p dir="ltr" className="break-all text-start text-caption-1-regular text-text-tertiary">{app.packageName}</p>}
                      </div>
                      <span className="shrink-0 text-body-medium text-text-primary">{formatScreenTime(app.durationMs)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-caption-1-regular text-text-tertiary">Based on Android foreground activity events, not background music or downloads. Split-screen apps can overlap; the total counts that time once. Launcher and system apps may appear. Missing events can make this differ from Digital Wellbeing.</p>
            </>
          )}
        </>
      )}
    </div>
  )
}
