/**
 * "Ask or log": a chat that turns plain words, a photo or a document into things to save (a meal, a medicine, a dose, an injury).
 * Every action is shown as a card the person can edit, and nothing is saved until Save is tapped. A photo or file is sent only after
 * the person agrees on a card that says where it goes. Opened with `openSheet('chat', { start, question })`, where `start` is
 * 'type' (the default), 'meal' (open the camera) or 'doc' (choose a photo or PDF), and `question` is sent straight away.
 */
import { useEffect, useRef, useState } from 'react'
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation'
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message'
import { Attachment, AttachmentPreview, AttachmentRemove, Attachments } from '@/components/ai-elements/attachments'
import { ModelSelector, ModelSelectorContent, ModelSelectorEmpty, ModelSelectorGroup, ModelSelectorInput, ModelSelectorItem, ModelSelectorList, ModelSelectorName, ModelSelectorTrigger } from '@/components/ai-elements/model-selector'
import { PromptInput, PromptInputActionAddAttachments, PromptInputActionMenu, PromptInputActionMenuContent, PromptInputActionMenuTrigger, PromptInputBody, PromptInputButton, PromptInputFooter, PromptInputHeader, PromptInputSubmit, PromptInputTextarea, PromptInputTools, usePromptInputAttachments } from '@/components/ai-elements/prompt-input'
import type { PromptInputMessage } from '@/components/ai-elements/prompt-input'
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion'
import { PortalRoot } from '@/lib/portal'
import { cn } from '@/lib/utils'
import { CheckIcon, SparklesIcon } from 'lucide-react'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DEMO, errText } from '../../core/util'
import { chat, readDocument } from '../../data/assistant'
import type { Action, Turn } from '../../data/assistant'
import { GATEWAY_MODELS, GEMINI_MODELS, chatKey, demoEstimate, estimateFromPhoto, gatewayKey, gatewayModel, modelOverride, photoToJpeg } from '../../data/gemini'
import type { FoodEstimate, Packed } from '../../data/gemini'
import * as R from '../../data/records'
import { HealthIcon } from '../../ui/HealthIcon'
import { KeyBox } from '../food/KeyBox'
import { MealEditor } from '../food/MealEditor'
import { aiError } from '../food/aiError'
import { ActionCard } from '../screens/ai/ActionCard'
import { ConsentCard } from '../screens/ai/ConsentCard'
import { Typing } from '../screens/ai/Typing'
import { FREE_TIER_NOTICE, MAX_FILE, commitAction } from '../screens/ai/chatActions'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

type Kind = 'meal' | 'doc'
type Item =
  | { id: number; kind: 'bubble'; who: Turn['who']; text: string; img?: string; note?: string }
  | { id: number; kind: 'typing'; label: string; steps?: string[] }
  | { id: number; kind: 'action'; action: Action; fromDoc: boolean }
  | { id: number; kind: 'meal'; est: FoodEstimate }
  | { id: number; kind: 'consent'; file: File; small: Packed | null; kinds: Kind[]; preparing: boolean }

type NewItem = Item extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never

interface DocState {
  file: File
  summary: string
  saved?: Promise<string>
}

const INTRO = 'Tell me what you ate, a medicine you take, a dose you took or an injury. Tap the camera to photograph a meal, or + for a prescription or report.'
const MEAL_STEPS = ['Looking at the photo…', 'Separating ingredients…', 'Breaking down macros…', 'Adding it up…']
const HINTS: [string, string][] = [
  ['Log a meal', 'I had '],
  ['A medicine I take', 'I take '],
  ['I took my dose', 'I took my '],
  ['Note an injury', 'I hurt my '],
]

const attach =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink'

