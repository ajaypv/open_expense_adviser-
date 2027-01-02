/**
 * The coach's conversation, as one piece that can sit in a sheet or fill the Coach page: it knows the person's logs, plan and goals, and also turns plain
 * words, a photo or a document into things to save (a meal, a medicine, a dose, an injury, something to remember). Every action is shown as a card the person
 * can edit, and nothing is saved until Save is tapped. Choosing an attachment only previews it; Send starts processing it.
 * On the page (layout "page") it shows the page's own content while there are no messages, and takes over the page once the first one is sent.
 */
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from '@/components/ai-elements/conversation'
import { Button } from '@/components/ui/button'
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message'
import { Attachment, AttachmentPreview, AttachmentRemove, Attachments } from '@/components/ai-elements/attachments'
import { PromptInput, PromptInputActionMenu, PromptInputActionMenuContent, PromptInputActionMenuItem, PromptInputActionMenuTrigger, PromptInputBody, PromptInputButton, PromptInputFooter, PromptInputHeader, PromptInputSubmit, PromptInputTextarea, PromptInputTools, usePromptInputAttachments } from '@/components/ai-elements/prompt-input'
import type { PromptInputMessage } from '@/components/ai-elements/prompt-input'
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion'
import { PortalRoot } from '@/lib/portal'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { cx } from '@/utils/cx'
import { useBackClose } from '@/ui/backStack'
import { AudioLinesIcon, CameraIcon, FileTextIcon, HistoryIcon, InfoIcon, ImageIcon, MicIcon, RotateCcwIcon, SquarePenIcon } from 'lucide-react'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { DEMO, errText } from '../../../core/util'
import { chat, readDocument } from '../../../data/assistant'
import { newChatId, saveChat, titleOf } from '../../../data/chatLog'
import type { SavedChat } from '../../../data/chatLog'
import { coachContext } from '../../../data/coach'
import type { Action, Turn } from '../../../data/assistant'
import { localCoachOn } from '../../../data/overnight'
import { chatgptCoachOn, getChatGptSnapshot, signInWithChatGpt, subscribeChatGpt } from '../../../data/chatgptAuth'
import { GeminiError, chatKey, demoEstimate, estimateFromPhoto, photoToJpeg } from '../../../data/gemini'
import type { FoodEstimate, Packed } from '../../../data/gemini'
import * as R from '../../../data/records'
import { readBodyScan } from '../../../data/bodyScanRead'
import type { ScanReading } from '../../../data/bodyScanRead'
import { ScanCard } from './ScanCard'
import { KeyBox } from '../../food/KeyBox'
import { MealEditor } from '../../food/MealEditor'
import { aiError, keyRefused } from '../../food/aiError'
import { ModelPick } from '../../sheets/ModelPick'
import { ActionCard } from './ActionCard'
import { AiStrands } from './AiStrands'
import { ChatHistory } from './ChatHistory'
import { ListenButton } from './ListenButton'
import { Typing } from './Typing'
import { MAX_FILE, aiNotice, commitAction } from './chatActions'
import { useKeyboardOpen } from '../../useKeyboardOpen'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'
import { clearCoachRequest, useCoachRequest } from '../../../data/coachRequest'

type Kind = 'meal' | 'doc' | 'scan'
type Item =
  | { id: number; kind: 'bubble'; who: Turn['who']; text: string; img?: string; note?: string }
  | { id: number; kind: 'failed'; text: string; retry: () => void; refused: boolean }
  | { id: number; kind: 'typing'; label: string; steps?: string[] }
  | { id: number; kind: 'action'; action: Action; fromDoc: boolean }
  | { id: number; kind: 'meal'; est: FoodEstimate; photo?: string }
  | { id: number; kind: 'scan'; reading: ScanReading; photo: string }
  | { id: number; kind: 'choose'; file: File; small: Packed | null; kinds: Kind[]; preparing: boolean; note: string }

