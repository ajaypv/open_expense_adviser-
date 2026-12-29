import { useCallback, useEffect, useState } from 'react'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import { localCoachOn, overnightAvailable, setLocalCoach, syncOvernight } from '../../../data/overnight'
import { Overnight, type OvernightDevice, type OvernightStatus } from '../../../../native/overnight'
import { useHealth } from '../../HealthProvider'
import { HButton, HCard, HCardHead } from '../../ui'
import { Small, Switch } from './common'

const MODEL_PAGE = 'https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm'
const gb = (bytes: number) => (bytes / 1e9).toFixed(1)
const hourText = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' })

/**
 * Overnight insights (beta). The phone downloads a medical AI model once, then, while charging at night, reads your data and writes a morning note
 * for the Coach page. Everything runs in the Android app; this card only checks the phone, asks, and shows progress. It is offered only when the
 * phone has the memory for it, and it sits beside the existing AI, which keeps working as before.
 */
export function OvernightInsightsCard() {
  const { data } = useHealth()
  const [device, setDevice] = useState<OvernightDevice | null>(null)
  const [status, setStatus] = useState<OvernightStatus | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [coachLocal, setCoachLocal] = useState(localCoachOn)
  const available = overnightAvailable()

  const refresh = useCallback(async () => {
    try {
      setStatus(await Overnight.status())
    } catch { /* not there */ }
  }, [])

  useEffect(() => {
    if (!available) return
    void Overnight.device().then(setDevice).catch(() => setDevice(null))
    void refresh()
  }, [available, refresh])

  const active = status?.state === 'downloading' || status?.running
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => void refresh(), 2000)
    return () => clearInterval(t)
  }, [active, refresh])

  const run = async (job: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    haptics.tap()
    try {
      await job()
      if (done) toast(done)
    } catch (e) {
      toast(errText(e))
    } finally {
      setBusy(false)
      void refresh()
    }
  }

  const head = <HCardHead icon="play" label="Overnight insights (beta)" />

  if (!available) {
    return <HCard>{head}<p className="mt-2 text-ink-2">Overnight insights run on the phone, so they work in the Android app only.</p></HCard>
  }
  if (!device) {
    return <HCard>{head}<p className="mt-2 text-ink-2">Checking this phone…</p></HCard>
  }

  // A phone that falls short is told why and gets nothing to press.
  if (!device.supported) {
    return (
      <HCard>
        {head}
        <p className="mt-2 text-ink">
          {device.reasons.includes('ram')
            ? `Not available on this phone. It needs at least ${device.minRamGb} GB of memory (${device.recommendedRamGb} GB or more is best); this phone has ${device.ramGb} GB.`
            : 'Not available on this phone. It needs a 64-bit processor.'}
        </p>
        <Small>The model that writes the note is large and has to sit in memory beside Android and the app. The daily summary in the Coach keeps working as it does now.</Small>
      </HCard>
    )
  }

  const s = status
  const lowStorage = device.freeStorageGb < device.needStorageGb
  const downloading = s?.state === 'downloading'
  const ready = s?.state === 'ready'
  const pct = s && s.total > 0 ? Math.min(100, Math.floor((s.downloaded / s.total) * 100)) : 0
  const stage = ready ? 3 : s?.hasToken ? 2 : 1

  return (
    <HCard>
      {head}
      <p className="mt-2 text-ink-2">While your phone charges at night, an AI model on this phone reads your data and writes a short morning note for the Coach page. Nothing leaves the phone except the one-time model download.</p>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-ink-2">Memory</dt>
        <dd className="text-ink">{device.ramGb} GB on this phone · needs {device.minRamGb} GB, best {device.recommendedRamGb} GB{device.ramGb < device.recommendedRamGb ? ' (may be slow here)' : ''}</dd>
        <dt className="text-ink-2">Storage</dt>
        <dd className="text-ink">{device.freeStorageGb} GB free · needs {device.needStorageGb} GB{lowStorage ? ' (free some up first)' : ''}</dd>
        <dt className="text-ink-2">Download</dt>
        <dd className="text-ink">{device.modelGb} GB, once, on Wi-Fi only</dd>
        <dt className="text-ink-2">Runs</dt>
        <dd className="text-ink">At the hour you pick, only while charging</dd>
      </dl>

      <p className="mt-4 text-sm font-medium text-ink">Step {stage} of 3 · {stage === 1 ? 'Allow the download' : stage === 2 ? 'Download the model' : 'Turn it on'}</p>

      {!ready && !s?.hasToken && (
        <div className="mt-2 flex flex-col gap-2">
          <Small>The model is licensed by Google and Hugging Face asks you to accept it. Open the page below, log in, tap “Acknowledge license”, then create a free token (Settings → Access Tokens → read) and paste it here. It stays on this phone and is used only for the download.</Small>
          <a href={MODEL_PAGE} target="_blank" rel="noreferrer" className="min-h-11 content-center break-all text-sm text-ink underline">{MODEL_PAGE}</a>
          <input
            aria-label="Hugging Face token"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="hf_…"
            className="min-h-11 rounded-xl bg-surface-2 px-3 text-ink shadow-[inset_0_0_0_1px_var(--edge)]"
          />
          <HButton disabled={busy || !token.trim()} onClick={() => void run(async () => { await Overnight.saveToken({ token }); setToken('') })}>Save token</HButton>
        </div>
      )}

      {!ready && s?.hasToken && (
        <div className="mt-2 flex flex-col gap-2">
          {downloading || s.state === 'paused' ? (
            <>
              <div role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-btn" style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
              <Small>{gb(s.downloaded)} of {gb(s.total)} GB · {pct}%{s.state === 'paused' ? ' · waiting for Wi-Fi' : ''}</Small>
              {downloading ? (
                <HButton tone="soft" disabled={busy} onClick={() => void run(() => Overnight.cancelDownload())}>Pause</HButton>
              ) : (
                <HButton disabled={busy || lowStorage} onClick={() => void run(() => Overnight.download())}>Resume</HButton>
              )}
            </>
          ) : (
            <HButton disabled={busy || lowStorage} onClick={() => void run(() => Overnight.download(), 'Downloading on Wi-Fi. You can leave the app.')}>Download {device.modelGb} GB on Wi-Fi</HButton>
          )}
          {s.error && <p className="text-sm text-ink" role="alert">{s.error}</p>}
          <button type="button" onClick={() => void run(() => Overnight.clearToken())} className="min-h-11 self-start text-sm text-ink-2 underline">Use a different token</button>
        </div>
      )}

      {ready && s && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="flex flex-col divide-y divide-line">
            <Switch
              label="Write my morning note overnight"
              detail="Runs while the phone is charging. The note appears on the Coach page."
              checked={s.enabled}
              onChange={(on) => void run(async () => {
                if (on) { await syncOvernight(data, true); await Overnight.enable({ hour: s.hour }) } else await Overnight.disable()
              })}
            />
          </div>
          <div className="flex flex-col divide-y divide-line">
            <Switch
              label="Use this model in the Coach"
              detail="Chat answers, prescriptions and lab reports (photos and PDFs) are read on this phone and nothing is sent to the cloud. It is slower and simpler than the cloud AI, and the first answer takes a while to load the model. Meal photos and scale reports still use the cloud AI."
              checked={coachLocal}
              onChange={(on) => { setLocalCoach(on); setCoachLocal(on) }}
            />
          </div>
          <label className="flex items-center gap-3 text-sm text-ink-2">
            Start at
            <select
              aria-label="Hour to start"
              value={s.hour}
              onChange={(e) => void run(async () => { await Overnight.enable({ hour: Number(e.target.value) }) })}
              className="min-h-11 rounded-xl bg-surface-2 px-3 text-ink shadow-[inset_0_0_0_1px_var(--edge)]"
            >
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourText(h)}</option>)}
            </select>
          </label>
          <Small>
            {s.running ? 'Writing a note now…' : s.lastRun ? `Last note: ${new Date(s.lastRun).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'No note yet.'}
            {s.cpuOnly ? ' This phone uses the processor only, so it is slower.' : ''}
          </Small>
          {s.runError && <p className="text-sm text-ink" role="alert">{s.runError}</p>}
          <div className="flex flex-wrap gap-2">
            <HButton tone="soft" disabled={busy || !!s.running} onClick={() => void run(async () => { await syncOvernight(data, true); await Overnight.runNow() }, 'Started. It can take several minutes; keep the phone charging.')}>Write one now (test)</HButton>
            <HButton tone="soft" disabled={busy} onClick={() => void run(async () => { setLocalCoach(false); setCoachLocal(false); await Overnight.removeModel() }, `Removed. ${device.modelGb} GB freed.`)}>Remove the model</HButton>
          </div>
        </div>
      )}

      <p className="mt-3 text-xs text-ink-2">Beta. Written by a small AI on your phone from your own data. It can be wrong and is not medical advice.</p>
    </HCard>
  )
}
