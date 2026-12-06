/**
 * The coach: a chat that knows the person's logs, plan and goals, and also turns plain words, a photo or a document into things to save (a meal, a medicine, a dose, an injury, something to remember).
 * Every action is shown as a card the person can edit, and nothing is saved until Save is tapped. A photo or file is sent only after
 * the person agrees on a card that says where it goes. Only photos can be added for now (taken with the camera or chosen from the gallery).
 * Opened with `openSheet('chat', { start, question })`, where `start` is 'type' (the default), 'meal' (open the camera) or 'doc'
 * (choose a photo), and `question` is sent straight away.
 */
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton, messagesToMarkdown } from '@/components/ai-elements/conversation'
import { Button } from '@/components/ui/button'
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message'
import { Attachment, AttachmentPreview, AttachmentRemove, Attachments } from '@/components/ai-elements/attachments'
import { ModelSelector, ModelSelectorContent, ModelSelectorEmpty, ModelSelectorGroup, ModelSelectorInput, ModelSelectorItem, ModelSelectorList, ModelSelectorName, ModelSelectorTrigger } from '@/components/ai-elements/model-selector'
import { PromptInput, PromptInputActionMenu, PromptInputActionMenuContent, PromptInputActionMenuItem, PromptInputActionMenuTrigger, PromptInputBody, PromptInputButton, PromptInputFooter, PromptInputHeader, PromptInputSubmit, PromptInputTextarea, PromptInputTools, usePromptInputAttachments } from '@/components/ai-elements/prompt-input'
import type { PromptInputMessage } from '@/components/ai-elements/prompt-input'
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion'
import { PortalRoot } from '@/lib/portal'
import { cn } from '@/lib/utils'
import { CheckIcon, DownloadIcon, HistoryIcon, ImageIcon, RotateCcwIcon, SparklesIcon, SquarePenIcon } from 'lucide-react'
import { shareOrDownload } from '../../../data/exporters'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, errText } from '../../core/util'
import { chat, readDocument } from '../../data/assistant'
import { newChatId, saveChat, titleOf } from '../../data/chatLog'
import type { SavedChat } from '../../data/chatLog'
import { coachContext } from '../../data/coach'
import type { Action, Turn } from '../../data/assistant'
import { GATEWAY_MODELS, GEMINI_MODELS, GeminiError, chatKey, demoEstimate, estimateFromPhoto, gatewayKey, gatewayModel, modelOverride, photoToJpeg } from '../../data/gemini'
import type { FoodEstimate, Packed } from '../../data/gemini'
import * as R from '../../data/records'
import { HealthIcon } from '../../ui/HealthIcon'
import { KeyBox } from '../food/KeyBox'
import { MealEditor } from '../food/MealEditor'
import { aiError, keyRefused } from '../food/aiError'
import { ActionCard } from '../screens/ai/ActionCard'
import { AiStrands } from '../screens/ai/AiStrands'
import { ChatHistory } from '../screens/ai/ChatHistory'
import { Typing } from '../screens/ai/Typing'
import { MAX_FILE, aiNotice, commitAction } from '../screens/ai/chatActions'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

type Kind = 'meal' | 'doc'
type Item =
  | { id: number; kind: 'bubble'; who: Turn['who']; text: string; img?: string; note?: string }
  | { id: number; kind: 'failed'; text: string; retry: () => void; refused: boolean }
  | { id: number; kind: 'typing'; label: string; steps?: string[] }
  | { id: number; kind: 'action'; action: Action; fromDoc: boolean }
  | { id: number; kind: 'meal'; est: FoodEstimate; photo?: string }
  | { id: number; kind: 'choose'; file: File; small: Packed | null; kinds: Kind[]; preparing: boolean; note: string }

type NewItem = Item extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never

interface DocState {
  file: File
  summary: string
  saved?: Promise<string>
}

/** The note about where messages go is shown the first few times the chat is opened, then it gets out of the way. */
const NOTICE_KEY = 'h2ai.chat.noticeOpens'
const NOTICE_TIMES = 3
const noticeOpens = () => {
  try {
    return Number(localStorage.getItem(NOTICE_KEY)) || 0
  } catch {
    return 0
  }
}
const MEAL_STEPS = ['Looking at the photo…', 'Separating ingredients…', 'Breaking down macros…', 'Adding it up…']
const HINTS: [string, string][] = [
  ['Plan my day', 'Plan my day'],
  ['Review my week', 'Review my week'],
  ['Log a meal', 'I had '],
  ['A medicine I take', 'I take '],
  ['I took my dose', 'I took my '],
  ['Note an injury', 'I hurt my '],
]

