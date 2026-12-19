/**
 * "Copy for an AI agent": the person's data as text to paste into ChatGPT, Claude, Gemini or any other agent. Choose how many days,
 * the readable summary or full JSON, whether it starts with a question for the AI and whether places are included; the text shown
 * is what gets copied, and it can be edited first. Copy uses the phone's own clipboard; Share opens the phone's share sheet.
 */
import { Clipboard } from '@capacitor/clipboard'
import { Share } from '@capacitor/share'
import { useEffect, useMemo, useRef, useState } from 'react'
import { haptics } from '../../core/haptics'
import { app } from '../../core/store'
import { toast } from '../../core/notify'
import { DEMO, NATIVE, errText } from '../../core/util'
import { approxTokens, buildExport } from '../../data/export'
import type { ExportFormat } from '../../data/export'
import { foodExport } from '../../data/makeExport'
import { journalActivityExport } from '../../data/journal/journalExport'
import { placesExport } from '../../data/places'
import type { ExportData, JournalActivityExport } from '../../data/types'
import { useHealth } from '../HealthProvider'
import { HButton, HEmpty, HSegmented, HSheet } from '../ui'
import { Switch } from '../screens/more/common'
import type { SheetViewProps } from './index'

const RANGES: [string, string][] = [
  ['1', 'Today'],
  ['7', '7 days'],
  ['30', '30 days'],
]

/** The text can be long: this is the box it is shown in. */
const box = 'min-h-48 w-full rounded-xl bg-surface-2 p-3 font-mono text-[0.8125rem] leading-5 text-ink shadow-[inset_0_0_0_1px_var(--edge)]'

