import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AUTO_LOG_DOC_URL, AutoLogSheet } from '../../autolog/AutoLogSheet'
import { clearWaiting, openAccessSettings, openAppInfo, readStatus, type AutoLogStatus } from '../../autolog/native'
import { readNotification, type IgnoreReason } from '../../autolog/parser'
import { updateAutoLogPrefs, useAutoLogPrefs } from '../../autolog/prefs'
import { ReviewList } from '../../autolog/ReviewList'
import { useReviewQueue } from '../../autolog/reviewQueue'
import { clearReadingLog, readingLogToText, useReadingLog, type ReadingLogEntry } from '../../autolog/readingLog'
import { BouncyAccordion } from '../../components/motion/bouncy-accordion'
import { Button } from '../../components/motion/button/base'
import { Switch } from '../../components/motion/switch'
import { saveToDownloads, shareOrDownload } from '../../data/exporters'
import { formatMoney, localDateString } from '../../db/money'
import { haptics } from '../../health/core/haptics'
import { sounds } from '../../health/core/sounds'
import { isNativeApp } from '../../native/platform'
import { Icon } from '../../ui/Icon'
import { useToast } from '../../ui/toast'
import { card, IconCircle, Status } from './parts'

const WHY: Record<IgnoreReason, string> = {
  'unknown-app': 'This app is not one that is read.',
  'not-a-bank-message': 'It does not look like a message from a bank.',
  code: 'It has a one-time code in it, so it is always ignored.',
  'failed-or-pending': 'It says the payment failed or has not finished.',
  'offer-or-reminder': 'It looks like an offer, a reminder or a request.',
  'card-bill-payment': 'It is a card bill payment, which is already logged from your bank’s debit.',
  'no-amount': 'There is no amount in it.',
  'balance-only': 'The only figure is a balance, not a payment.',
  'no-bank-cue': 'It does not mention an account, card or UPI.',
  'unclear-direction': 'It does not say whether money went out or came in.',
}


/** One setting: its words on the left, beUI's Switch on the right. `ai-scope` gives the switch the app's colours. */
function SwitchRow({ label, detail, checked, disabled, onChange }: { label: string; detail?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-1">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {detail && <span className="mt-0.5 block text-sm text-ink-2">{detail}</span>}
      </span>
      <Switch
        className="ai-scope shrink-0"
        ariaLabel={label}
        checked={checked}
        disabled={disabled}
        sound={sounds.enabled()}
        onCheckedChange={(next) => {
          haptics.select()
          onChange(next)
        }}
      />
    </div>
  )
}

