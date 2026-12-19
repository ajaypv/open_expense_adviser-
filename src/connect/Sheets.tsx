import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AvatarGroup } from '../components/motion/avatar-group'
import { BottomSheet } from '../components/motion/bottom-sheet'
import { haptics } from '../health/core/haptics'
import { dayLabel, interestOf, personById, planById, threadById, type Plan } from './data'
import { ProfileView } from './ProfileView'
import { threadTitle } from './screens/Chats'
import { useConnect } from './store'
import { JoinButton } from './WaveButton'

/** What is open over the page: a person's profile, a plan, or a conversation, each in beUI's Bottom Sheet. */
export function ConnectSheets() {
  const { sheet, closeSheet } = useConnect()
  // The sheet keeps what it showed while it slides away, so the content does not vanish before the panel does.
  const last = useRef(sheet)
  if (sheet) last.current = sheet
  const shown = sheet ?? last.current
  const person = shown?.kind === 'person' ? personById(shown.id) : undefined
  const plan = shown?.kind === 'plan' ? planById(shown.id) : undefined
  const thread = shown?.kind === 'thread' ? threadById(shown.id) : undefined

  const title = person?.name ?? plan?.title ?? (thread ? threadTitle(thread.kind, thread.with) : undefined)
  return (
    <BottomSheet
      open={sheet !== null}
      onOpenChange={(o) => !o && closeSheet()}
      snapPoints={thread ? [0.88] : person ? [0.94] : [0.62, 0.92]}
      title={person ? undefined : title}
      labels={person ? { label: person.name } : undefined}
      className="ai-scope connect-root font-gsans"
    >
      {person && <ProfileView person={person} />}
      {plan && <PlanView plan={plan} />}
      {thread && <ThreadView id={thread.id} />}
    </BottomSheet>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-ink-2">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  )
}

function PlanView({ plan }: { plan: Plan }) {
  const color = interestOf(plan.interest).color
  const { joined } = useConnect()
  const going = plan.going.length + (joined.has(plan.id) ? 1 : 0)
  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold tabular-nums" style={{ color: `color-mix(in oklab, ${color} 70%, var(--ink))` }}>
            {dayLabel(plan.day)}, {plan.time}
          </p>
          <p className="truncate text-sm text-ink-2">{plan.place}</p>
        </div>
        <JoinButton id={plan.id} title={plan.title} />
      </div>
      <p className="text-[0.9375rem] leading-relaxed">{plan.detail}</p>
      <dl className="divide-y divide-[var(--line)] rounded-2xl bg-surface-2 px-4">
        <Fact label="How hard">{plan.level}</Fact>
        <Fact label="Hosted by">{plan.host}</Fact>
        <Fact label="From you">{plan.km} km</Fact>
        <Fact label="Going">
          {going} of {plan.spots}
        </Fact>
      </dl>
      <div>
        <p className="mb-2 text-sm font-semibold">Who is going</p>
        <AvatarGroup size="lg" max={5} members={plan.going.map((id) => ({ id, name: personById(id)?.name ?? id }))} className="ai-scope" />
      </div>
    </div>
  )
}

/** A conversation: bubbles that rise in as they are sent, and a box to write in. It is kept in memory only. */
function ThreadView({ id }: { id: string }) {
  const { threads, send, read } = useConnect()
  const t = threads.find((x) => x.id === id)
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const calm = useReducedMotion()
  const count = t?.messages.length ?? 0
  useEffect(() => {
    read(id)
  }, [id, read])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: calm ? 'auto' : 'smooth' })
  }, [count, calm])
  if (!t) return null
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    haptics.tap()
    send(id, text)
    setText('')
  }
  return (
    <div className="flex h-full min-h-[22rem] flex-col">
      <ul className="flex-1 space-y-2 overflow-y-auto pb-3">
        {t.messages.map((m, i) => {
          const mine = m.from === 'me'
          const who = !mine && t.kind === 'group' ? personById(m.from)?.name.split(' ')[0] : null
          return (
            <motion.li
              key={`${i}-${m.at}`}
              initial={calm ? false : { opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-[1.25rem] px-3.5 py-2 text-[0.9375rem] leading-snug ${
                  mine ? 'rounded-br-md bg-[var(--c-accent)] text-[var(--c-accent-ink)]' : 'rounded-bl-md bg-surface-2'
                }`}
              >
                {who && <p className="mb-0.5 text-xs font-semibold opacity-70">{who}</p>}
                {m.text}
              </div>
            </motion.li>
          )
        })}
        <div ref={end} />
      </ul>
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-[var(--line)] pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message"
          aria-label="Message"
          enterKeyHint="send"
          className="min-h-12 min-w-0 flex-1 rounded-full bg-surface-2 px-4 text-[0.9375rem] outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-accent)]"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="min-h-12 shrink-0 rounded-full bg-[var(--c-accent)] px-5 font-semibold text-[var(--c-accent-ink)] transition-opacity disabled:opacity-35 active:opacity-80"
        >
          Send
        </button>
      </form>
    </div>
  )
}