type NewItem = Item extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never

interface DocState {
  file: File
  summary: string
  saved?: Promise<string>
}

const PILL = '[&_[data-slot=input-group]]:!flex-row [&_[data-slot=input-group]]:!items-center [&_[data-slot=input-group]]:!rounded-full [&_[data-slot=input-group]]:!min-h-[52px] [&_[data-slot=input-group]]:!gap-1'
const HEADER_BUTTON = 'size-11 rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]'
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
function AddedFiles({ onCount }: { onCount?: (n: number) => void }) {
  const added = usePromptInputAttachments()
  const n = added.files.length
  useEffect(() => onCount?.(n), [n, onCount])
  if (!n) return null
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

/** Minimal safe wrapper for Web Speech API dictation (works in Chrome & Android WebView when available). */
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeechCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as Record<string, unknown>
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => SpeechRecognitionLike) | null
}

/**
 * Right-side action controls matching the minimal pill composer:
 * circular Mic button + crisp white circular Voice/Send button.
 */
function RightActions({
  thinking,
  text,
  round,
  listening,
  onToggleVoice,
}: {
  thinking: boolean
  text: string
  round?: boolean
  listening?: boolean
  onToggleVoice?: () => void
}) {
  const added = usePromptInputAttachments()
  const hasPayload = text.trim().length > 0 || added.files.length > 0
  if (!round) {
    return (
      <PromptInputSubmit
        aria-label="Send"
        status={thinking ? 'submitted' : undefined}
        disabled={thinking || !hasPayload}
      />
    )
  }
  return (
    <div className="me-2 flex shrink-0 items-center gap-2">
      {onToggleVoice && !hasPayload && !thinking && (
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={listening ? 'Stop voice input' : 'Voice input'}
          aria-pressed={listening}
          className={cx(
            'grid size-9 shrink-0 place-items-center rounded-full transition-all duration-150 active:scale-95',
            listening
              ? 'animate-pulse bg-[#F43F5E]/20 text-[#FB7185]'
              : 'bg-[#26262C] text-[#D4D4D8] hover:bg-[#32323A]',
          )}
        >
          <MicIcon aria-hidden="true" className="size-[17px]" strokeWidth={1.75} />
        </button>
      )}
      {hasPayload || thinking ? (
        <PromptInputSubmit
          className="size-9 shrink-0 rounded-full !bg-[#FAFAFA] !text-[#09090B] shadow-none hover:!bg-[#E4E4E7]"
          aria-label="Send"
          status={thinking ? 'submitted' : undefined}
          disabled={thinking || !hasPayload}
        />
      ) : (
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={listening ? 'Stop voice chat' : 'Start voice input'}
          className={cx(
            'grid size-9 shrink-0 place-items-center rounded-full transition-all duration-150 active:scale-95',
            listening ? 'animate-pulse bg-[#FB7185] text-white' : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]',
          )}
        >
          <AudioLinesIcon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
        </button>
      )}
    </div>
  )
}

/**
 * The menu and page shortcuts share the same inputs and attachment preview.
 */
type Picker = RefObject<HTMLInputElement | null>

