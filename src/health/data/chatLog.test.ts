// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_CHATS, clearChats, deleteChat, listChats, newChatId, saveChat, titleOf } from './chatLog'
import type { SavedChat } from './chatLog'

const chat = (title: string, at: number, id = newChatId()): SavedChat => ({
  id,
  title,
  createdAt: at,
  updatedAt: at,
  turns: [
    { who: 'you', text: title },
    { who: 'assistant', text: 'Answer.' },
  ],
})

beforeEach(async () => {
  await clearChats()
})

describe('earlier chats kept on the phone', () => {
  it('keeps a conversation and lists the newest first', async () => {
    await saveChat(chat('first', 1000))
    await saveChat(chat('second', 2000))
    expect((await listChats()).map((c) => c.title)).toEqual(['second', 'first'])
  })

  it('saving the same conversation again replaces it and moves it to the top', async () => {
    const a = chat('a', 1000, 'same')
    await saveChat(a)
    await saveChat(chat('b', 2000))
    await saveChat({ ...a, updatedAt: 3000, turns: [...a.turns, { who: 'you', text: 'more' }] })
    const list = await listChats()
    expect(list.map((c) => c.title)).toEqual(['a', 'b'])
    expect(list[0].turns).toHaveLength(3)
  })

  it('deletes one, and then all', async () => {
    const a = chat('a', 1000)
    await saveChat(a)
    await saveChat(chat('b', 2000))
    await deleteChat(a.id)
    expect((await listChats()).map((c) => c.title)).toEqual(['b'])
    await clearChats()
    expect(await listChats()).toEqual([])
  })

  it(`keeps only the newest ${MAX_CHATS}`, async () => {
    for (let i = 1; i <= MAX_CHATS + 3; i++) await saveChat(chat(`c${i}`, i * 1000))
    const list = await listChats()
    expect(list).toHaveLength(MAX_CHATS)
    expect(list[0].title).toBe(`c${MAX_CHATS + 3}`)
    expect(list.at(-1)?.title).toBe('c4')
  })

  it('names a conversation after the first thing said, shortened', () => {
    expect(titleOf([{ who: 'assistant', text: 'Hi' }, { who: 'you', text: '  tell   me\nabout my day ' }])).toBe('tell me about my day')
    expect(titleOf([{ who: 'you', text: 'x'.repeat(100) }])).toHaveLength(58)
    expect(titleOf([])).toBe('Conversation')
  })
})
