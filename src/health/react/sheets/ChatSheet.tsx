/**
 * The coach as a sheet. The conversation itself is CoachChat (screens/ai/CoachChat.tsx), which also fills the Coach page; in the app every "talk to the
 * coach" goes to that page (see HealthUi.tsx), so this is the same conversation drawn in a sheet, kept for anything that still opens it that way.
 * Opened with `openSheet('chat', { start, question })`, where `start` is 'type' (the default), 'meal' (open the camera) or 'doc' (choose a photo or PDF), and
 * `question` is sent straight away.
 */
import { useState, type ReactNode } from 'react'
import { CoachChat } from '../screens/ai/CoachChat'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

export default function ChatSheet({ onClose, props }: SheetViewProps) {
  const start = props.start === 'meal' || props.start === 'doc' ? props.start : 'type'
  const question = typeof props.question === 'string' ? props.question : ''
  const [actions, setActions] = useState<ReactNode>(null)
  return (
    <HSheet open onClose={onClose} title="Coach" variant="page" fill bleed className="ai-scope ai-chat" actions={actions ?? undefined}>
      <CoachChat layout="sheet" start={start} question={question} setActions={setActions} />
    </HSheet>
  )
}
