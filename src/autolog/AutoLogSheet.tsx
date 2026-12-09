import { useState } from 'react'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { openAccessSettings, openAppInfo } from './native'

/** The plain-language page that says how it works and what it reads, on the project's repository. */
export const AUTO_LOG_DOC_URL = 'https://github.com/ajaypv/open_expense_adviser-/blob/main-android/docs/AUTO_LOG.md'

const primary = 'min-h-12 w-full rounded-full bg-btn font-semibold text-btn-ink'
const secondary = 'min-h-12 w-full rounded-full bg-surface-2 font-medium'

/**
 * The offer to log payments from notifications, in two steps. First it says in plain words what it will and will not do, and only
 * then, if the person agrees, sends them to the phone's own Settings screen to allow Notification access (it cannot be allowed from
 * inside an app). The second step explains that screen, since a sideloaded app can also need "Allow restricted settings" there.
 *
 * Used for the one-time offer when the app opens and for the switch in Settings; closing it without choosing changes nothing here
 * (the caller decides what that means).
 */
export function AutoLogSheet({
  open,
  access,
  onEnable,
  onNotNow,
  onClose,
}: {
  open: boolean
  /** Whether the person has already given Notification access. */
  access: boolean
  /** "Enable auto-log" was pressed: switch it on in the app. The sheet then moves to the phone's Settings step. */
  onEnable: () => void
  /** "Not now" was pressed (or the Cancel in Settings). */
  onNotNow: () => void
  onClose: () => void
}) {
  const [step, setStep] = useState<'ask' | 'grant'>('ask')

  function close() {
    onClose()
    // Start from the first step next time it is opened.
    setStep('ask')
  }

  return (
    <Dialog open={open} onClose={close} labelledBy="autolog-title">
      {step === 'ask' ? (
        <>
          <h2 id="autolog-title" className="text-xl font-semibold">
            Log your payments for you?
          </h2>
          <p className="mt-2 text-ink-2">
            When your bank, UPI app or bank text message says you paid or received money, Expense Tracker can add it for you, so nothing is forgotten.
          </p>
          <ul className="mt-4 space-y-3">
            {[
              ['shield', 'Only money alerts from your bank and payment apps are read. Chats, one-time codes and everything else are ignored.'],
              ['lock', 'It all happens on this phone. Nothing is sent anywhere.'],
              ['list', 'Only the amount, who and the day are saved, not the message itself.'],
              ['tag', 'Each one is marked “Auto”, so a wrong one is easy to change or delete.'],
            ].map(([icon, text]) => (
              <li key={text} className="flex items-start gap-3">
                <span aria-hidden="true" className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2">
                  <Icon name={icon as 'shield'} size={16} />
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-ink-2">
            Android makes you allow this yourself, in its own Settings, and you can take it away there at any time.{' '}
            <a href={AUTO_LOG_DOC_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline">
              How it works
            </a>
          </p>
          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={() => {
                onEnable()
                setStep('grant')
              }}
              className={primary}
            >
              Enable auto-log
            </button>
            <button
              type="button"
              onClick={() => {
                onNotNow()
                close()
              }}
              className={secondary}
            >
              Not now
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 id="autolog-title" className="text-xl font-semibold">
            One step in your phone’s Settings
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>Touch “Open notification access” below.</li>
            <li>Find Expense Tracker in the list and switch it on, then confirm.</li>
            <li>Come back here.</li>
          </ol>
          <p className="mt-3 text-sm text-ink-2">
            If the switch is greyed out, or Android says it is a restricted setting (it can for an app that was not installed from the Play Store), touch “Open App info”, then the three
            dots at the top right, choose “Allow restricted settings”, and try again.
          </p>
          <p role="status" className="mt-4 flex items-center gap-2 font-medium">
            {access ? (
              <>
                <Icon name="check" size={18} /> Access is on. Payments will be logged as they arrive.
              </>
            ) : (
              'Waiting for you to switch it on…'
            )}
          </p>
          <div className="mt-5 space-y-2">
            <button type="button" onClick={() => void openAccessSettings()} className={primary}>
              Open notification access
            </button>
            <button type="button" onClick={() => void openAppInfo()} className={secondary}>
              Open App info
            </button>
            <button type="button" onClick={close} className="min-h-12 w-full rounded-full font-medium">
              {access ? 'Done' : 'Later'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