/**
 * The photo added to the message, shown above the box as in the AI Elements attachments example: a square preview with a round ✕ on its
 * corner. The example shows the ✕ only on hover, which a finger cannot do, so here it is always there and bigger.
 */
function AddedFiles() {
  const added = usePromptInputAttachments()
  if (!added.files.length) return null
  return (
    <PromptInputHeader>
      <Attachments variant="grid" className="ml-0">
        {added.files.map((f) => (
          <Attachment key={f.id} data={f} onRemove={() => added.remove(f.id)}>
            <AttachmentPreview />
            <AttachmentRemove className="top-1 right-1 size-9 opacity-100 [&>svg]:size-4" />
          </Attachment>
        ))}
      </Attachments>
    </PromptInputHeader>
  )
}

/** Send is on once there is a message or a file, and off while an answer is on its way. */
function SendButton({ thinking, text }: { thinking: boolean; text: string }) {
  const added = usePromptInputAttachments()
  return <PromptInputSubmit aria-label="Send" size="icon-sm" className="size-11 rounded-full" status={thinking ? 'submitted' : undefined} disabled={thinking || (!text.trim() && added.files.length === 0)} />
}

/**
 * The camera button: a menu to take a photo or choose one. As in the AI Elements chatbot, the photo is added to the message as an attachment,
 * shown above the box with a way to take it off, and nothing is sent until Send and the card that asks first. The two pickers are the inputs
 * the menu opens (and that the sheet opens itself when it was asked to start with the camera or a report).
 */
function PhotoMenu({ cam, gal, intent, photo }: { cam: RefObject<HTMLInputElement | null>; gal: RefObject<HTMLInputElement | null>; intent: RefObject<Kind | null>; photo: RefObject<File | null> }) {
  const added = usePromptInputAttachments()
  const take = (input: HTMLInputElement) => {
    const f = input.files?.[0]
    input.value = ''
    if (f) {
      photo.current = f
      added.add([f])
    }
  }
  const open = (input: RefObject<HTMLInputElement | null>) => {
    intent.current = null
    input.current?.click()
  }
  return (
    <>
      <PromptInputActionMenu>
        <PromptInputActionMenuTrigger aria-label="Add a photo" className="size-11 rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]">
          <HealthIcon name="camera" size={20} />
        </PromptInputActionMenuTrigger>
        <PromptInputActionMenuContent className="min-w-48">
          <PromptInputActionMenuItem className="min-h-11 gap-2.5 text-base" onSelect={() => open(cam)}>
            <HealthIcon name="camera" size={18} />
            Take a photo
          </PromptInputActionMenuItem>
          <PromptInputActionMenuItem className="min-h-11 gap-2.5 text-base" onSelect={() => open(gal)}>
            <ImageIcon aria-hidden="true" size={18} />
            Choose a photo
          </PromptInputActionMenuItem>
        </PromptInputActionMenuContent>
      </PromptInputActionMenu>
      <label className="sr-only">
        <span>Take a photo of a meal</span>
        <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => take(e.currentTarget)} />
      </label>
      <label className="sr-only">
        <span>Choose a photo</span>
        <input ref={gal} type="file" accept="image/*" className="sr-only" onChange={(e) => take(e.currentTarget)} />
      </label>
    </>
  )
}

const COMPANY: Record<string, string> = { google: 'Google', openai: 'OpenAI', anthropic: 'Anthropic' }

