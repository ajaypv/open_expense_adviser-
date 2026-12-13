import { useEffect, useReducer, useState } from 'react'
import { TimeField } from '../../../../ui/TimeField'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { askPermission } from '../../../core/reminders'
import { errText } from '../../../core/util'
import { gatewayKey } from '../../../data/gemini'
import { KINDS, STYLES, saveVoicePrefs, sendTestReminder, syncVoiceReminders, voicePrefs, voiceRemindersAvailable, type VoiceKind, type VoicePrefs, type VoiceStyle } from '../../../data/voiceReminders'
import { VoiceReminders, type VoiceReminderStatus } from '../../../../native/voiceReminders'
import { useHealth } from '../../HealthProvider'
import { HButton, HCard, HCardHead, HSegmented } from '../../ui'
import { Small, Switch } from './common'

const when = (ms: number) =>
  new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/**
 * Reminders the AI writes and says aloud: how often (every so many hours inside your active hours, or at the moments of your usual day), what about
 * (water, moving, logging a meal, winding down, a coach check-in), in what tone, and whether to say it in your chosen voice (below, under AI). They are
 * planned ahead while the app is open and set with Android, so they arrive on their own with the app closed and the phone locked.
 */
export function VoiceRemindersCard() {
  const { data } = useHealth()
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const [status, setStatus] = useState<VoiceReminderStatus | null>(null)
  const [busy, setBusy] = useState<'test' | 'plan' | null>(null)
  const available = voiceRemindersAvailable()
  const p = voicePrefs()
  const hasKey = !!gatewayKey.get()

  const refresh = () => void VoiceReminders.status().then(setStatus).catch(() => setStatus(null))
  useEffect(() => {
    if (available) refresh()
  }, [available, p.on])

  const change = (next: VoicePrefs, plan = true) => {
    saveVoicePrefs(next)
    bump()
    if (plan) void syncVoiceReminders(data, true).then(refresh)
  }

  const turnOn = async (on: boolean) => {
    haptics.tap()
    if (on && !(await askPermission())) {
      toast('Allow notifications for this app in Android settings first.')
      bump()
      return
    }
    change({ ...p, on })
  }

  const setKind = (k: VoiceKind, v: boolean) => change({ ...p, kinds: { ...p.kinds, [k]: v } })

  async function test() {
    setBusy('test')
    try {
      const { voiced } = await sendTestReminder(data)
      toast(voiced ? 'A test reminder is on its way, with its voice.' : p.speak && !hasKey ? 'A test reminder is on its way. Add your AI Gateway key to give it a voice.' : 'A test reminder is on its way.')
    } catch (e) {
      toast(`Could not send the test. ${errText(e)}`)
    } finally {
      setBusy(null)
    }
  }
  async function plan() {
    setBusy('plan')
    try {
      await syncVoiceReminders(data, true)
      refresh()
      toast('Planned again for the next day.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <HCard>
      <HCardHead icon="play" label="AI voice reminders" />
      {!available ? (
        <p className="mt-2 text-ink-2">Voice reminders work in the Android app. In a browser they are not available.</p>
      ) : (
        <>
          <div className="mt-1 flex flex-col divide-y divide-line">
            <Switch
              label="Reminders the AI writes and says aloud"
              detail="Short reminders made from your own day, spoken in your voice of choice. They come on their own, with the app closed and the phone locked."
              checked={p.on}
              onChange={(v) => void turnOn(v)}
            />
          </div>

          {p.on && (
            <div className="mt-3 flex flex-col gap-4">
              <div>
                <p className="mb-1.5 text-sm font-medium text-ink">When</p>
                <HSegmented<VoicePrefs['mode']> label="When to remind" options={[['interval', 'Every few hours'], ['day', 'Through my day']]} value={p.mode} onChange={(mode) => change({ ...p, mode })} />
                {p.mode === 'interval' ? (
                  <>
                    <div className="mt-2">
                      <HSegmented<`${VoicePrefs['everyHours']}`> label="Hours between reminders" options={[['1', 'Every hour'], ['2', '2 hours'], ['3', '3 hours'], ['4', '4 hours']]} value={`${p.everyHours}`} onChange={(v) => change({ ...p, everyHours: Number(v) as VoicePrefs['everyHours'] })} />
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <label htmlFor="vr-from" className="text-sm text-ink-2">From</label>
                      <TimeField id="vr-from" title="First reminder time" value={p.from} onChange={(v) => change({ ...p, from: v })} className="min-h-11 w-32 rounded-xl bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)] px-3" />
                      <label htmlFor="vr-to" className="text-sm text-ink-2">until</label>
                      <TimeField id="vr-to" title="Last reminder time" value={p.to} onChange={(v) => change({ ...p, to: v })} className="min-h-11 w-32 rounded-xl bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)] px-3" />
                    </div>
                  </>
                ) : (
                  <Small>At the moments of your usual day: your meals, a glass of water, your walk, the evening check-in and bedtime. Worked out from your own days.</Small>
                )}
              </div>

              <div>
                <p className="mb-1 text-sm font-medium text-ink">What about</p>
                <div className="flex flex-col divide-y divide-line">
                  {KINDS.map((k) => (
                    <Switch key={k.id} label={k.label} detail={k.hint} checked={p.kinds[k.id]} onChange={(v) => setKind(k.id, v)} />
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-medium text-ink">Tone</p>
                <HSegmented<VoiceStyle> label="Tone of the reminders" options={STYLES.map((s) => [s.id, s.label] as [VoiceStyle, string])} value={p.style} onChange={(style) => change({ ...p, style })} />
              </div>

              <div>
                <Switch
                  label="Say it aloud"
                  detail={hasKey ? 'In the voice chosen under AI below. It plays when the reminder arrives, at your notification volume.' : 'Needs your AI Gateway key, under AI below. Until then a reminder is written and has the phone’s usual sound.'}
                  checked={p.speak}
                  onChange={(speak) => change({ ...p, speak })}
                />
              </div>

              <div className="flex flex-col gap-1">
                {status && (
                  <Small>
                    {status.scheduled > 0 ? `${status.scheduled} reminders set. Next: ${when(status.next)}.` : 'No reminders set yet. They are planned when the app is open.'}
                  </Small>
                )}
                {status && !status.notifications && <Small>Notifications are blocked for this app. Turn them on in Android settings to hear reminders.</Small>}
                {status && !status.exactAlarms && (
                  <Small>
                    {'Android may deliver them a few minutes late. '}
                    <button type="button" onClick={() => void VoiceReminders.openExactAlarmSettings()} className="font-medium text-ink underline underline-offset-2">
                      Allow exact alarms
                    </button>
                  </Small>
                )}
                <Small>The sound follows your notification volume and Do Not Disturb. The next day is planned each time you open the app, so the words stay fresh.</Small>
              </div>

              <div className="flex gap-2">
                <HButton tone="soft" className="flex-1" disabled={busy !== null} onClick={() => void test()}>
                  {busy === 'test' ? 'Making it…' : 'Send a test now'}
                </HButton>
                <HButton tone="soft" className="flex-1" disabled={busy !== null} onClick={() => void plan()}>
                  {busy === 'plan' ? 'Planning…' : 'Plan again'}
                </HButton>
              </div>
            </div>
          )}
        </>
      )}
    </HCard>
  )
}
