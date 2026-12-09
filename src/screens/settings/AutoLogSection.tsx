import { useCallback, useEffect, useState } from 'react'
import { AUTO_LOG_DOC_URL, AutoLogSheet } from '../../autolog/AutoLogSheet'
import { clearWaiting, openAccessSettings, openAppInfo, readStatus, type AutoLogStatus } from '../../autolog/native'
import { readNotification, type IgnoreReason } from '../../autolog/parser'
import { updateAutoLogPrefs, useAutoLogPrefs } from '../../autolog/prefs'
import { formatMoney } from '../../db/money'
import { isNativeApp } from '../../native/platform'
import { card, Group, secondaryButton, Status, Switch } from './parts'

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

/**
 * Settings → Automatic → "Log from notifications". The switch, where the person gives (or finds they have taken away) Notification
 * access, which kinds of app are read, whether money received is logged too, and a box to try how a message would be read, which
 * runs on the phone like everything else here. Only in the Android app.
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

  if (!native || (status !== null && !status.supported)) {
    return (
      <Group id="autolog-h" title="Log from notifications" status={<Status on={false}>Not available</Status>}>
        <div className={`${card} space-y-3 p-4`}>
          <p>
            In the Android app, Expense Tracker can add your payments for you when your bank or UPI app says you paid or received money.
          </p>
          <p className="text-sm text-ink-2">
            {native
              ? 'This copy of the app was built without it, because Google Play Protect can refuse to install an app that reads notifications when it comes from outside the Play Store.'
              : 'A web page cannot read your phone’s notifications, so this needs the Android app.'}{' '}
            <a href={AUTO_LOG_DOC_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline">
              How it works
            </a>
          </p>
          <TryAMessage income={false} />
        </div>
      </Group>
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
    <Group id="autolog-h" title="Log from notifications" status={<Status on={working}>{working ? 'On' : on ? 'Needs access' : 'Off'}</Status>}>
      <div className={`${card} space-y-4 p-4`}>
        <p>
          Adds your payments for you when your bank or UPI app says you paid or received money. Each one is marked “Auto” in your list, so a wrong one is easy to change or delete. Typing
          a payment still works exactly as before.
        </p>

        <Switch label="Log payments from notifications" checked={on} disabled={prefs === undefined || status === null} onChange={(next) => void toggle(next)} />

        {needsAccess && (
          <div className="space-y-2 border-t border-line pt-3">
            <p role="status" className="font-medium">
              Waiting for notification access.
            </p>
            <p className="text-sm text-ink-2">It is switched on here, but not yet in your phone’s Settings (or it was switched off there). Nothing is read until it is.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void openAccessSettings()} className="min-h-12 rounded-full bg-btn px-5 font-semibold text-btn-ink">
                Open notification access
              </button>
              <button type="button" onClick={() => void openAppInfo()} className={secondaryButton}>
                Open App info
              </button>
            </div>
            <p className="text-sm text-ink-2">If the switch there is greyed out, open App info, touch the three dots and choose “Allow restricted settings”.</p>
          </div>
        )}

        {working && status && !status.connected && (
          <p className="border-t border-line pt-3 text-sm text-ink-2">
            Android has paused the reader to save battery. It is asked to start again each time you open the app. If this keeps happening, set the app’s battery use to “Unrestricted” in App info.
          </p>
        )}

        {on && (
          <>
            <div className="space-y-1 border-t border-line pt-3">
              <p className="text-sm text-ink-2">What it reads</p>
              <Switch
                label="Payment apps"
                detail="PhonePe, Google Pay, Paytm, BHIM, CRED"
                checked={prefs?.groups.upi ?? true}
                onChange={(v) => void updateAutoLogPrefs({ groups: { ...prefs!.groups, upi: v } })}
              />
              <Switch
                label="Bank apps"
                detail="HDFC, SBI YONO, ICICI iMobile, Axis, Kotak, IDFC FIRST, Canara"
                checked={prefs?.groups.bank ?? true}
                onChange={(v) => void updateAutoLogPrefs({ groups: { ...prefs!.groups, bank: v } })}
              />
              <Switch
                label="Bank text messages"
                detail="Only messages from a bank’s sender name. Your chats are never read."
                checked={prefs?.groups.sms ?? true}
                onChange={(v) => void updateAutoLogPrefs({ groups: { ...prefs!.groups, sms: v } })}
              />
            </div>
            <div className="border-t border-line pt-3">
              <Switch
                label="Also log money received"
                detail="Off: only money going out is logged. On: money coming in is logged as income."
                checked={prefs?.income ?? false}
                onChange={(v) => void updateAutoLogPrefs({ income: v })}
              />
            </div>
          </>
        )}

        <details className="border-t border-line pt-3">
          <summary className="min-h-11 cursor-pointer font-medium">How your notifications are handled</summary>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-2">
            <li>Only the apps listed above are looked at. Every other notification is ignored the moment it arrives and is never stored.</li>
            <li>A one-time code, an offer, a reminder, a failed payment or a balance alert is dropped, not logged.</li>
            <li>A short copy of a money alert waits in the app’s private storage for a few seconds until the app reads it, then is deleted. Only the amount, who, the day, and the last four digits of the account or a reference number are saved.</li>
            <li>Nothing is sent over the internet. You can turn this off here, or take the access away in your phone’s Settings, at any time.</li>
          </ul>
          <p className="mt-2 text-sm">
            <a href={AUTO_LOG_DOC_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline">
              Read the full explanation
            </a>
          </p>
          {status && status.waiting > 0 && (
            <button
              type="button"
              onClick={() => void clearWaiting().then(refresh)}
              className={`mt-3 ${secondaryButton}`}
            >
              Forget the {status.waiting} waiting
            </button>
          )}
        </details>

        <TryAMessage income={prefs?.income ?? false} />
      </div>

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
    </Group>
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
    <details className="border-t border-line pt-3">
      <summary className="min-h-11 cursor-pointer font-medium">Try a message</summary>
      <p className="mt-2 text-sm text-ink-2">Paste a bank message to see what would be logged. It is not saved.</p>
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
    </details>
  )
}
