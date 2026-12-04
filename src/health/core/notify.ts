/**
 * A message for the person, from code that is not a React component. The health logic was written to call `toast(...)`;
 * the app's own pop-up (`ToastProvider`) is plugged in here once, so that logic does not need to change.
 */
import type { ToastOptions } from '../../ui/toast'

type Sink = (options: ToastOptions) => void
let sink: Sink = () => {}

/** Called once by the health module's provider with the app's pop-up. */
export const setNotifier = (fn: Sink) => { sink = fn }

export function toast(message: string, action?: { label: string; run: () => void }) {
  sink({ message, actionLabel: action?.label, onAction: action?.run })
}
