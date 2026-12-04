/**
 * "Ask or log": a chat that turns plain words, a photo or a document into things to save (a meal, a medicine, a dose, an injury).
 * Every action is shown as a card the person can edit, and nothing is saved until Save is tapped. A photo or file is sent only after
 * the person agrees on a card that says where it goes. Opened with `openSheet('chat', { start, question })`, where `start` is
 * 'type' (the default), 'meal' (open the camera) or 'doc' (choose a photo or PDF), and `question` is sent straight away.
 */
import { useEffect, useRef, useState } from 'react'
import { field } from '../../../screens/settings/parts'
import { toast } from '../../core/notify'
import { DEMO, errText } from '../../core/util'
import { chat, readDocument } from '../../data/assistant'
import type { Action, Turn } from '../../data/assistant'
import { apiKey, demoEstimate, estimateFromPhoto, photoToJpeg } from '../../data/gemini'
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
import { HIconButton, HSheet } from '../ui'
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

const INTRO = 'Tell me what you ate, a medicine you take, a dose you took or an injury. Tap the camera to photograph a meal, or the file button for a prescription or report.'
const MEAL_STEPS = ['Looking at the photo…', 'Separating ingredients…', 'Breaking down macros…', 'Adding it up…']
const HINTS: [string, string][] = [
  ['Log a meal', 'I had '],
  ['A medicine I take', 'I take '],
  ['I took my dose', 'I took my '],
  ['Note an injury', 'I hurt my '],
]

const attach =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink'

export default function ChatSheet({ onClose, props }: SheetViewProps) {
  const start = props.start === 'meal' || props.start === 'doc' ? props.start : 'type'
  const question = typeof props.question === 'string' ? props.question : ''
  const [items, setItems] = useState<Item[]>([{ id: 0, kind: 'bubble', who: 'assistant', text: INTRO }])
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [hints, setHints] = useState(true)
  const [hasKey, setHasKey] = useState(() => !!apiKey.get())
  const nextId = useRef(1)
  const history = useRef<Turn[]>([])
  const doc = useRef<DocState | null>(null)
  const busy = useRef(false)
  const log = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLInputElement>(null)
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

  // Keep the newest message in view.
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items])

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
    const key = apiKey.get()
    if (!key && !DEMO) {
      toast('Add your Gemini key first.')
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
    const key = apiKey.get()
    if (!key && !DEMO) {
      toast('Add your Gemini key first.')
      return
    }
    busy.current = true
    setThinking(true)
    push({ kind: 'bubble', who: 'you', text: kind === 'meal' ? 'Photo of a meal' : f.name || 'Document', img: small?.dataUrl })
    const wait = push(kind === 'meal' ? { kind: 'typing', label: 'Estimating the meal', steps: MEAL_STEPS } : { kind: 'typing', label: 'Reading the document' })
    try {
      if (kind === 'meal') {
        const est = DEMO && !key ? await demoEstimate(false, '') : await estimateFromPhoto(key, small!.base64, '')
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

  const picked = (input: HTMLInputElement, kinds: (f: File) => Kind[]) => {
    const f = input.files?.[0]
    input.value = ''
    if (f) void offer(f, kinds(f))
  }

  return (
    <HSheet open onClose={onClose} title="Ask or log" variant="page">
      <div className="flex flex-col gap-3 pb-10">
        {!DEMO && !hasKey && (
          <KeyBox lead="Add your Gemini key to use the chat. It is saved only on this phone." onSaved={() => setHasKey(true)} />
        )}

        <div ref={log} role="log" aria-live="polite" aria-label="Conversation" className="flex max-h-[54dvh] min-h-32 flex-col gap-2 overflow-y-auto py-1">
          {items.map((it) => {
            switch (it.kind) {
              case 'bubble':
                return (
                  <div key={it.id} className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${it.who === 'you' ? 'self-end bg-btn text-btn-ink' : 'self-start bg-surface-2 text-ink'}`}>
                    {it.img && <img src={it.img} alt="" className="mb-1.5 max-h-40 w-full max-w-56 rounded-lg object-cover" />}
                    <p>{it.text}</p>
                    {it.note && <p className="mt-1 text-sm text-ink-2">{it.note}</p>}
                  </div>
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
        </div>

        {hints && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 py-0.5" role="group" aria-label="Things to try">
            {HINTS.map(([label, fill]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setText(fill)
                  box.current?.focus()
                  setHints(false)
                }}
                className="min-h-11 shrink-0 rounded-full bg-surface px-4 text-sm font-medium text-ink shadow-[0_0_0_1px_var(--ring)]"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => e.preventDefault()}
        >
          <label className={attach}>
            <span className="sr-only">Take a photo of a meal</span>
            <HealthIcon name="camera" size={20} />
            <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => picked(e.currentTarget, () => ['meal'])} />
          </label>
          <label className={attach}>
            <span className="sr-only">Choose a photo or PDF</span>
            <HealthIcon name="file" size={20} />
            <input ref={gal} type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => picked(e.currentTarget, (f) => (f.type.startsWith('image/') ? ['meal', 'doc'] : ['doc']))} />
          </label>
          <input
            ref={box}
            type="text"
            maxLength={500}
            autoComplete="off"
            aria-label="Message"
            placeholder="I had two eggs and toast…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              void ask(text)
            }}
            className={`${field} min-w-0 flex-1 rounded-full`}
          />
          <HIconButton icon="send" label="Send" onClick={() => void ask(text)} disabled={thinking} />
        </form>
        <p className="text-xs text-ink-2">{FREE_TIER_NOTICE}</p>
      </div>
    </HSheet>
  )
}
