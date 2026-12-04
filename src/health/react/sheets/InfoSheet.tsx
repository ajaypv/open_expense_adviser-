import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

/** Placeholder: replaced by the real sheet. */
export default function InfoSheet({ onClose }: SheetViewProps) {
  return (
    <HSheet open onClose={onClose} title="About this">
      <p className="text-ink-2">Coming soon.</p>
    </HSheet>
  )
}
