import { useRef, useState } from 'react'
import { saveToDownloads, shareOrDownload } from '../../../../data/exporters'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import { buildHealthBackup, healthBackupName, parseHealthBackup, restoreHealthBackup, summarize, type HealthBackup, type HealthBackupSummary } from '../../../data/healthBackup'
import { HButton, HCard, HCardHead } from '../../ui'
import { Small } from './common'

const MAX_BYTES = 200 * 1024 * 1024

/** Export and import of all Health data kept on this phone, as one file. Made and read on the phone; the AI keys are never in it. */
export function HealthBackupCard() {
  const picker = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ name: string; backup: HealthBackup; summary: HealthBackupSummary } | null>(null)

  async function exportData(how: 'download' | 'share') {
    setBusy(true)
    setError(null)
    haptics.tap()
    try {
      const json = JSON.stringify(await buildHealthBackup())
      const name = healthBackupName()
      const r = how === 'download' ? await saveToDownloads(name, 'application/json', json) : await shareOrDownload(name, 'application/json', json)
      if (r !== 'cancelled') toast(r === 'shared' ? 'Backup shared.' : 'Backup saved to your Downloads folder.')
    } catch (e) {
      setError(`Could not make the backup. ${errText(e)}`)
    } finally {
      setBusy(false)
    }
  }

  async function choose(file: File | undefined) {
    setError(null)
    setPending(null)
    if (!file) return
    if (file.size > MAX_BYTES) { setError('That file is too large to be a Health backup.'); return }
    const parsed = parseHealthBackup(await file.text())
    if (!parsed.ok) { setError(parsed.error); return }
    setPending({ name: file.name, backup: parsed.backup, summary: summarize(parsed.backup) })
  }

  async function restore(mode: 'merge' | 'replace') {
    if (!pending) return
    if (mode === 'replace' && !window.confirm('Replace all your Health data on this phone with this backup? What is here now will be removed.')) return
    setBusy(true)
    try {
      const r = await restoreHealthBackup(pending.backup, mode)
      toast(`Restored. ${r.keys} settings and records, ${r.docs} documents, ${r.rows} photos and chats.`)
      setPending(null)
      // The screens read their data when the app starts, so it is started again to show what came back.
      setTimeout(() => window.location.reload(), 900)
    } catch (e) {
      setError(`Something went wrong while restoring. ${errText(e)}`)
    } finally {
      setBusy(false)
      if (picker.current) picker.current.value = ''
    }
  }

  const s = pending?.summary
  return (
    <HCard>
      <HCardHead icon="copy" label="Export and import your health data" />
      <p className="mt-2 text-ink-2">Everything you have saved in Health on this phone as one file: your profile and goals, food and photos, weight and body scans, medicines, notes, saved records and documents, what your coach remembers, reminders and saved chats. Use it to keep a copy or to move to a new phone.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <HButton disabled={busy} onClick={() => void exportData('download')}>Export</HButton>
        <HButton tone="soft" disabled={busy} onClick={() => void exportData('share')}>Share</HButton>
      </div>
      <HButton tone="soft" className="mt-2 w-full" disabled={busy} onClick={() => picker.current?.click()}>Import from a file</HButton>
      <input ref={picker} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Health backup file" onChange={(e) => void choose(e.target.files?.[0])} />
      <Small>Your AI keys are never put in the file. The file is not encrypted, so keep it somewhere private.</Small>

      {error && <p role="alert" className="mt-3 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink">{error}</p>}

      {pending && s && (
        <div className="mt-3 rounded-2xl bg-surface-2 p-4">
          <p className="font-semibold">{pending.name}</p>
          <p className="mt-1 text-ink-2">
            {s.exportedAt ? `Made ${new Date(s.exportedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}. ` : ''}
            {s.keys} settings and records, {s.docs} document{s.docs === 1 ? '' : 's'}, {s.photos} meal photo{s.photos === 1 ? '' : 's'}, {s.chats} chat{s.chats === 1 ? '' : 's'}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <HButton disabled={busy} onClick={() => void restore('merge')}>Add what’s missing</HButton>
            <HButton tone="soft" disabled={busy} onClick={() => void restore('replace')}>Replace everything</HButton>
            <HButton tone="soft" disabled={busy} onClick={() => setPending(null)}>Cancel</HButton>
          </div>
          <Small>“Add what’s missing” keeps what is on this phone and adds the rest. “Replace everything” makes this phone match the file.</Small>
        </div>
      )}
    </HCard>
  )
}