/** The two things worth reading about, folded away: how it is handled, and a box to try a message. */
function Folds({ income, waiting, onForget, withLog }: { income: boolean; waiting: number; onForget: () => void; withLog?: boolean }) {
  return (
    <div className="ai-scope mt-4">
      <BouncyAccordion
        onValueChange={() => haptics.select()}
        items={[
          {
            id: 'handled',
            title: 'How it is handled',
            icon: <Icon name="shield" size={16} />,
            description: (
              <div>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
                  <li>Only the apps listed above are looked at. Every other notification is ignored the moment it arrives and is never stored.</li>
                  <li>A one-time code, an offer, a reminder, a failed payment or a balance alert is dropped, not logged.</li>
                  <li>A short copy of a money alert waits in the app’s private storage for a few seconds until the app reads it, then is deleted. Only the amount, who, the day, and the last four digits of the account or a reference number are saved.</li>
                  <li>Nothing is sent over the internet. You can turn this off here, or take the access away in your phone’s Settings, at any time.</li>
                </ul>
                <p className="mt-3 text-sm">
                  <a href={AUTO_LOG_DOC_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline">
                    Read the full explanation
                  </a>
                </p>
                {waiting > 0 && (
                  <Button type="button" variant="secondary" size="md" onClick={onForget} className="mt-3">
                    Forget the {waiting} waiting
                  </Button>
                )}
              </div>
            ),
          },
          ...(withLog
            ? [
                {
                  id: 'log',
                  title: 'Reading log',
                  icon: <Icon name="list" size={16} />,
                  description: <ReadingLogPanel />,
                },
              ]
            : []),
          {
            id: 'try',
            title: 'Try a message',
            icon: <Icon name="spark" size={16} />,
            description: <TryAMessage income={income} />,
          },
        ]}
      />
    </div>
  )
}

const OUTCOME_LABEL: Record<ReadingLogEntry['outcome'], string> = { logged: 'Logged', merged: 'Already logged', ignored: 'Ignored', 'income-off': 'Money received (not logged)' }

/**
 * The reading log: every notification the reader passed to the app, the full words as received, and what was made of it, so that a wrong
 * or missing payment can be worked out from the message itself. It stays on this phone; it can be switched off, sent or emptied.
 */
function ReadingLogPanel() {
  const prefs = useAutoLogPrefs()
  const log = useReadingLog()
  const toast = useToast()
  const count = log?.length ?? 0

  async function exportLog(how: 'download' | 'share') {
    const name = `autolog-readings-${localDateString()}.txt`
    const text = readingLogToText(log ?? [])
    const result = how === 'download' ? await saveToDownloads(name, 'text/plain', text) : await shareOrDownload(name, 'text/plain', text)
    if (result !== 'cancelled') toast({ message: result === 'shared' ? 'Log shared' : 'Log saved to your Downloads folder' })
  }

  return (
    <div>
      <p className="text-sm text-ink-2">
        Keeps each notification the reader passed on, its full words and what was made of it, so a wrong or missing payment can be traced. It stays on this phone and keeps the newest 150 for up to a month.
        Notifications the phone itself rules out (other apps, one-time codes) are never passed on, so they are not here.
      </p>
      <div className="mt-2 border-t border-line pt-1">
        <SwitchRow label="Keep a reading log" checked={prefs?.keepLog ?? true} onChange={(v) => void updateAutoLogPrefs({ keepLog: v })} />
      </div>

      {count === 0 ? (
        <p className="mt-2 text-sm text-ink-2">Nothing read yet.</p>
      ) : (
        <>
          <ul className="mt-2 max-h-96 divide-y divide-line overflow-y-auto rounded-2xl bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)]" aria-label="Notifications read, newest first">
            {log!.slice(0, 40).map((e) => (
              <li key={`${e.at}-${e.postedAt}-${e.packageName}-${e.text.length}`}>
                <details className="px-3 py-2">
                  <summary className="min-h-11 cursor-pointer text-sm">
                    <span className="font-medium">{OUTCOME_LABEL[e.outcome]}</span>
                    {e.result ? ` · ${formatMoney(e.result.amountMinor, e.result.currency)} · ${e.result.merchant}` : e.reason ? ` · ${WHY[e.reason]}` : ''}
                    <span className="block text-xs text-ink-2">{new Date(e.at).toLocaleString()} · {e.packageName}</span>
                  </summary>
                  <div className="mt-1 space-y-1 text-sm">
                    <p className="whitespace-pre-wrap break-words">
                      <span className="font-medium">{e.title}</span>
                      {e.title && e.text ? '\n' : ''}
                      {e.text}
                    </p>
                    {e.result && (
                      <p className="text-ink-2">
                        {e.result.kind === 'income' ? 'Received' : 'Paid'} {formatMoney(e.result.amountMinor, e.result.currency)} · {e.result.merchant} · {e.result.category} · {e.result.date}
                        {e.result.last4 ? ` · account ${e.result.last4}` : ''}
                        {e.result.ref ? ` · ref ${e.result.ref}` : ''}
                        {e.result.note ? ` · ${e.result.note}` : ''}
                      </p>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {count > 40 && <p className="mt-1 text-xs text-ink-2">Showing the newest 40 of {count}. The exported file has all of them.</p>}
          <div className="ai-scope mt-3 flex flex-wrap gap-2">
            <Button type="button" size="md" onClick={() => void exportLog('download')}>
              Download
            </Button>
            <Button type="button" size="md" variant="secondary" onClick={() => void exportLog('share')}>
              Share
            </Button>
            <Button
              type="button"
              size="md"
              variant="ghost"
              onClick={() => {
                if (window.confirm('Empty the reading log?')) void clearReadingLog()
              }}
            >
              Clear
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

/** A soft panel with a heading line, for what is said under the switch. */
function Panel({ children, tone }: { children: ReactNode; tone?: 'attention' }) {
  return <div className={`mt-4 rounded-3xl p-4 ${tone === 'attention' ? 'bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)]' : card}`}>{children}</div>
}

/**
 * The "Log from notifications" page of Settings. The switch and what it says about itself, where the person gives (or finds they have
 * taken away) Notification access, which kinds of app are read, whether money received is logged too, and a box to try how a message would
 * be read, which runs on the phone like everything else here. The reading itself is only in the Android app.
 */
export function AutoLogSection() {
  const native = isNativeApp()
  const prefs = useAutoLogPrefs()
  const [status, setStatus] = useState<AutoLogStatus | null>(null)
  const [sheet, setSheet] = useState(false)

  const refresh = useCallback(async () => setStatus(await readStatus()), [])
  useEffect(() => {
    if (!native) return
    void refresh()
    // Back from the phone's own Settings, where the access is given or taken away.
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [native, refresh])

  const intro = (
    <div className="flex items-start gap-4">
      <IconCircle icon="bell" size={44} />
      <p className="min-w-0 flex-1 text-[0.9375rem] leading-relaxed">
        Adds your payments for you when your bank or UPI app says you paid or received money. Each one is marked “Auto” in your list, so a wrong one is easy to change or delete. Typing a payment still works
        exactly as before.
      </p>
    </div>
  )

  if (!native || (status !== null && !status.supported)) {
    return (
      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="type-title">Not available</h2>
          <Status on={false}>Off</Status>
        </div>
        <Panel>
          {intro}
          <p className="mt-3 text-sm text-ink-2">
            {native
              ? 'This copy of the app does not include the notification reader. The Google Play version does.'
              : 'A web page cannot read your phone’s notifications, so this needs the Android app.'}{' '}
            <a href={AUTO_LOG_DOC_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline">
              How it works
            </a>
          </p>
          {native && status?.why && <p className="mt-2 text-xs text-ink-2">Details: {status.why}</p>}
        </Panel>
        <Folds income={false} waiting={0} onForget={() => undefined} />
      </div>
    )
  }

  const on = prefs?.on === true
  const working = on && status?.access === true
  const needsAccess = on && status !== null && !status.access

  async function toggle(next: boolean) {
    if (next) {
      // Say why first, then send them to the phone's Settings (the sheet does both, and switches it on if they go on).
      setSheet(true)
    } else {
      await updateAutoLogPrefs({ on: false })
      void refresh()
    }
  }

  return (
    <div className="mt-4">
      <Panel>
        {intro}
        <div className="mt-3 border-t border-line pt-2">
          <SwitchRow label="Log payments from notifications" checked={on} disabled={prefs === undefined || status === null} onChange={(next) => void toggle(next)} />
        </div>
        <p className="mt-1 flex items-center gap-2 text-sm text-ink-2" role="status">
          <Status on={working}>{working ? 'On and reading' : on ? 'Needs access' : 'Off'}</Status>
        </p>
      </Panel>

      {needsAccess && (
        <Panel tone="attention">
          <p role="status" className="font-semibold">
            Waiting for notification access
          </p>
          <p className="mt-1 text-sm text-ink-2">It is switched on here, but not yet in your phone’s Settings (or it was switched off there). Nothing is read until it is.</p>
          <div className="ai-scope mt-3 flex flex-wrap gap-2">
            <Button type="button" size="lg" sound={sounds.enabled()} onClick={() => void openAccessSettings()}>
              Open notification access
            </Button>
            <Button type="button" size="lg" variant="secondary" onClick={() => void openAppInfo()}>
              Open App info
            </Button>
          </div>
          <p className="mt-3 text-sm text-ink-2">If the switch there is greyed out, open App info, touch the three dots and choose “Allow restricted settings”.</p>
        </Panel>
      )}

      {working && status && !status.connected && (
        <Panel tone="attention">
          <p className="text-sm text-ink-2">
            Android has paused the reader to save battery. It is asked to start again each time you open the app. If this keeps happening, set the app’s battery use to “Unrestricted” in App info.
          </p>
        </Panel>
      )}

      {on && (
        <Panel>
          <h2 className="type-title">What it reads</h2>
          <div className="mt-2 divide-y divide-line">
            <SwitchRow label="Payment apps" detail="PhonePe, Google Pay, Paytm, BHIM, CRED" checked={prefs?.groups.upi ?? true} onChange={(v) => void updateAutoLogPrefs({ groups: { ...prefs!.groups, upi: v } })} />
            <SwitchRow
              label="Bank apps"
              detail="HDFC, SBI YONO, ICICI iMobile, Axis, Kotak, IDFC FIRST, Canara"
              checked={prefs?.groups.bank ?? true}
              onChange={(v) => void updateAutoLogPrefs({ groups: { ...prefs!.groups, bank: v } })}
            />
            <SwitchRow
              label="Bank text messages"
              detail="Only messages from a bank’s sender name. Your chats are never read."
              checked={prefs?.groups.sms ?? true}
              onChange={(v) => void updateAutoLogPrefs({ groups: { ...prefs!.groups, sms: v } })}
            />
            <SwitchRow
              label="Also log money received"
              detail="Off: only money going out is logged. On: money coming in is logged as income."
              checked={prefs?.income ?? false}
              onChange={(v) => void updateAutoLogPrefs({ income: v })}
            />
          </div>
        </Panel>
      )}

      <ReviewPanel />

      <Folds income={prefs?.income ?? false} waiting={status?.waiting ?? 0} onForget={() => void clearWaiting().then(refresh)} withLog />

      <AutoLogSheet
        open={sheet}
        access={status?.access === true}
        onEnable={() => void updateAutoLogPrefs({ on: true, offer: 'accepted' }).then(refresh)}
        onNotNow={() => undefined}
        onClose={() => {
          setSheet(false)
          void refresh()
        }}
      />
    </div>
  )
}

/** Payments the reader could not place (money out or in?): the same list as on Home, here too. */
function ReviewPanel() {
  const items = useReviewQueue()
  if (!items || items.length === 0) return null
  return (
    <Panel tone="attention">
      <h2 className="type-title">Needs your review</h2>
      <p className="mt-1 mb-3 text-sm text-ink-2">The bank message did not say whether money went out or came in. Tell it what each one is.</p>
      <ReviewList />
    </Panel>
  )
}

/** Paste a message to see how it would be read. It runs here, on the phone; nothing is saved or sent. */
function TryAMessage({ income }: { income: boolean }) {
  const [text, setText] = useState('')
  const trimmed = text.trim()
  const [now] = useState(() => Date.now())
  // A pasted message is read as a bank's text message, the strictest kind.
  const reading = trimmed ? readNotification({ packageName: 'com.google.android.apps.messaging', title: 'VM-BANK', text: trimmed, postedAt: now }) : null
  const tx = reading?.transaction

  return (
    <div>
      <p className="text-sm text-ink-2">Paste a bank message to see what would be logged. It is not saved.</p>
      <label className="mt-2 block">
        <span className="sr-only">A bank message to try</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          className="w-full rounded-xl bg-surface-2 p-3 shadow-[inset_0_0_0_1px_var(--edge)]"
          placeholder="Rs.250.00 debited from A/c XX1234 on 12-12-26 to VPA swiggy@okaxis"
        />
      </label>
      {reading && (
        <p role="status" className="mt-2 rounded-xl bg-surface-2 p-3 text-sm">
          {tx
            ? tx.kind === 'income' && !income
              ? `Read as ${formatMoney(tx.amountMinor, tx.currency)} received from ${tx.merchant}, but money received is not being logged.`
              : `${tx.kind === 'income' ? 'Received' : 'Paid'} ${formatMoney(tx.amountMinor, tx.currency)} · ${tx.merchant} · ${tx.category} · ${tx.date}${tx.last4 ? ` · account ${tx.last4}` : ''}`
            : `Would be ignored. ${WHY[reading.ignored]}`}
        </p>
      )}
    </div>
  )
}
