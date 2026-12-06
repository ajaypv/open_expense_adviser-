/**
 * Earlier conversations with the AI, kept on this phone in their own small IndexedDB database (Dexie, as the Money side uses), so they are
 * still there after the app is closed. Only the words are kept (the person's messages and the answers), not photos. Nothing here is sent
 * anywhere; each conversation can be deleted, or all of them. In the demo (?demo) they are kept in memory only, like the rest of the demo.
 */
import Dexie from 'dexie'
import type { Table } from 'dexie'
import { DEMO } from '../core/util'

export interface SavedTurn {
  who: 'you' | 'assistant'
  text: string
  /** A line under an answer, for example which model answered. */
  note?: string
}

export interface SavedChat {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  turns: SavedTurn[]
}

/** The newest this many conversations are kept; older ones are dropped when a new one is saved. */
export const MAX_CHATS = 50

class ChatDb extends Dexie {
  chats!: Table<SavedChat, string>
  constructor() {
    super('health-chats')
    this.version(1).stores({ chats: 'id, updatedAt' })
  }
}

let db: ChatDb | null = null
const open = () => (db ??= new ChatDb())
const memory = new Map<string, SavedChat>()

export const newChatId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** The first thing the person said, shortened, as the name of the conversation. */
export function titleOf(turns: SavedTurn[]): string {
  const first = turns.find((t) => t.who === 'you')?.text.replace(/\s+/g, ' ').trim() ?? ''
  return first.length > 60 ? `${first.slice(0, 57)}…` : first || 'Conversation'
}

export async function saveChat(chat: SavedChat): Promise<void> {
  if (DEMO) {
    memory.set(chat.id, chat)
    return
  }
  const d = open()
  await d.chats.put(chat)
  const extra = (await d.chats.count()) - MAX_CHATS
  if (extra > 0) await d.chats.orderBy('updatedAt').limit(extra).delete()
}

/** Newest first. */
export async function listChats(): Promise<SavedChat[]> {
  if (DEMO) return [...memory.values()].sort((a, b) => b.updatedAt - a.updatedAt)
  return open().chats.orderBy('updatedAt').reverse().toArray()
}

export async function deleteChat(id: string): Promise<void> {
  if (DEMO) {
    memory.delete(id)
    return
  }
  await open().chats.delete(id)
}

export async function clearChats(): Promise<void> {
  if (DEMO) {
    memory.clear()
    return
  }
  await open().chats.clear()
}
