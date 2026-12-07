import { selectSound } from '../../lib/sounds/select'

const KEY = 'h2ai.sounds'
const read = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
let on = read()

/**
 * Whether the Health side makes small sounds (beUI's sound kit): the bottom bar's tick when a place is picked. They play only after a tap,
 * and the person can turn them off under More. A phone that cannot play audio just stays quiet.
 */
export const sounds = {
  enabled: () => on,
  set(v: boolean) {
    on = v
    try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* blocked */ }
  },
  /** The tick itself, for showing what the switch does. */
  preview() {
    if (!on) return
    try { selectSound.play() } catch { /* no audio */ }
  },
}
