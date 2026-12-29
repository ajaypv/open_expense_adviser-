import { useEffect, useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { TimeField } from '@/ui/TimeField'
import { isAndroidApp } from '@/widget/native'
import { BreakReminders, type BreakSettings } from '@/native/breakReminders'
import { askPermission } from '../../../core/reminders'
import { DEMO, errText } from '../../../core/util'
import { encodeSpeech, speakLine } from '../../../data/lineAudio'
import { Switch } from './common'

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const minutes = (time: string) => {
  const [hours, mins] = time.split(':').map(Number)
  return hours * 60 + mins
}

export function BreakRemindersCard() {
  const available = isAndroidApp() && !DEMO
  const [settings, setSettings] = useState<BreakSettings | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!available) return
    let active = true
    void BreakReminders.settings().then((value) => { if (active) setSettings(value) })
      .catch((e: unknown) => { if (active) setError(`Could not read reminder settings: ${errText(e)}`) })
    return () => { active = false }
  }, [available])
  const change = (patch: Partial<BreakSettings>) => {
    setSettings((current) => current && { ...current, ...patch, applied: false })
    setStatus('')
    setError('')
  }
  const save = async (refreshVoice = false) => {
    if (!settings) return
    setBusy(true)
    setStatus('')
    setError('')
    try {
      if (settings.from >= settings.to) throw new Error('Choose an end time after the start time on the same day.')
      if ((settings.sit || settings.eyes || settings.meal) && !(await askPermission())) throw new Error('Notification permission was not granted.')
      const { applied: _applied, voiceReady, ...next } = settings
      let voiceClips: { sit: { audio: string; ext: string }; meal: { audio: string; ext: string } } | undefined
      if (next.speak && (refreshVoice || !voiceReady)) {
        setStatus('Preparing two generic voice clips…')
        const [sit, meal] = await Promise.all([
          speakLine('Change position or move for a few minutes, if comfortable.'),
          speakLine('If comfortable, consider a 10-minute walk after your meal.'),
        ])
        voiceClips = { sit: encodeSpeech(sit), meal: encodeSpeech(meal) }
      }
      await BreakReminders.configure({ ...next, ...(voiceClips ? { voiceClips } : {}) })
      setSettings({ ...next, voiceReady: voiceReady || Boolean(voiceClips), applied: true })
      setStatus('Reminder settings applied.')
    } catch (e) {
      setSettings((current) => current && { ...current, applied: false })
      setStatus('')
      setError(`Could not apply reminders: ${errText(e)}`)
    } finally { setBusy(false) }
  }
  return (
    <section aria-label="Movement and eye reminders" className="flex flex-col gap-3 rounded-3xl border border-border-button-default bg-background-primary-default p-4">
      <h2 className="text-title-3-semibold text-text-primary">Movement and eye reminders</h2>
      {!available && <p className="text-body-2-regular text-text-secondary">Available in the Android app outside demo mode.</p>}
      {available && !settings && !error && <p role="status" className="text-body-2-regular text-text-secondary">Loading reminder settings…</p>}
      {settings && <fieldset disabled={busy} className="flex flex-col gap-3">
        {([
          ['sit', 'Move every 30 minutes', 'Change position if comfortable.'],
          ['eyes', 'Eye break every 20 minutes', 'Look about 20 feet away for 20 seconds.'],
          ['meal', '10-minute walk after a meal', 'One reminder 10 minutes after logging. Nearby entries are grouped.'],
          ['speak', 'Speak movement and walk reminders', 'Eye breaks stay text-only.'],
        ] as const).map(([key, title, detail]) => (
          <Switch key={key} label={title} detail={detail} disabled={busy} checked={settings[key]} onChange={(on) => change({ [key]: on })} />
        ))}
        {settings.speak && <p className="rounded-xl bg-background-secondary-default p-3 text-caption-1-regular text-text-secondary">
          Voice setup sends two fixed sentences to the speech service using your Gateway key. No meal or health data is sent. Clips stay on this phone and work offline. Prepare them again if you change voices.
        </p>}
        {settings.speak && settings.voiceReady && <Button type="button" variant="secondary" disabled={busy} onClick={() => void save(true)} className="min-h-11 self-start rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">Prepare voice again</Button>}
        {settings.speak && !settings.voiceReady && <p className="text-caption-1-regular text-text-secondary">Save to prepare the voice. A Gateway key and internet connection are required for preparation.</p>}
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-separator-border pt-3">
          <label htmlFor="break-from" className="text-body-2-medium text-text-secondary">From</label>
          <label htmlFor="break-to" className="text-body-2-medium text-text-secondary">Until</label>
          <TimeField id="break-from" title="First break time" value={clock(settings.from)} onChange={(v) => change({ from: minutes(v) })} className="min-h-11 w-full rounded-xl border border-border-button-default bg-background-secondary-default px-2 text-body-2-medium text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
          <TimeField id="break-to" title="End of active hours" value={clock(settings.to)} onChange={(v) => change({ to: minutes(v) })} className="min-h-11 w-full rounded-xl border border-border-button-default bg-background-secondary-default px-2 text-body-2-medium text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
        </div>
        <p className="text-caption-1-regular text-text-secondary">Only during these hours. Timers don’t detect sitting or screen use. Android may delay alerts.</p>
        <Button type="button" disabled={busy} onClick={() => void save()} className="min-h-12 w-full rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">{busy ? 'Saving…' : 'Save reminder settings'}</Button>
        {!settings.applied && !error && !status && <p aria-live="polite" className="text-caption-1-regular text-text-secondary">Save to apply your changes.</p>}
      </fieldset>}
      {error && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
      {status && <p role="status" className="text-caption-1-regular text-text-secondary">{status}</p>}
    </section>
  )
}
