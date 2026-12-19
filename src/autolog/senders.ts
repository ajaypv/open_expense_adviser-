/**
 * Auto-log: which apps' notifications are ever looked at.
 *
 * This table is the whole allow-list. A notification from any app that is not in it is never read, never stored and never
 * parsed: the Android side (android/.../AutoLogListenerService.java) is handed these package names and ignores everything else.
 * To add a bank or a payment app, add one line here (find a package name with `adb shell pm list packages | findstr bank`).
 */

/**
 * What kind of app a notification comes from, which decides how strict the reading is:
 *  - 'upi'  : a UPI / wallet app (PhonePe, Google Pay ...). Its notifications are about payments, so a plain "Paid ₹250 to Swiggy" counts.
 *  - 'bank' : a bank's own app. It also sends offers and reminders, so a bank cue (account, card, UPI) is needed too.
 *  - 'sms'  : a messages app. It carries private chats, so only messages that look like a bank's (see `looksLikeBankSender`) are read.
 */
export type SenderKind = 'upi' | 'bank' | 'sms'

/** The groups shown as switches in Settings. */
export type SenderGroup = 'upi' | 'bank' | 'sms'

export interface Sender {
  /** The Android package name. */
  package: string
  /** What to call it ("via PhonePe"). */
  name: string
  kind: SenderKind
}

export const SENDERS: readonly Sender[] = [
  // UPI and wallet apps
  { package: 'com.phonepe.app', name: 'PhonePe', kind: 'upi' },
  { package: 'com.google.android.apps.nbu.paisa.user', name: 'Google Pay', kind: 'upi' },
  { package: 'net.one97.paytm', name: 'Paytm', kind: 'upi' },
  { package: 'in.org.npci.upiapp', name: 'BHIM', kind: 'upi' },
  { package: 'com.dreamplug.androidapp', name: 'CRED', kind: 'upi' },
  // Banks' own apps
  { package: 'com.snapwork.hdfc', name: 'HDFC Bank', kind: 'bank' },
  { package: 'com.sbi.lotusintouch', name: 'YONO SBI', kind: 'bank' },
  { package: 'com.csam.icici.bank.imobile', name: 'ICICI iMobile', kind: 'bank' },
  { package: 'com.axis.mobile', name: 'Axis Mobile', kind: 'bank' },
  { package: 'com.msf.kbank.mobile', name: 'Kotak', kind: 'bank' },
  { package: 'com.idfcfirstbank.optimus', name: 'IDFC FIRST Bank', kind: 'bank' },
  { package: 'com.canarabank.mobility', name: 'Canara ai1', kind: 'bank' },
  // Messages apps (a bank's text messages arrive here)
  { package: 'com.google.android.apps.messaging', name: 'Messages', kind: 'sms' },
  { package: 'com.samsung.android.messaging', name: 'Samsung Messages', kind: 'sms' },
  { package: 'com.android.mms', name: 'Messages', kind: 'sms' },
  { package: 'com.android.messaging', name: 'Messages', kind: 'sms' },
]

export function senderFor(packageName: string): Sender | undefined {
  return SENDERS.find((s) => s.package === packageName)
}

/** The name to show for an app, or a plain fallback. */
export function senderName(packageName: string): string {
  return senderFor(packageName)?.name ?? 'a notification'
}

/** The packages for the switched-on groups, as handed to the Android side. */
export function packagesFor(groups: Record<SenderGroup, boolean>): { package: string; sms: boolean }[] {
  return SENDERS.filter((s) => groups[s.kind]).map((s) => ({ package: s.package, sms: s.kind === 'sms' }))
}

/**
 * Whether a message in a messages app looks like it is from a bank, so a friend's chat is never read.
 * Banks and payment companies send from a short, capitalised sender id such as "VM-HDFCBK", "AX-SBIUPI" or "JD-ICICIT-S"; a person
 * shows as a name or a number. Some phones show a verified business by its full name ("HDFC Bank"), which looks like a name, so a
 * message with a bank's wording (an amount, a debit or credit word and an account, card or UPI cue) also counts.
 * The same rule is written again in AutoLogFilter.java, so a chat is dropped on the phone before anything is kept.
 */
export function looksLikeBankSender(title: string, text: string): boolean {
  const header = title.trim()
  if (/^(?:[A-Z]{2}[-_])?[A-Z][A-Z0-9]{2,9}(?:[-_][A-Z])?$/.test(header)) return true
  return (
    /(?:₹|\brs\.?|\binr)\s*\d/i.test(text) &&
    /\b(?:debited|credited|spent|withdrawn|deposited)\b/i.test(text) &&
    /\b(?:a\/c|acct?|account|card|upi|vpa)\b|\bx{1,}\d{3,4}\b|\*{1,}\d{3,4}/i.test(text)
  )
}