export default function CopySheet({ onClose }: SheetViewProps) {
  const { days, setDays, status } = useHealth()
  const [format, setFormat] = useState<ExportFormat>('text')
  const [ask, setAsk] = useState(true)
  const [places, setPlaces] = useState(false)
  const [includeJournal, setIncludeJournal] = useState(false)
  const [journalResult, setJournalResult] = useState<{
    key: string
    totals?: JournalActivityExport
    error?: string
  }>()
  const [journalRetry, setJournalRetry] = useState(0)
  const [edit, setEdit] = useState<{ base: string; text: string } | null>(null)
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const [canShare, setCanShare] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)

  // The meals and places are read again when the sheet opens, as the old sheet did (they may have changed since the data was read).
  const base = app.exportData
  const baseGeneratedAt = base?.generatedAt
  const baseRangeDays = base?.rangeDays
  const journalKey = `${baseGeneratedAt ?? ''}:${baseRangeDays ?? ''}:${journalRetry}`
  const currentJournalResult = journalResult?.key === journalKey ? journalResult : undefined
  const journalTotals = currentJournalResult?.totals
  const journalError = currentJournalResult?.error ?? ''
  const journalLoading = includeJournal && !currentJournalResult
  const source: ExportData | null = useMemo(() => (
    base ? { ...base, places: placesExport(), food: foodExport(), journal: includeJournal ? journalTotals : undefined } : null
  ), [base, includeJournal, journalTotals])

  const hasPlaces = !!source?.places

  // The shown text follows the choices; choosing again replaces what was typed in the box, as before.
  const built = useMemo(() => (source ? buildExport(source, format, { ask, places: places && hasPlaces }) : ''), [source, format, ask, places, hasPlaces])
  const text = edit && edit.base === built ? edit.text : built
  const copied = copiedText === text
  const journalBlocked = includeJournal && (journalLoading || !!journalError)

  useEffect(() => {
    if (!includeJournal || baseRangeDays === undefined) return
    let gone = false
    void journalActivityExport(baseRangeDays)
      .then((totals) => { if (!gone) setJournalResult({ key: journalKey, totals }) })
      .catch((e: unknown) => { if (!gone) setJournalResult({ key: journalKey, error: errText(e) }) })
    return () => { gone = true }
  }, [includeJournal, baseGeneratedAt, baseRangeDays, journalRetry, journalKey])

  useEffect(() => {
    if (DEMO) return
    let gone = false
    void Share.canShare()
      .then((r) => {
        if (!gone) setCanShare(r.value)
      })
      .catch(() => { /* no share sheet here */ })
    return () => { gone = true }
  }, [])

  async function copyNow() {
    let ok = false
    try {
      // The native clipboard is the most reliable inside the Android WebView; browsers use the web API.
      if (NATIVE) await Clipboard.write({ string: text })
      else await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      area.current?.focus()
      area.current?.select()
      try {
        ok = document.execCommand('copy')
      } catch { /* fall through */ }
    }
    if (ok) {
      setCopiedText(text)
      haptics.success()
      toast('Copied. Paste it into your AI app.')
    } else {
      toast('Could not copy. Press and hold the text, then choose Copy.')
    }
  }

  async function shareNow() {
    try {
      await Share.share({ title: 'My health data', text, dialogTitle: 'Send to an AI app' })
    } catch (e) {
      // Closing the share sheet counts as a cancel, not an error.
      if (!/cancel/i.test(errText(e))) toast(`Could not share: ${errText(e)}`)
    }
  }

  const range = (source?.rangeDays ?? days) === 1 ? 'today' : `the last ${source?.rangeDays ?? days} days`
  const words = text.split(/\s+/).filter(Boolean).length

  return (
    <HSheet open onClose={onClose} title="Copy for an AI agent">
      {!source ? (
        <HEmpty title="Nothing to copy yet" text="Your health data has not been read yet. Connect Health Connect and refresh, then come back." action={<HButton tone="soft" onClick={onClose}>Close</HButton>} />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-ink">
            Paste this into ChatGPT, Claude, Gemini or any other agent. It covers <b>{range}</b>.
          </p>
          <HSegmented label="Days to include" options={RANGES} value={String(days)} onChange={(v) => setDays(Number(v))} />
          {status === 'syncing' && (
            <p role="status" className="text-sm text-ink-2">
              Reading your data for this range…
            </p>
          )}
          <HSegmented
            label="Format"
            options={[
              ['text', 'Readable summary'],
              ['json', 'Full JSON'],
            ]}
            value={format}
            onChange={setFormat}
          />
          <Switch label="Start with a question for the AI" checked={ask} onChange={setAsk} />
          {hasPlaces && <Switch label="Include places (names and times, no coordinates)" checked={places} onChange={setPlaces} />}
          <Switch
            label="Include Journal activity totals (no route points or maps)"
            checked={includeJournal}
            onChange={(on) => {
              setIncludeJournal(on)
              if (on) setJournalRetry((n) => n + 1)
            }}
          />
          {includeJournal && journalLoading && <p role="status" className="text-sm text-ink-2">Loading Journal activity totals…</p>}
          {includeJournal && journalError && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-ink">
              <span>Could not load Journal totals: {journalError}</span>
              <HButton tone="soft" onClick={() => setJournalRetry((n) => n + 1)}>Retry</HButton>
            </div>
          )}
          {includeJournal && !journalLoading && !journalError && !journalTotals && (
            <p className="text-sm text-ink-2">No Journal activities in this range.</p>
          )}
          <textarea
            ref={area}
            rows={10}
            spellCheck={false}
            aria-label="Text to copy"
            value={text}
            onChange={(e) => {
              setEdit({ base: built, text: e.target.value })
            }}
            className={box}
          />
          <p className="text-sm text-ink-2">{`About ${approxTokens(text).toLocaleString()} tokens, ${words.toLocaleString()} words. You can edit the text before copying.`}</p>
          <div className="flex flex-wrap gap-2">
            <HButton disabled={journalBlocked} onClick={() => void copyNow()}>{copied ? 'Copied ✓' : 'Copy'}</HButton>
            {canShare && (
              <HButton tone="soft" disabled={journalBlocked} onClick={() => void shareNow()}>
                Share…
              </HButton>
            )}
          </div>
        </div>
      )}
    </HSheet>
  )
}
