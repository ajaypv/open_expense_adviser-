/**
 * The list of earlier conversations, kept on this phone. Tap one to open it and carry on; the bin takes one away, and "Delete all" takes
 * them all away (after asking). Shown in the chat sheet in place of the conversation.
 */
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { Button } from '@/components/motion/button/base'
import { RiArrowLeftSLine, RiDeleteBinLine } from '@remixicon/react'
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

const round = 'size-11 shrink-0 rounded-full text-text-secondary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring'

export function ChatHistory({ onOpen, onBack }: { onOpen: (chat: SavedChat) => void; onBack: () => void }) {
  const [chats, setChats] = useState<SavedChat[] | null>(null)
  const [confirm, setConfirm] = useState(false)
  const fade = useScrollFade()
  useEffect(() => {
    let gone = false
    void listChats().then((c) => !gone && setChats(c))
    return () => {
      gone = true
    }
  }, [])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to the chat" onClick={onBack} className={round}>
          <RiArrowLeftSLine className="size-5 rtl:rotate-180" aria-hidden="true" />
        </Button>
        <h2 className="flex-1 text-headline-medium text-text-primary">Earlier chats</h2>
        {!!chats?.length &&
          (confirm ? (
            <Button
              type="button"
              onClick={() => {
                haptics.tap()
                void clearChats().then(() => {
                  setChats([])
                  setConfirm(false)
                })
              }}
              className="min-h-11 rounded-full px-3 text-caption-1-semibold"
            >
              Delete all {chats.length}?
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setConfirm(true)} className="min-h-11 rounded-full px-2 text-caption-1-medium text-text-secondary">
              Delete all
            </Button>
          ))}
      </div>

      {chats === null ? null : chats.length === 0 ? (
        <p className="pt-6 text-center text-body-regular text-text-secondary">No earlier chats yet.</p>
      ) : (
        <div className="relative min-h-0 flex-1">
          <ul onScroll={fade.onScroll} className="flex h-full flex-col gap-2 overflow-y-auto overscroll-contain pb-2">
          {chats.map((c) => (
            <li key={c.id} className="flex items-center rounded-3xl border border-border-button-default bg-background-primary-default pe-2">
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  haptics.select()
                  onOpen(c)
                }}
                className="h-auto min-w-0 flex-1 flex-col items-start gap-1 rounded-3xl px-4 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
              >
                <bdi className="w-full truncate text-body-2-medium text-text-primary">{c.title}</bdi>
                <span className="whitespace-normal text-caption-1-regular text-text-secondary">{`${when(c.updatedAt)} · ${c.turns.length} ${c.turns.length === 1 ? 'message' : 'messages'}`}</span>
              </Button>
              <Button variant="ghost" size="icon"
                type="button"
                aria-label={`Delete the chat ${c.title}`}
                onClick={() => {
                  haptics.tap()
                  void deleteChat(c.id).then(() => setChats((cur) => (cur ?? []).filter((x) => x.id !== c.id)))
                }}
                className={round}
              >
                <RiDeleteBinLine className="size-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
          </ul>
          <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default" />
        </div>
      )}
      <p className="text-caption-1-regular text-text-secondary">Chat history stays on this phone. Only text is saved.</p>
    </div>
  )
}