/** What was added with the + menu, shown above the box, each with a way to take it off again. */
function AddedFiles() {
  const added = usePromptInputAttachments()
  if (!added.files.length) return null
  return (
    <PromptInputHeader>
      <Attachments variant="inline">
        {added.files.map((f) => (
          <Attachment key={f.id} data={f} onRemove={() => added.remove(f.id)}>
            <AttachmentPreview />
            <AttachmentRemove />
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
  return (
    <ModelSelector open={open} onOpenChange={setOpen}>
      <ModelSelectorTrigger asChild>
        <PromptInputButton aria-label="Choose the model" className="min-h-11 rounded-full px-3">
          <SparklesIcon size={16} />
          <ModelSelectorName>{model || 'Automatic'}</ModelSelectorName>
        </PromptInputButton>
      </ModelSelectorTrigger>
      <ModelSelectorContent title={gateway ? 'AI Gateway model' : 'Gemini model'}>
        <ModelSelectorInput placeholder="Search models…" />
        <ModelSelectorList>
          <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
          <ModelSelectorGroup heading={gateway ? 'Vercel AI Gateway' : 'Gemini'}>
            {(gateway ? GATEWAY_MODELS : ['', ...GEMINI_MODELS]).map((id) => (
              <ModelSelectorItem key={id || 'auto'} value={id || 'automatic'} onSelect={() => choose(id)}>
                <ModelSelectorName>{id || 'Automatic (newest this key can use)'}</ModelSelectorName>
                {model === id ? <CheckIcon className="ml-auto size-4" /> : <span className="ml-auto size-4" />}
              </ModelSelectorItem>
            ))}
          </ModelSelectorGroup>
        </ModelSelectorList>
      </ModelSelectorContent>
    </ModelSelector>
  )
}

export default function ChatSheet({ onClose, props }: SheetViewProps) {
  const start = props.start === 'meal' || props.start === 'doc' ? props.start : 'type'
  const question = typeof props.question === 'string' ? props.question : ''
  const [items, setItems] = useState<Item[]>([{ id: 0, kind: 'bubble', who: 'assistant', text: INTRO }])
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [hints, setHints] = useState(true)
  const [hasKey, setHasKey] = useState(() => !!chatKey())
  const nextId = useRef(1)
  const history = useRef<Turn[]>([])
  const doc = useRef<DocState | null>(null)
  const busy = useRef(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)

  const push = (item: NewItem) => {
    const id = nextId.current++
    setItems((cur) => [...cur, { ...item, id } as Item])
    return id
  }
  const drop = (id: number) => setItems((cur) => cur.filter((i) => i.id !== id))
  const swap = (id: number, item: NewItem) => setItems((cur) => cur.map((i) => (i.id === id ? ({ ...item, id } as Item) : i)))
  const change = (id: number, fn: (i: Item) => Item) => setItems((cur) => cur.map((i) => (i.id === id ? fn(i) : i)))

  function show(reply: string, actions: Action[], fromDoc = false) {
    history.current.push({ who: 'assistant', text: reply })
    push({ kind: 'bubble', who: 'assistant', text: reply, note: fromDoc && !actions.length ? 'Nothing to record from this file.' : undefined })
    for (const action of actions) push({ kind: 'action', action, fromDoc })
  }

  /** Several cards from one document can be saved: they all share one stored copy of it. */
  function keepDoc(fromDoc: boolean): Promise<string | undefined> {
    const d = doc.current
    if (!d || !fromDoc) return Promise.resolve(undefined)
    d.saved ??= R.addDocument(d.file, d.summary).then((x) => x.id)
    return d.saved
  }

  async function ask(said: string) {
    if (busy.current || !said.trim()) return
    const key = chatKey()
    if (!key && !DEMO) {
      toast('Add your AI Gateway or Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    setText('')
    push({ kind: 'bubble', who: 'you', text: said })
    const wait = push({ kind: 'typing', label: 'Thinking' })
    try {
      const r = await chat(key, history.current, said)
      history.current.push({ who: 'you', text: said })
      drop(wait)
      show(r.reply, r.actions)
    } catch (e) {
      swap(wait, { kind: 'bubble', who: 'assistant', text: aiError(e) })
    } finally {
      busy.current = false
      setThinking(false)
    }
  }

  async function offer(f: File, kinds: Kind[]) {
    if (busy.current) return
    if (f.size > MAX_FILE) {
      toast('That file is over 10 MB. Try a smaller one or a photo of the page.')
      return
    }
    const isImage = f.type.startsWith('image/')
    const id = push({ kind: 'consent', file: f, small: null, kinds, preparing: isImage })
    if (!isImage) return
    try {
      const small = await photoToJpeg(f)
      change(id, (i) => (i.kind === 'consent' ? { ...i, small, preparing: false } : i))
    } catch (e) {
      drop(id)
      toast(errText(e))
    }
  }

  async function transmit(f: File, kind: Kind, small: Packed | null) {
    const key = chatKey()
    if (!key && !DEMO) {
      toast('Add your AI Gateway or Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    push({ kind: 'bubble', who: 'you', text: kind === 'meal' ? 'Photo of a meal' : f.name || 'Document', img: small?.dataUrl })
    const wait = push(kind === 'meal' ? { kind: 'typing', label: 'Estimating the meal', steps: MEAL_STEPS } : { kind: 'typing', label: 'Reading the document' })
    try {
      if (kind === 'meal') {
        const est = DEMO && !key ? await demoEstimate(false, '') : await estimateFromPhoto(key, small!.base64, '', true)
        drop(wait)
        history.current.push({ who: 'assistant', text: `Meal photo: ${est.name}, about ${Math.round(est.calories)} kcal.` })
        push({ kind: 'bubble', who: 'assistant', text: `${est.name}: about ${Math.round(est.calories)} kcal (${est.confidence} confidence). Change an amount if it is off, then save.` })
        push({ kind: 'meal', est })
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
        const r = await readDocument(key, base64, mime)
        doc.current = { file: f, summary: r.reply }
        drop(wait)
        show(r.reply, r.actions, true)
      }
    } catch (e) {
      swap(wait, { kind: 'bubble', who: 'assistant', text: aiError(e) })
    } finally {
      busy.current = false
      setThinking(false)
    }
  }

  // What the sheet was opened for: the camera, the file chooser, a question to send, or just the box to type in.
  useEffect(() => {
    const t = window.setTimeout(
      () => {
        if (start === 'meal') cam.current?.click()
        else if (start === 'doc') gal.current?.click()
        else if (question) void ask(question)
        else box.current?.focus()
      },
      start === 'type' && !question ? 350 : 0,
    )
    return () => window.clearTimeout(t)
  }, []) // once, when the sheet opens

  /** Message and files from the box: a file is offered (with the card that asks first), then the words are sent. */
  const sent = async (m: PromptInputMessage) => {
    for (const part of m.files.slice(0, 1)) {
      const blob = await (await fetch(part.url)).blob()
      const f = new File([blob], part.filename ?? 'file', { type: part.mediaType || blob.type })
      await offer(f, f.type.startsWith('image/') ? ['meal', 'doc'] : ['doc'])
    }
    if (m.text.trim()) void ask(m.text)
  }

  const picked = (input: HTMLInputElement, kinds: (f: File) => Kind[]) => {
    const f = input.files?.[0]
    input.value = ''
    if (f) void offer(f, kinds(f))
  }

  return (
    <HSheet open onClose={onClose} title="Ask or log" variant="page" fill>
      {/* `ai-scope` gives the AI Elements parts the app's own colours (see index.css). */}
      <PortalRoot.Provider value={root}>
      <div ref={setRoot} className="ai-scope flex min-h-0 flex-1 flex-col gap-2.5">
        {!DEMO && !hasKey && (
          <KeyBox chat lead="Add your Vercel AI Gateway key (or a Gemini key) to use the chat. It is saved only on this phone." onSaved={() => setHasKey(true)} />
        )}

        <Conversation aria-label="Conversation" className="min-h-0 flex-1">
          <ConversationContent className="gap-3 px-0.5 py-1">
            {items.map((it) => {
              switch (it.kind) {
                case 'bubble': {
                  const mine = it.who === 'you'
                  return (
                    <Message key={it.id} from={mine ? 'user' : 'assistant'} className="max-w-[90%]">
                      <MessageContent className={cn('text-[0.9375rem] leading-snug text-ink', mine && 'rounded-2xl rounded-br-md px-4 py-2.5 group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground', !mine && 'rounded-2xl rounded-bl-md bg-surface px-4 py-2.5 shadow-[0_0_0_1px_var(--ring)]')}>
                        {it.img && <img src={it.img} alt="" className="max-h-44 w-full max-w-56 rounded-xl object-cover" />}
                        {mine ? <p className="whitespace-pre-wrap">{it.text}</p> : <MessageResponse>{it.text}</MessageResponse>}
                        {it.note && <p className="text-sm text-muted-foreground">{it.note}</p>}
                      </MessageContent>
                    </Message>
                  )
                }
                case 'typing':
                  return <Typing key={it.id} label={it.label} steps={it.steps} />
                case 'action':
                  return (
                    <ActionCard
                      key={it.id}
                      action={it.action}
                      onSave={async (type, values) => commitAction(type, values, { docId: await keepDoc(it.fromDoc) })}
                      onDismiss={() => drop(it.id)}
                    />
                  )
                case 'meal':
                  return <MealEditor key={it.id} estimate={it.est} onSkip={() => drop(it.id)} />
                case 'consent':
                  return (
                    <ConsentCard
                      key={it.id}
                      isImage={it.file.type.startsWith('image/')}
                      small={it.small}
                      preparing={it.preparing}
                      kinds={it.kinds}
                      onCancel={() => drop(it.id)}
                      onChoose={(kind) => {
                        drop(it.id)
                        void transmit(it.file, kind, it.small)
                      }}
                    />
                  )
              }
            })}
          </ConversationContent>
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
          accept="image/*,application/pdf"
          maxFiles={1}
          maxFileSize={MAX_FILE}
          onError={(e) => toast(e.code === 'max_file_size' ? 'That file is over 10 MB. Try a smaller one or a photo of the page.' : e.code === 'accept' ? 'Add a photo or a PDF.' : 'One file at a time.')}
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
              <label className={attach}>
                <span className="sr-only">Take a photo of a meal</span>
                <HealthIcon name="camera" size={20} />
                <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => picked(e.currentTarget, () => ['meal'])} />
              </label>
              <PromptInputActionMenu>
                <PromptInputActionMenuTrigger aria-label="Add a photo or file" className="size-11 rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]" />
                <PromptInputActionMenuContent>
                  <PromptInputActionAddAttachments label="Add a photo or PDF" />
                </PromptInputActionMenuContent>
              </PromptInputActionMenu>
              <ModelPick />
              {/* The file chooser the sheet opens when it is asked to start with a document. */}
              <label className="sr-only">
                <span>Choose a photo or PDF</span>
                <input ref={gal} type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => picked(e.currentTarget, (f) => (f.type.startsWith('image/') ? ['meal', 'doc'] : ['doc']))} />
              </label>
            </PromptInputTools>
            <SendButton thinking={thinking} text={text} />
          </PromptInputFooter>
        </PromptInput>
        <p className="text-[0.6875rem] leading-snug text-ink-2">{FREE_TIER_NOTICE}</p>
      </div>
      </PortalRoot.Provider>
    </HSheet>
  )
}