function PhotoMenu({
  cam,
  gal,
  pdf,
  report,
  open,
  onFile,
  onOpenChange,
}: {
  cam: Picker
  gal: Picker
  pdf: Picker
  report: Picker
  open: (input: Picker) => void
  onFile: (file: File) => void
  onOpenChange?: (isOpen: boolean) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const setOpen = (next: boolean) => {
    setMenuOpen(next)
    onOpenChange?.(next)
  }
  const added = usePromptInputAttachments()
  const take = (input: HTMLInputElement) => {
    const f = input.files?.[0]
    input.value = ''
    if (f) {
      onFile(f)
      added.add([f])
    }
  }
  return (
    <>
      <PromptInputActionMenu open={menuOpen} onOpenChange={setOpen}>
        <PromptInputActionMenuTrigger
          aria-label="Add a photo"
          className="size-9 rounded-full bg-[#26262C] text-[#D4D4D8] transition-transform duration-150 hover:bg-[#32323A] data-[state=open]:rotate-45 data-[state=open]:bg-[#32323A]"
        />
        <PromptInputActionMenuContent
          side="top"
          align="start"
          sideOffset={10}
          avoidCollisions={false}
          className="z-[120] w-48 overflow-hidden rounded-2xl border border-white/[0.11] bg-[#18181C] p-1.5 text-[#FAFAFA] shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <PromptInputActionMenuItem
            onSelect={() => open(cam)}
            className="h-10 cursor-pointer gap-2.5 rounded-xl px-3 text-[13.5px] font-medium text-[#FAFAFA] focus:bg-white/[0.08] focus:text-[#FAFAFA]"
          >
            <CameraIcon aria-hidden="true" className="size-4 shrink-0 text-[#A1A1AA]" />
            Take a photo
          </PromptInputActionMenuItem>
          <PromptInputActionMenuItem
            onSelect={() => open(gal)}
            className="h-10 cursor-pointer gap-2.5 rounded-xl px-3 text-[13.5px] font-medium text-[#FAFAFA] focus:bg-white/[0.08] focus:text-[#FAFAFA]"
          >
            <ImageIcon aria-hidden="true" className="size-4 shrink-0 text-[#A1A1AA]" />
            Choose a photo
          </PromptInputActionMenuItem>
          <PromptInputActionMenuItem
            onSelect={() => open(pdf)}
            className="h-10 cursor-pointer gap-2.5 rounded-xl px-3 text-[13.5px] font-medium text-[#FAFAFA] focus:bg-white/[0.08] focus:text-[#FAFAFA]"
          >
            <FileTextIcon aria-hidden="true" className="size-4 shrink-0 text-[#A1A1AA]" />
            Choose a PDF
          </PromptInputActionMenuItem>
        </PromptInputActionMenuContent>
      </PromptInputActionMenu>
      <label className="sr-only">
        <span>Take a photo of a meal</span>
        <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => take(e.currentTarget)} />
      </label>
      <label className="sr-only">
        <span>Choose a PDF</span>
        <input ref={pdf} type="file" accept="application/pdf" className="sr-only" onChange={(e) => take(e.currentTarget)} />
      </label>
      <input ref={report} type="file" hidden aria-label="Choose a report" accept="image/*,application/pdf" onChange={(e) => take(e.currentTarget)} />
      <label className="sr-only">
        <span>Choose a photo</span>
        <input ref={gal} type="file" accept="image/*" className="sr-only" onChange={(e) => take(e.currentTarget)} />
      </label>
    </>
  )
}

export interface CoachChatProps {
  layout: 'sheet' | 'page'
  /** The sheet is opened for something (the camera, a file, a question); the page is told by a request instead (coachRequest.ts). */
  start?: 'type' | 'meal' | 'doc' | 'scan'
  question?: string
  empty?: (ask: (question: string) => void, tools: {
    actions: ReactNode
    setup: ReactNode
    logMeal: () => void
    addPdf: () => void
  }) => ReactNode
  /** Where the sheet's header buttons (New chat, Earlier chats) are drawn: the sheet takes them, the page draws them itself. */
  setActions?: (node: ReactNode) => void
}

