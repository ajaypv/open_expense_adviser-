/**
 * The list of earlier conversations, kept on this phone. Tap one to open it and carry on; the bin takes one away, and "Delete all" takes
 * them all away (after asking). Shown in the chat sheet in place of the conversation.
 */
import { cn } from '@/lib/utils'
import { ArrowLeftIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { haptics } from '../../../core/haptics'
import { clearChats, deleteChat, listChats } from '../../../data/chatLog'
import type { SavedChat } from '../../../data/chatLog'

const when = (t: number) => {
  const d = new Date(t)
  const today = new Date()
  const same = d.toDateString() === today.toDateString()
  return same ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

const round = 'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70'

export function ChatHistory({ onOpen, onBack }: { onOpen: (chat: SavedChat) => void; onBack: () => void }) {
  const [chats, setChats] = useState<SavedChat[] | null>(null)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    let gone = false
    void listChats().then((c) => !gone && setChats(c))
    return () => {
      gone = true
    }
  }, [])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Back to the chat" onClick={onBack} className={round}>
          <ArrowLeftIcon className="size-5" aria-hidden="true" />
        </button>
        <h3 className="flex-1 text-lg font-semibold text-ink">Earlier chats</h3>
        {!!chats?.length &&
          (confirm ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap()
                void clearChats().then(() => {
                  setChats([])
                  setConfirm(false)
                })
              }}
              className="min-h-11 cursor-pointer rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground active:opacity-70"
            >
              Delete all {chats.length}?
            </button>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="min-h-11 cursor-pointer rounded-full px-3 text-sm font-medium text-ink-2 active:opacity-70">
              Delete all
            </button>
          ))}
      </div>

      {chats === null ? null : chats.length === 0 ? (
        <p className="px-1 pt-6 text-center text-base text-ink-2">No earlier chats yet. Your conversations are kept only on this phone, so you can come back to them.</p>
      ) : (
        <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pb-2">
          {chats.map((c) => (
            <li key={c.id} className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => {
                  haptics.select()
                  onOpen(c)
                }}
                className={cn('min-w-0 flex-1 cursor-pointer rounded-2xl bg-surface px-4 py-3 text-left shadow-[0_0_0_1px_var(--ring)] active:bg-surface-2')}
              >
                <span className="block truncate text-base font-medium text-ink">{c.title}</span>
                <span className="mt-0.5 block text-sm text-ink-2">{`${when(c.updatedAt)} · ${c.turns.length} ${c.turns.length === 1 ? 'message' : 'messages'}`}</span>
              </button>
              <button
                type="button"
                aria-label={`Delete the chat ${c.title}`}
                onClick={() => {
                  haptics.tap()
                  void deleteChat(c.id).then(() => setChats((cur) => (cur ?? []).filter((x) => x.id !== c.id)))
                }}
                className={round}
              >
                <Trash2Icon className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-snug text-ink-2">Only the words are kept, not photos. Nothing leaves your phone until you send a new message.</p>
    </div>
  )
}
