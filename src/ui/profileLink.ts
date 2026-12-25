/**
 * Going from one half of the app to the other's profile (the Health card on Money's profile, and the other way): the half that is left asks for the
 * profile, and the half that opens takes the request and shows its profile first, on that part's full settings when it was a card that was pressed.
 * Kept for this visit of the app only.
 */
const KEY = 'app.profile.open'
let startOnPart = false

/**
 * `to`: the half that should open its profile (Money or Health). `part`: open on the part's full settings, not on the profile's first page.
 * Only that half takes the request; the other one clears it, so a later switch never opens a settings page by mistake.
 */
export function requestProfile(to: 'money' | 'health', part = false) {
  try {
    sessionStorage.setItem(KEY, `${to}:${part ? '2' : '1'}`)
  } catch {
    /* blocked: the other half opens on its Home */
  }
}

/** True once, for the half named `mode`, when a profile was asked for there; the request is cleared either way. */
export function takeProfileRequest(mode: string): boolean {
  try {
    const v = sessionStorage.getItem(KEY)
    if (!v) return false
    sessionStorage.removeItem(KEY)
    const [to, part] = v.split(':')
    if (to !== mode) return false
    startOnPart = part === '2'
    return true
  } catch {
    return false
  }
}

/**
 * Whether the profile was opened to a part's settings by a card on the other half. It is only read here; the screen clears it once it has
 * mounted (clearStartPart), because React runs a screen's first state set-up twice in development, and a read that also cleared would lose it.
 */
export function startsOnPart(): boolean {
  return startOnPart
}

export function clearStartPart() {
  startOnPart = false
}
