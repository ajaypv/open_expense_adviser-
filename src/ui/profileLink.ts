/**
 * Going from one half of the app to the other's profile (the Health card on Money's profile, and the other way): the half that is left asks for the
 * profile, and the half that opens takes the request and shows its profile first, on that part's full settings when it was a card that was pressed.
 * Kept for this visit of the app only.
 */
const KEY = 'app.profile.open'
let startOnPart = false

/** `part`: open on the part's full settings, not on the profile's first page. */
export function requestProfile(part = false) {
  try {
    sessionStorage.setItem(KEY, part ? '2' : '1')
  } catch {
    /* blocked: the other half opens on its Home */
  }
}

/** True once when a profile was asked for; asking again is needed for the next time. */
export function takeProfileRequest(): boolean {
  try {
    const v = sessionStorage.getItem(KEY)
    if (!v) return false
    sessionStorage.removeItem(KEY)
    startOnPart = v === '2'
    return true
  } catch {
    return false
  }
}

/** True once, when the profile was opened to a part's settings by a card on the other half. */
export function consumeStartPart(): boolean {
  const v = startOnPart
  startOnPart = false
  return v
}