/** Which Gemini model answers: the automatic pick (the newest this key can use), or one of the usual ones. */
function ModelPick() {
  const [open, setOpen] = useState(false)
  // With an AI Gateway key the picker is the gateway's models; without, Gemini's own.
  const gateway = !!gatewayKey.get()
  const [model, setModel] = useState(() => (gateway ? gatewayModel.get() : modelOverride.get()))
  const choose = (id: string) => {
    haptics.select()
    if (gateway) gatewayModel.set(id)
    else modelOverride.set(id)
    setModel(id)
    setOpen(false)
  }
  // The gateway's models are grouped by the company that makes them (the part before the slash); Gemini's own are one group.
  const groups: [string, string[]][] = gateway
    ? Object.entries(
        GATEWAY_MODELS.reduce<Record<string, string[]>>((acc, id) => {
          const c = id.split('/')[0]
          ;(acc[c] ??= []).push(id)
          return acc
        }, {}),
      ).map(([c, ids]): [string, string[]] => [COMPANY[c] ?? c, ids])
    : [['Gemini', ['', ...GEMINI_MODELS]]]
  return (
    <ModelSelector open={open} onOpenChange={setOpen}>
      <ModelSelectorTrigger asChild>
        <PromptInputButton aria-label="Choose the model" className="min-h-11 rounded-full px-3">
          <SparklesIcon size={16} />
          <ModelSelectorName className="max-w-[7.5rem] truncate">{(model || 'Automatic').split('/').pop()}</ModelSelectorName>
        </PromptInputButton>
      </ModelSelectorTrigger>
      <ModelSelectorContent title={gateway ? 'AI Gateway model' : 'Gemini model'}>
        <ModelSelectorInput placeholder="Search models…" />
        <ModelSelectorList>
          <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
          {groups.map(([heading, ids]) => (
            <ModelSelectorGroup heading={heading} key={heading}>
              {ids.map((id) => (
                <ModelSelectorItem key={id || 'auto'} value={id || 'automatic'} onSelect={() => choose(id)}>
                  <ModelSelectorName>{id ? id.split('/').pop() : 'Automatic (newest this key can use)'}</ModelSelectorName>
                  {model === id ? <CheckIcon className="ml-auto size-4" /> : <span className="ml-auto size-4" />}
                </ModelSelectorItem>
              ))}
            </ModelSelectorGroup>
          ))}
        </ModelSelectorList>
      </ModelSelectorContent>
    </ModelSelector>
  )
}

