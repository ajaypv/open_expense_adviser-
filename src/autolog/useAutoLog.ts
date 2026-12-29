import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { attachLocation, FRESH_MS, isRecordingLocation } from '../data/location'
import { formatMoney } from '../db/money'
import { purgeTransaction, purgeTransactions } from '../db/repo'
import { spendIcon } from '../ui/categoryIcon'
import { useToast } from '../ui/toast'
import { ingestNotifications, relabelCardPayments, type IngestResult } from './ingest'
import { configure, onQueued, readStatus, reconnect, takeWaiting, type AutoLogStatus } from './native'
import type { AutoLogPrefs } from './prefs'
import { packagesFor } from './senders'

interface Options {
  /** undefined while the settings are being read. */
  prefs: AutoLogPrefs | undefined
  /** The category the person chose before for this name, if any. */
  learned: (merchant: string) => number | null
  /** The person pressed "Change" on the toast for an entry that was just logged. */
  onChange: (id: number) => void
}

/**
 * Auto-log, the part that runs while the app is open (only in the Android app; in a browser it does nothing):
 *  - keeps the phone told which apps to read and whether to read at all (the phone remembers it when this app is closed);
 *  - watches whether the person has given, or later taken away, Notification access in the phone's Settings;
 *  - asks Android to start its reader again if the phone stopped it;
 *  - takes what the reader has kept, logs the payments in it (ingest.ts) and says what it did, with Undo.
 * It looks when the app opens, when it comes back to the front, and when the reader says something new arrived: there is no timer.
 */
export function useAutoLog({ prefs, learned, onChange }: Options): { status: AutoLogStatus | null; refresh: () => Promise<AutoLogStatus> } {
  const toast = useToast()
  const [status, setStatus] = useState<AutoLogStatus | null>(null)
  const latest = useRef({ prefs, learned, onChange, toast })
  useEffect(() => {
    latest.current = { prefs, learned, onChange, toast }
  })

  const refresh = useCallback(async () => {
    const next = await readStatus()
    setStatus(next)
    return next
  }, [])

  // How things stand, now and whenever the person comes back from the phone's Settings.
  useEffect(() => {
    void refresh()
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  // Tell the phone what to read. Done whenever the choice changes, and once when the app opens, so the phone is never out of step.
  const supported = status?.supported === true
  const ready = prefs !== undefined
  const on = prefs?.on === true
  const upi = prefs?.groups.upi === true
  const bank = prefs?.groups.bank === true
  const sms = prefs?.groups.sms === true
  // "Record location" on: the phone takes one look at where it is when a payment alert arrives (never a running watch).
  const place = useLiveQuery(isRecordingLocation, []) === true
  useEffect(() => {
    if (!supported || !ready) return
    void configure(on, packagesFor({ upi, bank, sms }), place).then(() => refresh())
  }, [supported, ready, on, upi, bank, sms, place, refresh])

  // Reading what was kept.
  const active = on && status?.access === true
  useEffect(() => {
    if (!active) return
    void relabelCardPayments()
    let running = false
    async function drain() {
      if (running || document.visibilityState === 'hidden') return
      running = true
      try {
        const items = await takeWaiting()
        if (items.length === 0) return
        const { prefs: p, learned: learn } = latest.current
        const result = await ingestNotifications(items, { income: p?.income === true, learned: learn, keepLog: p?.keepLog !== false })
        announce(result, latest.current.toast, latest.current.onChange)
      } catch {
        // Nothing worth stopping the app for: the next one is read as normal.
      } finally {
        running = false
      }
    }
    void reconnect() // the phone may have stopped the reader while the app was closed
    void drain()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void reconnect()
      void drain()
    }
    document.addEventListener('visibilitychange', onVisible)
    const stop = onQueued(() => void drain())
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      stop()
    }
  }, [active])

  return { status, refresh }
}

/** Says what was logged: one line, with Undo, and Change for a single entry. */
function announce(result: IngestResult, toast: ReturnType<typeof useToast>, onChange: (id: number) => void): void {
  const { added } = result
  // Where it happened: only for a payment that has just come in (the phone is still there). An older one would get today's place, which is wrong.
  for (const a of added) if (Date.now() - a.tx.postedAt < FRESH_MS) void attachLocation(a.id)
  if (result.review > 0 && added.length === 0) {
    toast({ message: `${result.review === 1 ? 'A payment needs' : `${result.review} payments need`} your call. Settings › Log from notifications`, icon: 'list' })
  }
  if (added.length === 0) return
  const ids = added.map((a) => a.id)
  const undo = () => void (ids.length === 1 ? purgeTransaction(ids[0]) : purgeTransactions(ids))
  if (added.length > 1) {
    toast({ message: `Logged ${added.length} payments from your notifications`, actionLabel: 'Undo', onAction: undo, icon: 'list' })
    return
  }
  const { tx } = added[0]
  const money = formatMoney(tx.amountMinor, tx.currency)
  toast({
    message: tx.kind === 'income' ? `Logged ${money} received${tx.merchantKnown ? ` from ${tx.merchant}` : ''}` : `Logged ${money}${tx.merchantKnown ? ` to ${tx.merchant}` : ''}`,
    actionLabel: 'Undo',
    onAction: undo,
    secondaryLabel: 'Change',
    onSecondary: () => onChange(ids[0]),
    icon: tx.kind === 'income' ? 'arrowDown' : spendIcon(tx.merchant, tx.category),
  })
}
