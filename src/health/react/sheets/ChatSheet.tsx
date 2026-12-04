import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

/** Placeholder: replaced by the real sheet. */
export default function ChatSheet({ onClose }: SheetViewProps) {
  return (
    <HSheet open onClose={onClose} title="Ask AI">
      <p className="text-ink-2">Coming soon.</p>
    </HSheet>
  )
}