export function CoachChat({ layout, start = 'type', question = '', empty, setActions }: CoachChatProps) {
  const page = layout === 'page'
  const fade = useScrollFade()
  const [items, setItems] = useState<Item[]>([])
  // Where messages go is said when the person asks (the ⓘ beside the model), not under the box all the time.
  const [about, setAbout] = useState(false)
  // On the page the box is one line until it is used: a pill with the + and Send. Touching it, typing, or adding a photo opens it into the card with the model choice.
  const [focused, setFocused] = useState(false)
  const [modelOpen, setModelOpen] = useState(false)
  const modelOpenRef = useRef(false)
  const [files, setFiles] = useState(0)
  const { data } = useHealth()
  const { openSheet } = useHealthUi()
  /** "View food log" after a meal is saved: the food log takes the chat's place, and the chat stays in "Earlier chats". */
  const viewFood = () => {
    haptics.tap()
    openSheet('food')
  }
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [hints, setHints] = useState(!page)
  const [listening, setListening] = useState(false)
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const toggleVoice = () => {
    if (listening) {
      recRef.current?.stop()
      setListening(false)
      return
    }
    const Ctor = getSpeechCtor()
    if (!Ctor) {
      toast('Voice input is not supported in this browser.')
      return
    }
    haptics.select()
    const baseText = text.trim()
    const rec = new Ctor()
    rec.lang = navigator.language || 'en-US'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (ev) => {
      const parts: string[] = []
      for (let i = 0; i < ev.results.length; i++) {
        const piece = ev.results[i]?.[0]?.transcript
        if (piece) parts.push(piece)
      }
      const heard = parts.join(' ').trim()
      if (heard) setText(baseText ? `${baseText} ${heard}` : heard)
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recRef.current = rec
    try {
      rec.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }
  useEffect(() => () => { recRef.current?.stop() }, [])
  const gpt = useSyncExternalStore(subscribeChatGpt, getChatGptSnapshot)
  const [hasKey, setHasKey] = useState(() => !!chatKey() || localCoachOn() || chatgptCoachOn())
  const canUseCoach = hasKey || chatgptCoachOn() || (gpt.native && gpt.connected && gpt.enabled)
  const nextId = useRef(1)
  const history = useRef<Turn[]>([])
  /** Which saved conversation this is (made when the first message is sent), and how many turns of it are already saved. */
  const chatId = useRef<string | null>(null)
  const chatStart = useRef(0)
  const savedTurns = useRef(0)
  const [view, setView] = useState<'chat' | 'history'>('chat')
  useBackClose(page && view === 'history', () => setView('chat'))
  const doc = useRef<DocState | null>(null)
  const busy = useRef(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)
  const pdf = useRef<HTMLInputElement>(null)
  const report = useRef<HTMLInputElement>(null)
  /** What the sheet was opened for (a meal photo, or a report), so that photo is not asked about again. Empty when it came from the menu. */
  const intent = useRef<Kind | null>(null)
  /** The photo added to the message (kept as it was picked, so Send does not have to read it back from the attachment). */
  const photo = useRef<File | null>(null)
  const pickFile = (input: Picker) => {
    if (files) return toast('Remove the attachment before adding another file.')
    intent.current = null
    input.current?.click()
  }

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
    setHints(!page)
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
    if (!key && !DEMO && !localCoachOn() && !chatgptCoachOn()) {
      toast('Sign in with ChatGPT, or add your AI Gateway or Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    if (!again && said === text) setText('')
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
    if (f.type === 'application/pdf') {
      // a PDF is read as it is (there is no picture to shrink)
      void transmit(f, 'doc', null, false, note)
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
    const gptOk = chatgptCoachOn() && (kind === 'meal' || kind === 'doc')
    if (!key && !DEMO && !gptOk && !(kind === 'doc' && localCoachOn())) {
      toast('Sign in with ChatGPT, or add your AI Gateway or Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    if (!again) push({ kind: 'bubble', who: 'you', text: (kind === 'meal' ? 'Photo of a meal' : kind === 'scan' ? 'Body composition report' : f.name || 'Document') + (note ? `: ${note}` : ''), img: small?.dataUrl })
    const wait = push(kind === 'meal' ? { kind: 'typing', label: 'Estimating the meal', steps: MEAL_STEPS } : kind === 'scan' ? { kind: 'typing', label: 'Reading your body report' } : { kind: 'typing', label: 'Reading the document' })
    try {
      if (kind === 'meal') {
        const est = DEMO && !key ? await demoEstimate(false, '') : await estimateFromPhoto(key, small!.base64, note, true)
        drop(wait)
        history.current.push({ who: 'assistant', text: `Meal photo: ${est.name}, about ${Math.round(est.calories)} kcal.` })
        push({ kind: 'bubble', who: 'assistant', text: `${est.name}: about ${Math.round(est.calories)} kcal (${est.confidence} confidence). Change an amount if it is off, then save.` })
        push({ kind: 'meal', est, photo: small?.dataUrl })
      } else if (kind === 'scan') {
        // A report is tall, small print, so it is read from a larger picture than a meal photo.
        const big = await photoToJpeg(f, 2400, 0.85)
        const reading = await readBodyScan(big.base64)
        drop(wait)
        history.current.push({ who: 'assistant', text: `Body report read: ${Object.keys(reading.values).length} numbers, weight ${reading.values.weight ?? 'unknown'} kg.` })
        push({ kind: 'bubble', who: 'assistant', text: 'I read these numbers from your report. Check them against it, then save.' })
        push({ kind: 'scan', reading, photo: big.dataUrl })
      } else {
        let base64: string
        let mime = f.type
        if (f.type.startsWith('image/')) {
          // read on this phone, a report's small print needs a larger picture than the cloud path gets
          base64 = (await photoToJpeg(f, localCoachOn() ? 2000 : 1280, localCoachOn() ? 0.85 : 0.8)).base64
          mime = 'image/jpeg'
        } else {
          const buf = new Uint8Array(await f.arrayBuffer())
          let bin = ''
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
          base64 = btoa(bin)
          mime = 'application/pdf'
        }
        const r = await readDocument(key, base64, mime, note, (page, pages) => change(wait, (i) => (i.kind === 'typing' ? { ...i, label: `Reading page ${page} of ${pages} on this phone` } : i)))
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

  const startRequest = useEffectEvent((what: NonNullable<CoachChatProps['start']>, prompt: string) => {
    if (what === 'type') {
      if (prompt) void ask(prompt)
      else box.current?.focus()
      return
    }
    if (files) return toast('Remove the attachment before adding another file.')
    intent.current = what
    const picker = what === 'meal' ? cam : what === 'doc' ? report : gal
    picker.current?.click()
  })
  useEffect(() => {
    if (page) return
    const t = window.setTimeout(
      () => startRequest(start, question),
      start === 'type' && !question ? 350 : 0,
    )
    return () => window.clearTimeout(t)
  }, [page, start, question])

  /**
   * With an attachment the words travel as a note ("this was lunch"). Without one they are sent as a question.
   */
  const sent = async (m: PromptInputMessage) => {
    const part = m.files[0]
    if (part) {
      const f = photo.current ?? (await (async () => { const blob = await (await fetch(part.url)).blob(); return new File([blob], part.filename ?? 'photo', { type: part.mediaType || blob.type }) })())
      photo.current = null
      const kinds: Kind[] = intent.current ? [intent.current] : f.type === 'application/pdf' ? ['doc'] : ['meal', 'doc', 'scan']
      intent.current = null
      setText('')
      await offer(f, kinds, m.text.trim())
      return
    }
    if (m.text.trim()) void ask(m.text)
  }

  const idle = items.length === 0 && view === 'chat'
  const open = !page || focused || modelOpen || text.trim() !== '' || files > 0 || about
  const pill = page && !open
  const typing = useKeyboardOpen()
  // In a conversation the input shares the available height with messages, even with an attachment or the keyboard open.
  const shell = !page
    ? 'flex min-h-0 flex-1 flex-col divide-y overflow-hidden'
    : idle
      ? cx('flex flex-col gap-2', typing
        ? 'min-h-[calc(100dvh-5rem-env(safe-area-inset-top))]'
        : 'min-h-[calc(100dvh-8rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]')
      : cx('flex min-h-64 flex-col', typing
        ? 'h-[calc(100dvh-5rem-env(safe-area-inset-top))]'
        : 'h-[calc(100dvh-8rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]')
  const composerOuter = !page
    ? 'grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)] gap-4 pt-4'
    : idle
      ? 'sticky bottom-0 z-20 mt-auto grid w-full shrink-0 grid-cols-[minmax(0,1fr)] gap-2.5 bg-gradient-to-t from-background-secondary-default from-75% to-transparent pt-2'
      : 'grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)] gap-2 pt-2'

  const setup = !DEMO && !canUseCoach ? (
    <div className="flex flex-col gap-3 rounded-3xl border border-border-button-default bg-background-primary-default p-4">
      <Button
        type="button"
        onClick={() => {
          void signInWithChatGpt()
            .then(() => { setHasKey(true); toast('Connected to ChatGPT') })
            .catch((e) => toast(errText(e)))
        }}
        className="min-h-12 w-full rounded-full bg-btn font-semibold text-btn-ink"
      >
        Continue with ChatGPT
      </Button>
      <KeyBox chat lead={page ? 'Or add a Gemini or AI Gateway key to chat. Your key stays on this phone.' : 'Or add your Vercel AI Gateway key (or a Gemini key) to use the chat. It is saved only on this phone.'} onSaved={() => setHasKey(true)} />
    </div>
  ) : null

  // The round buttons for a new chat and the earlier ones: in the sheet's header, on the page at the top right of the conversation.
  const actionNodes =
    view === 'chat' ? (
      <>
        {items.length > 0 && (
          <Button type="button" variant="outline" size="icon" aria-label="New chat" disabled={thinking} onClick={newChat} className={HEADER_BUTTON}>
            <SquarePenIcon className="size-5" />
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Earlier chats"
          disabled={thinking || files > 0}
          onClick={() => {
            haptics.tap()
            setView('history')
          }}
          className={HEADER_BUTTON}
        >
          <HistoryIcon className="size-5" />
        </Button>
      </>
    ) : null
  const hasItems = items.length > 0
  const resetFade = fade.reset
  useEffect(() => {
    if (!hasItems || view === 'history') resetFade()
  }, [hasItems, view, resetFade])
  useEffect(() => {
    setActions?.(actionNodes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasItems, thinking, files, view])

  // The page is told what to do by a request (the camera for a meal, a report to choose, a question to send); each is carried out once.
  const request = useCoachRequest()
  const handled = useRef(0)
  useEffect(() => {
    if (!page || !request || handled.current === request.n) return
    handled.current = request.n
    const { start: what, question: q } = request
    window.setTimeout(() => {
      clearCoachRequest()
      startRequest(what, q)
    }, 0)
  }, [page, request])

  return (
    <PortalRoot.Provider value={root}>
      <div ref={setRoot} className={shell}>
        {page && !idle && actionNodes && (
          <header className="flex shrink-0 items-center gap-2">
            <h1 className="me-auto text-title-2-semibold text-text-primary">Coach</h1>
            {actionNodes}
          </header>
        )}
        {!page && setup}

        {view === 'history' ? (
          <div className={page ? 'coach-history flex min-h-0 flex-1 flex-col' : 'flex min-h-0 flex-1 flex-col px-4 py-3'}>
            <ChatHistory onOpen={openChat} onBack={() => setView('chat')} />
          </div>
        ) : (
          <>
        {page && idle && empty ? (
          <div className="flex flex-col gap-3">{empty(ask, {
            actions: actionNodes,
            setup,
            logMeal: () => {
              if (!text.trim() && !files) setText('I had ')
              box.current?.focus()
            },
            addPdf: () => pickFile(pdf),
          })}</div>
        ) : (
        <Conversation aria-label="Conversation" className={page ? 'ai-chat min-h-0 flex-1' : 'min-h-0 flex-1'}
          onScrollCapture={page ? fade.onScrollCapture : undefined}>
          <ConversationContent scrollClassName={page ? 'overflow-y-auto overscroll-contain' : undefined} className={page ? 'gap-5 px-1 py-4' : undefined}>
            {items.length === 0 && (
              <ConversationEmptyState
                icon={<AiStrands className="h-24 w-56" />}
                title="How can I help today?"
                description="Ask about your day, plan the next step, or log a meal, a medicine or an injury."
              />
            )}
            {items.map((it) => {
              switch (it.kind) {
                case 'bubble': {
                  const mine = it.who === 'you'
                  return (
                    <Message key={it.id} from={mine ? 'user' : 'assistant'} className={page ? 'coach-message' : undefined}>
                      <MessageContent className={page ? 'text-body-2-regular group-[.is-user]:rounded-3xl group-[.is-user]:bg-background-primary-default' : undefined}>
                        {it.img && <img src={it.img} alt="" className="max-h-44 w-full max-w-56 rounded-md object-cover" />}
                        {mine ? <p className="whitespace-pre-wrap">{it.text}</p> : <MessageResponse>{it.text}</MessageResponse>}
                        {/* Reading an answer aloud is made only when this is pressed, and not while the answer is still being written. */}
                        {!mine && it.text.length >= 12 && !(thinking && it.id === items[items.length - 1]?.id) && <ListenButton text={it.text} />}
                        {it.note && <p className="border-t pt-2 text-xs text-muted-foreground">{it.note}</p>}
                      </MessageContent>
                    </Message>
                  )
                }
                case 'failed':
                  return (
                    <Message key={it.id} from="assistant">
                      <MessageContent>
                        <p role="alert" className="grid gap-1">
                          <b className="font-semibold">That did not work</b>
                          <span>{it.text.split(/ Tried /)[0]}</span>
                          {it.text.includes(' Tried ') && <span className="text-xs text-muted-foreground">{`Tried ${it.text.split(/ Tried /)[1]}`}</span>}
                        </p>
                        {it.refused ? (
                          <p className="text-xs text-muted-foreground">Fix the key under More, then send it again.</p>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            className="w-fit"
                            disabled={thinking}
                            onClick={() => {
                              haptics.tap()
                              drop(it.id)
                              it.retry()
                            }}
                          >
                            <RotateCcwIcon aria-hidden="true" />
                            Try again
                          </Button>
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
                case 'scan':
                  return <ScanCard key={it.id} reading={it.reading} photo={it.photo} onDone={() => drop(it.id)} onOpen={() => openSheet('scan')} />
                case 'choose':
                  if (it.preparing) return <Typing key={it.id} label="Preparing the photo" />
                  return (
                    <Message key={it.id} from="assistant">
                      <MessageContent>
                        {it.small && <img src={it.small.dataUrl} alt="The photo you chose" className="max-h-44 w-full max-w-56 rounded-md object-cover" />}
                        <p>What is this photo?</p>
                        <div className="flex flex-wrap items-center gap-2">
                          {it.kinds.map((k, n) => (
                            <Button
                              key={k}
                              type="button"
                              size="sm"
                              variant={n === 0 ? 'default' : 'outline'}
                              onClick={() => {
                                haptics.tap()
                                drop(it.id)
                                void transmit(it.file, k, it.small, false, it.note)
                              }}
                            >
                              {k === 'meal' ? 'A meal' : k === 'scan' ? 'A body scan' : 'A report'}
                            </Button>
                          ))}
                          <Button type="button" size="sm" variant="ghost" onClick={() => drop(it.id)}>
                            Cancel
                          </Button>
                        </div>
                      </MessageContent>
                    </Message>
                  )
              }
            })}
          </ConversationContent>
          {page && <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default" />}
          <ConversationScrollButton aria-label="Jump to the latest message" />
        </Conversation>
        )}

        <div className={composerOuter}>
        {page && idle && !open && (
          <div role="group" aria-label="Quick prompts" className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[
              ['✦ Dinner protein goal', 'Suggest a high-protein dinner for my remaining calories and protein target today.'],
              ['✦ Explain lab flags', 'Explain my flagged lab markers in simple terms and what to focus on next.'],
              ['✦ Recovery workout plan', 'Adjust my workout today based on my recovery and sleep score.'],
            ].map(([label, prompt]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  haptics.select()
                  void ask(prompt)
                }}
                className="inline-flex h-8 shrink-0 items-center rounded-full border border-white/[0.08] bg-[#18181C] px-3.5 text-[11.5px] font-medium text-[#D4D4D8] transition active:scale-95 hover:border-white/[0.16] hover:text-white"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {hints && (
          <Suggestions role="group" aria-label="Things to try" className="px-4">
            {HINTS.map(([label, fill]) => (
              <Suggestion
                key={label}
                suggestion={fill}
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

        <div className={page ? 'ai-chat coach-composer w-full' : 'w-full px-4 pb-4'}>
        <PromptInput
          className={pill ? PILL : undefined}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            if (modelOpenRef.current) return
            const related = e.relatedTarget as HTMLElement | null
            if (related?.closest?.('[role="dialog"], [role="menu"], [data-slot="dialog-content"], [data-radix-popper-content-wrapper]')) {
              return
            }
            if (!e.currentTarget.contains(related)) setFocused(false)
          }}
          accept="image/*,application/pdf"
          maxFiles={1}
          maxFileSize={MAX_FILE}
          onError={(e) => toast(e.code === 'max_file_size' ? 'That file is over 10 MB. Try a smaller one or a photo of the page.' : e.code === 'accept' ? 'Add a photo or a PDF.' : 'One file at a time.')}
          onSubmit={sent}
        >
          <AddedFiles onCount={setFiles} />
          <PromptInputBody>
            <PromptInputTextarea
              ref={box}
              className={pill ? '!max-h-12 !min-h-11 overflow-hidden !py-3 ps-2 text-[15px] placeholder:text-[#8E8E93]' : page ? '!max-h-28 text-[15px]' : undefined}
              maxLength={500}
              autoComplete="off"
              enterKeyHint="send"
              aria-label="Message"
              placeholder={listening ? 'Listening…' : page ? 'Ask Coach' : 'I had two eggs and toast…'}
              value={text}
              onChange={(e) => setText(e.currentTarget.value)}
            />
          </PromptInputBody>
          <PromptInputFooter className={pill ? 'contents' : undefined}>
            <PromptInputTools className={pill ? 'order-first ps-2' : undefined}>
              <PhotoMenu
                cam={cam}
                gal={gal}
                pdf={pdf}
                report={report}
                open={pickFile}
                onFile={(file) => { photo.current = file }}
                onOpenChange={(isOpen) => {
                  modelOpenRef.current = isOpen
                  setModelOpen(isOpen)
                }}
              />
              {open && (
                <>
                  <ModelPick onOpenChange={(isOpen) => {
                    modelOpenRef.current = isOpen
                    setModelOpen(isOpen)
                    if (isOpen) setFocused(true)
                  }} />
                  <PromptInputButton aria-label="What is sent, and where" aria-expanded={about} onClick={() => setAbout((v) => !v)} className="size-10 rounded-full">
                    <InfoIcon aria-hidden="true" className="size-4" />
                  </PromptInputButton>
                </>
              )}
            </PromptInputTools>
            <RightActions thinking={thinking} text={text} round={page} listening={listening} onToggleVoice={toggleVoice} />
          </PromptInputFooter>
        </PromptInput>
        {about && <p role="note" className="mt-3 text-xs text-muted-foreground">{aiNotice()}</p>}
        </div>
        </div>
          </>
        )}
      </div>
      </PortalRoot.Provider>
  )
}
