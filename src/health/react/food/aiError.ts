import { errText } from '../../core/util'
import { GeminiError, gatewayKey } from '../../data/gemini'

/**
 * What to tell the person when a Gemini request did not work. `GeminiError` already carries a plain sentence (free limit reached, key not
 * accepted, no answer); being offline, or Google not being reachable, is told in the same plain way.
 */
export function aiError(e: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You are offline. Connect to the internet and try again.'
  if (e instanceof GeminiError) return e.message
  if (e instanceof TypeError) return gatewayKey.get() ? 'Could not reach the AI Gateway. Check your connection and try again.' : 'Could not reach Google. Check your connection and try again.'
  return errText(e)
}

/** The key was refused (bad or not allowed): the person should paste another one. */
export const keyRefused = (e: unknown) => e instanceof GeminiError && (e.status === 400 || e.status === 403)
