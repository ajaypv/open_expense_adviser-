/** How parts of the health module tell each other something changed, without knowing about each other. */

/** A part changed (a place was named, a meal added): whatever shows it should read it again. */
export const REFRESH_EVENT = 'h2ai:refresh'
export const requestRefresh = () => document.dispatchEvent(new Event(REFRESH_EVENT))

/** Something asks for the Health Connect permission dialog to be shown again. */
export const ACCESS_EVENT = 'h2ai:access'
export const requestAccess = () => document.dispatchEvent(new Event(ACCESS_EVENT))