export default function ChatSheet({ onClose, props }: SheetViewProps) {
  const start = props.start === 'meal' || props.start === 'doc' ? props.start : 'type'
  const question = typeof props.question === 'string' ? props.question : ''
  const [items, setItems] = useState<Item[]>([])
  const [showNotice] = useState(() => noticeOpens() < NOTICE_TIMES)
  const { data } = useHealth()
  const { openSheet } = useHealthUi()
  /** "View food log" after a meal is saved: the food log takes the chat's place, and the chat stays in "Earlier chats". */
  const viewFood = () => {
    haptics.tap()
    openSheet('food')
  }
  /** The conversation as the download wants it: what was said, by whom (cards and photos are not text). */
  const saveable = items.flatMap((i) => (i.kind === 'bubble' ? [{ id: String(i.id), role: i.who === 'you' ? ('user' as const) : ('assistant' as const), parts: [{ type: 'text' as const, text: i.text }] }] : []))
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [hints, setHints] = useState(true)
  const [hasKey, setHasKey] = useState(() => !!chatKey())
  const nextId = useRef(1)
  const history = useRef<Turn[]>([])
  /** Which saved conversation this is (made when the first message is sent), and how many turns of it are already saved. */
  const chatId = useRef<string | null>(null)
  const chatStart = useRef(0)
  const savedTurns = useRef(0)
  const [view, setView] = useState<'chat' | 'history'>('chat')
  const doc = useRef<DocState | null>(null)
  const busy = useRef(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)
  /** What the sheet was opened for (a meal photo, or a report), so that photo is not asked about again. Empty when it came from the menu. */
  const intent = useRef<Kind | null>(null)
  const counted = useRef(false)
  /** The photo added to the message (kept as it was picked, so Send does not have to read it back from the attachment). */
  const photo = useRef<File | null>(null)

  // Every finished exchange is kept on the phone (words only), so the conversation can be opened again from "Earlier chats".
  useEffect(() => {
    if (thinking) return
    const turns = items.flatMap((i) => (i.kind === 'bubble' ? [{ who: i.who, text: i.text, ...(i.note ? { note: i.note } : {}) }] : []))
    if (!turns.some((t) => t.who === 'you') || turns.length === savedTurns.current) return
    chatId.current ??= newChatId()
    if (!chatStart.current) chatStart.current = Date.now()
    savedTurns.current = turns.length
    void saveChat({ id: chatId.current, title: titleOf(turns), createdAt: chatStart.current, updatedAt: Date.now(), turns })
  }, [items, thinking])

  /** A saved conversation is put back on screen, and the next message carries on in it. */
  function openChat(c: SavedChat) {
    if (busy.current) return
    chatId.current = c.id
    chatStart.current = c.createdAt
    savedTurns.current = c.turns.length
    history.current = c.turns.map((t) => ({ who: t.who, text: t.text }))
    nextId.current = c.turns.length + 1
    setItems(c.turns.map((t, n) => ({ id: n + 1, kind: 'bubble' as const, who: t.who, text: t.text, note: t.note })))
    setHints(false)
    setView('chat')
  }

  /** The next message starts a conversation of its own; the one on screen stays in "Earlier chats". */
  function newChat() {
    if (busy.current) return
    chatId.current = null
    chatStart.current = 0
    savedTurns.current = 0
    history.current = []
    setItems([])
    setText('')
    setHints(true)
    haptics.tap()
  }

  const push = (item: NewItem) => {
    const id = nextId.current++
    setItems((cur) => [...cur, { ...item, id } as Item])
    return id
  }
  const drop = (id: number) => setItems((cur) => cur.filter((i) => i.id !== id))
  const swap = (id: number, item: NewItem) => setItems((cur) => cur.map((i) => (i.id === id ? ({ ...item, id } as Item) : i)))
  const change = (id: number, fn: (i: Item) => Item) => setItems((cur) => cur.map((i) => (i.id === id ? fn(i) : i)))

  /** The answer and its cards. `into` is a bubble already on screen (the one the answer was streamed into), which is finished in place. */
  function show(reply: string, actions: Action[], fromDoc = false, switched = '', into?: number) {
    history.current.push({ who: 'assistant', text: reply })
    const note = fromDoc && !actions.length ? 'Nothing to record from this file.' : switched || undefined
    if (into !== undefined) change(into, (i) => (i.kind === 'bubble' ? { ...i, text: reply, note } : i))
    else push({ kind: 'bubble', who: 'assistant', text: reply, note })
    for (const action of actions) push({ kind: 'action', action, fromDoc })
  }

  /** Several cards from one document can be saved: they all share one stored copy of it. */
  function keepDoc(fromDoc: boolean): Promise<string | undefined> {
    const d = doc.current
    if (!d || !fromDoc) return Promise.resolve(undefined)
    d.saved ??= R.addDocument(d.file, d.summary).then((x) => x.id)
    return d.saved
  }

  /** A line saying another model answered, when the one picked did not work. */
  const switchedNote = (model?: string, tried?: string[]) => (model && tried?.length ? `Answered by ${model} after ${tried[0]} did not work.` : '')

  /** The answer did not come: say why, with a button to send the same thing again (a different model is tried first when one just failed). */
  function failed(id: number, e: unknown, again: () => void) {
    swap(id, { kind: 'failed', text: aiError(e), retry: again, refused: keyRefused(e) || (e instanceof GeminiError && (e.status === 402 || e.status === 403)) })
  }

  async function ask(said: string, again = false) {
    if (busy.current || !said.trim()) return
    const key = chatKey()
    if (!key && !DEMO) {
      toast('Add your AI Gateway or Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    if (!again) setText('')
    if (!again) push({ kind: 'bubble', who: 'you', text: said })
    const wait = push({ kind: 'typing', label: again ? 'Trying again' : 'Thinking' })
    try {
      // Today's numbers, as far as the person allowed on the AI page, so "tell me about my day" can be answered.
      // The answer is written into a bubble as it arrives; "Thinking" stays until the first words.
      let streaming = false
      const live = (soFar: string) => {
        if (!soFar) return
        if (!streaming) {
          streaming = true
          swap(wait, { kind: 'bubble', who: 'assistant', text: soFar })
        } else change(wait, (i) => (i.kind === 'bubble' ? { ...i, text: soFar } : i))
      }
      const r = await chat(key, history.current, said, data ? coachContext(data) : '', live)
      history.current.push({ who: 'you', text: said })
      if (!streaming) drop(wait)
      show(r.reply, r.actions, false, switchedNote(r.model, r.tried), streaming ? wait : undefined)
    } catch (e) {
      failed(wait, e, () => void ask(said, true))
    } finally {
      busy.current = false
      setThinking(false)
    }
  }

  async function offer(f: File, kinds: Kind[], note = '') {
    if (busy.current) return
    if (f.size > MAX_FILE) {
      toast('That file is over 10 MB. Try a smaller one or a photo of the page.')
      return
    }
    const id = push({ kind: 'choose', file: f, small: null, kinds, preparing: true, note })
    try {
      const small = await photoToJpeg(f)
      if (kinds.length === 1) {
        drop(id)
        void transmit(f, kinds[0], small, false, note)
      } else {
        change(id, (i) => (i.kind === 'choose' ? { ...i, small, preparing: false } : i))
      }
    } catch (e) {
      drop(id)
      toast(errText(e))
    }
  }

  async function transmit(f: File, kind: Kind, small: Packed | null, again = false, note = '') {
    if (busy.current) return
    const key = chatKey()
    if (!key && !DEMO) {
      toast('Add your AI Gateway or Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    if (!again) push({ kind: 'bubble', who: 'you', text: (kind === 'meal' ? 'Photo of a meal' : f.name || 'Document') + (note ? `: ${note}` : ''), img: small?.dataUrl })
    const wait = push(kind === 'meal' ? { kind: 'typing', label: 'Estimating the meal', steps: MEAL_STEPS } : { kind: 'typing', label: 'Reading the document' })
    try {
      if (kind === 'meal') {
        const est = DEMO && !key ? await demoEstimate(false, '') : await estimateFromPhoto(key, small!.base64, note, true)
        drop(wait)
        history.current.push({ who: 'assistant', text: `Meal photo: ${est.name}, about ${Math.round(est.calories)} kcal.` })
        push({ kind: 'bubble', who: 'assistant', text: `${est.name}: about ${Math.round(est.calories)} kcal (${est.confidence} confidence). Change an amount if it is off, then save.` })
        push({ kind: 'meal', est, photo: small?.dataUrl })
      } else {
        let base64: string
        let mime = f.type
        if (f.type.startsWith('image/')) {
          base64 = (await photoToJpeg(f, 1280, 0.8)).base64
          mime = 'image/jpeg'
        } else {
          const buf = new Uint8Array(await f.arrayBuffer())
          let bin = ''
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
          base64 = btoa(bin)
          mime = 'application/pdf'
        }
        const r = await readDocument(key, base64, mime, note)
        doc.current = { file: f, summary: r.reply }
        drop(wait)
        show(r.reply, r.actions, true, switchedNote(r.model, r.tried))
      }
    } catch (e) {
      failed(wait, e, () => void transmit(f, kind, small, true, note))
    } finally {
      busy.current = false
      setThinking(false)
    }
  }

  // What the sheet was opened for: the camera, the file chooser, a question to send, or just the box to type in.
  useEffect(() => {
    if (!counted.current) {
      counted.current = true
      try {
        localStorage.setItem(NOTICE_KEY, String(noticeOpens() + 1))
      } catch {
        /* not kept */
      }
    }
    const t = window.setTimeout(
      () => {
        if (start === 'meal') {
          intent.current = 'meal'
          cam.current?.click()
        } else if (start === 'doc') {
          intent.current = 'doc'
          gal.current?.click()
        }
        else if (question) void ask(question)
        else box.current?.focus()
      },
      start === 'type' && !question ? 350 : 0,
    )
    return () => window.clearTimeout(t)
  }, []) // once, when the sheet opens

  /**
   * What is sent from the box. A photo added to the message goes with the words as one message: the card that asks first appears, and the
   * words travel with the photo as a note on it ("this was lunch"). Without a photo, the words are sent as a question.
   */
  const sent = async (m: PromptInputMessage) => {
    const part = m.files[0]
    if (part) {
      const f = photo.current ?? (await (async () => { const blob = await (await fetch(part.url)).blob(); return new File([blob], part.filename ?? 'photo', { type: part.mediaType || blob.type }) })())
      photo.current = null
      const kinds: Kind[] = intent.current ? [intent.current] : ['meal', 'doc']
      intent.current = null
      setText('')
      await offer(f, kinds, m.text.trim())
      return
    }
    if (m.text.trim()) void ask(m.text)
  }

  return (
    <HSheet open onClose={onClose} title="Coach" variant="page" fill>
      {/* `ai-scope` gives the AI Elements parts the app's own colours (see index.css). */}
      <PortalRoot.Provider value={root}>
      <div ref={setRoot} className="ai-scope flex min-h-0 flex-1 flex-col gap-2.5">
        {!DEMO && !hasKey && (
          <KeyBox chat lead="Add your Vercel AI Gateway key (or a Gemini key) to use the chat. It is saved only on this phone." onSaved={() => setHasKey(true)} />
        )}

        {view === 'history' ? (
          <ChatHistory onOpen={openChat} onBack={() => setView('chat')} />
        ) : (
          <>
        <Conversation aria-label="Conversation" className="min-h-0 flex-1">
          <div className="absolute left-0.5 top-0.5 z-10 flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Earlier chats"
              onClick={() => {
                haptics.tap()
                setView('history')
              }}
              className="size-10 rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]"
            >
              <HistoryIcon className="size-4" />
            </Button>
            {items.length > 0 && (
              <Button type="button" variant="outline" size="icon" aria-label="New chat" disabled={thinking} onClick={newChat} className="size-10 rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]">
                <SquarePenIcon className="size-4" />
              </Button>
            )}
          </div>
          <ConversationContent className="gap-4 px-0.5 py-1 pt-12">
            {items.length === 0 && (
              <ConversationEmptyState
                icon={<AiStrands working={thinking} className="h-28 w-60" />}
                title="How can I help today?"
                description="Ask about your day, plan the next step, or log a meal, a medicine or an injury."
                className="[&_h3]:text-lg [&_h3]:text-ink [&_p]:text-base [&_p]:text-ink-2"
              />
            )}
            {items.map((it) => {
              switch (it.kind) {
                case 'bubble': {
                  const mine = it.who === 'you'
                  return (
                    <Message key={it.id} from={mine ? 'user' : 'assistant'} className="max-w-[92%]">
                      <MessageContent className={cn('text-base leading-relaxed text-ink', mine && 'rounded-2xl rounded-br-md px-4 py-3 group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground', !mine && 'rounded-2xl rounded-bl-md bg-surface px-4 py-3 shadow-[0_0_0_1px_var(--ring)]')}>
                        {it.img && <img src={it.img} alt="" className="max-h-44 w-full max-w-56 rounded-xl object-cover" />}
                        {mine ? <p className="whitespace-pre-wrap">{it.text}</p> : <MessageResponse>{it.text}</MessageResponse>}
                        {it.note && <p className="border-t border-line pt-2 text-sm leading-snug text-ink-2">{it.note}</p>}
                      </MessageContent>
                    </Message>
                  )
                }
                case 'failed':
                  return (
                    <Message key={it.id} from="assistant" className="max-w-[90%]">
                      <MessageContent className="gap-2 rounded-2xl rounded-bl-md bg-surface px-4 py-3 text-base leading-relaxed text-ink shadow-[0_0_0_1px_var(--ring)]">
                        <p role="alert" className="grid gap-1">
                          <b className="font-semibold">That did not work</b>
                          <span>{it.text.split(/ Tried /)[0]}</span>
                          {it.text.includes(' Tried ') && <span className="text-sm text-ink-2">{`Tried ${it.text.split(/ Tried /)[1]}`}</span>}
                        </p>
                        {it.refused ? (
                          <p className="text-sm text-ink-2">Fix the key under More, then send it again.</p>
                        ) : (
                          <button
                            type="button"
                            disabled={thinking}
                            onClick={() => {
                              haptics.tap()
                              drop(it.id)
                              it.retry()
                            }}
                            className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground active:opacity-70 disabled:opacity-50"
                          >
                            <RotateCcwIcon size={16} aria-hidden="true" />
                            Try again
                          </button>
                        )}
                      </MessageContent>
                    </Message>
                  )
                case 'typing':
                  return <Typing key={it.id} label={it.label} steps={it.steps} />
                case 'action':
                  return (
                    <ActionCard
                      key={it.id}
                      action={it.action}
                      onSave={async (type, values) => commitAction(type, values, { docId: await keepDoc(it.fromDoc) })}
                      onDismiss={() => drop(it.id)}
                      onViewFood={viewFood}
                    />
                  )
                case 'meal':
                  return <MealEditor key={it.id} estimate={it.est} photo={it.photo} onSkip={() => drop(it.id)} onViewFood={viewFood} />
                case 'choose':
                  if (it.preparing) return <Typing key={it.id} label="Preparing the photo" />
                  return (
                    <Message key={it.id} from="assistant" className="max-w-[92%]">
                      <MessageContent className="gap-3 rounded-2xl rounded-bl-md bg-surface px-4 py-3 text-base leading-relaxed text-ink shadow-[0_0_0_1px_var(--ring)]">
                        {it.small && <img src={it.small.dataUrl} alt="The photo you chose" className="max-h-44 w-full max-w-56 rounded-xl object-cover" />}
                        <p>What is this photo?</p>
                        <div className="flex flex-wrap items-center gap-2">
                          {it.kinds.map((k, n) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => {
                                haptics.tap()
                                drop(it.id)
                                void transmit(it.file, k, it.small, false, it.note)
                              }}
                              className={cn(
                                'min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold active:opacity-70',
                                n === 0 ? 'bg-primary text-primary-foreground' : 'bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]',
                              )}
                            >
                              {k === 'meal' ? 'A meal' : 'A report'}
                            </button>
                          ))}
                          <button type="button" onClick={() => drop(it.id)} className="min-h-11 cursor-pointer rounded-full px-3 text-sm font-medium text-ink-2 active:opacity-70">
                            Cancel
                          </button>
                        </div>
                      </MessageContent>
                    </Message>
                  )
              }
            })}
          </ConversationContent>
          {saveable.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Save this chat"
              onClick={() => {
                haptics.tap()
                const md = messagesToMarkdown(saveable, (m) => `**${m.role === 'user' ? 'You' : 'Assistant'}:** ${m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('')}`)
                void shareOrDownload(`chat-${new Date().toISOString().slice(0, 10)}.md`, 'text/markdown', md)
              }}
              className="absolute right-0.5 top-0.5 size-10 rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]"
            >
              <DownloadIcon className="size-4" />
            </Button>
          )}
          <ConversationScrollButton aria-label="Jump to the latest message" className="size-11" />
        </Conversation>

        {hints && (
          <Suggestions role="group" aria-label="Things to try" className="-mx-1 px-1 py-1 [&_[data-slot=scroll-area-viewport]]:py-1">
            {HINTS.map(([label, fill]) => (
              <Suggestion
                key={label}
                suggestion={fill}
                size="default"
                className="min-h-11 shrink-0 border-0 bg-surface px-4 text-sm font-medium text-ink shadow-[0_0_0_1px_var(--ring)]"
                onClick={(s) => {
                  haptics.select()
                  setText(s)
                  box.current?.focus()
                  setHints(false)
                }}
              >
                {label}
              </Suggestion>
            ))}
          </Suggestions>
        )}

        <PromptInput
          accept="image/*"
          maxFiles={1}
          maxFileSize={MAX_FILE}
          onError={(e) => toast(e.code === 'max_file_size' ? 'That file is over 10 MB. Try a smaller one or a photo of the page.' : e.code === 'accept' ? 'Add a photo for now.' : 'One file at a time.')}
          onSubmit={sent}
          className="rounded-3xl"
        >
          <AddedFiles />
          <PromptInputBody>
            <PromptInputTextarea
              ref={box}
              maxLength={500}
              autoComplete="off"
              enterKeyHint="send"
              aria-label="Message"
              placeholder="I had two eggs and toast…"
              value={text}
              onChange={(e) => setText(e.currentTarget.value)}
              className="min-h-12 text-base"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              <PhotoMenu cam={cam} gal={gal} intent={intent} photo={photo} />
              <ModelPick />
            </PromptInputTools>
            <SendButton thinking={thinking} text={text} />
          </PromptInputFooter>
        </PromptInput>
        {showNotice && <p className="text-xs leading-snug text-ink-2">{aiNotice()}</p>}
          </>
        )}
      </div>
      </PortalRoot.Provider>
    </HSheet>
  )
}
