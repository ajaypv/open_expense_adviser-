import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'
import type { SenderGroup } from './senders'

/**
 * Auto-log: what the person chose, kept on this phone with the app's other settings. Nothing here is about a notification; it is
 * only "do you want this, and which kinds of app".
 */
export interface AutoLogPrefs {
  /** The person's own switch. Reading also needs the phone's Notification access, which is given in the phone's Settings. */
  on: boolean
  /**
   * The one-time offer: undefined = not shown yet; 'later' = the sheet was closed without choosing (a quiet card on Home stays until
   * answered); 'declined' = "Not now" (never offered again, though Settings stays); 'accepted' = they turned it on.
   */
  offer: 'later' | 'declined' | 'accepted' | undefined
  /** Whether money received is logged as income. Off until the person turns it on: debits only by default. */
  income: boolean
  /** Keep a log of each notification read and what was made of it, on this phone, for finding what went wrong. On unless switched off. */
  keepLog: boolean
  groups: Record<SenderGroup, boolean>
}

export const DEFAULT_PREFS: AutoLogPrefs = { on: false, offer: undefined, income: false, keepLog: true, groups: { upi: true, bank: true, sms: true } }

const KEY = 'autoLog'

function normalise(value: unknown): AutoLogPrefs {
  const v = (value ?? {}) as Partial<AutoLogPrefs>
  return {
    on: v.on === true,
    offer: v.offer === 'later' || v.offer === 'declined' || v.offer === 'accepted' ? v.offer : undefined,
    income: v.income === true,
    keepLog: v.keepLog !== false,
    groups: {
      upi: v.groups?.upi !== false,
      bank: v.groups?.bank !== false,
      sms: v.groups?.sms !== false,
    },
  }
}

export async function getAutoLogPrefs(): Promise<AutoLogPrefs> {
  return normalise((await db.settings.get(KEY))?.value)
}

export async function updateAutoLogPrefs(patch: Partial<AutoLogPrefs>): Promise<AutoLogPrefs> {
  const next = { ...(await getAutoLogPrefs()), ...patch }
  await db.settings.put({ key: KEY, value: next })
  return next
}

/** undefined while the first read is in progress. */
export function useAutoLogPrefs(): AutoLogPrefs | undefined {
  return useLiveQuery(async () => getAutoLogPrefs(), [])
}
