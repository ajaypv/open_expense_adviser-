import { motion, useReducedMotion } from 'motion/react'
import { haptics } from '../../health/core/haptics'
import { PEOPLE, WAVED_AT_ME, personById, planById } from '../data'
import { useConnect } from '../store'
import { Block, PersonAvatar } from '../ui'
import { WaveButton } from '../WaveButton'

/** What a thread is called and who is on it: a person, or the group of a plan. */
export function threadTitle(kind: 'person' | 'group', id: string) {
  return kind === 'person' ? personById(id)?.name ?? 'Someone' : planById(id)?.title ?? 'Group'
}

/** Chats: people who waved at you first, so there is someone to answer, then the conversations. */
export default function Chats() {
  const { threads, openSheet, waved } = useConnect()
  const calm = useReducedMotion()
  const waving = WAVED_AT_ME.map((id) => personById(id)).filter((p): p is NonNullable<typeof p> => !!p)

  return (
    <div className="space-y-7">
      <Block title="Waved at you" hint="Wave back to start talking. Nothing is shared until you do.">
        <ul className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
          {waving.map((p) => (
            <li key={p.id} className="flex w-[8.25rem] shrink-0 flex-col items-center rounded-3xl bg-surface p-3.5 text-center shadow-[0_0_0_1px_var(--ring)]">
              <button type="button" onClick={() => openSheet('person', p.id)} className="flex flex-col items-center active:opacity-75">
                <PersonAvatar person={p} size={52} />
                <span className="mt-2.5 max-w-full truncate text-sm font-semibold">{p.name.split(' ')[0]}</span>
                <span className="text-xs tabular-nums text-ink-2">{p.km} km</span>
              </button>
              <WaveButton id={p.id} name={p.name} className="mt-3" />
              {waved.has(p.id) && <span className="sr-only">You waved back</span>}
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Conversations">
        <ul className="overflow-hidden rounded-3xl bg-surface shadow-[0_0_0_1px_var(--ring)]">
          {threads.map((t, i) => {
            const last = t.messages[t.messages.length - 1]
            const person = t.kind === 'person' ? personById(t.with) : undefined
            const plan = t.kind === 'group' ? planById(t.with) : undefined
            return (
              <motion.li
                key={t.id}
                initial={calm ? false : { opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: calm ? 0 : i * 0.05, duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
                className={i > 0 ? 'border-t border-[var(--line)]' : ''}
              >
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap()
                    openSheet('thread', t.id)
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-surface-2"
                >
                  {person ? (
                    <PersonAvatar person={person} size={46} />
                  ) : (
                    <span className="flex size-[46px] shrink-0 items-center justify-center rounded-2xl bg-[var(--c-accent-soft)] text-sm font-bold text-[var(--c-accent-text)]" aria-hidden="true">
                      {plan?.going.length ?? PEOPLE.length}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{threadTitle(t.kind, t.with)}</span>
                      <span className="shrink-0 text-xs text-ink-2">{last?.at}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${t.unread ? 'font-medium text-ink' : 'text-ink-2'}`}>
                        {last?.from === 'me' ? 'You: ' : t.kind === 'group' && last ? `${personById(last.from)?.name.split(' ')[0] ?? ''}: ` : ''}
                        {last?.text}
                      </span>
                      {t.unread > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--c-accent)] px-1.5 text-xs font-bold tabular-nums text-[var(--c-accent-ink)]" aria-label={`${t.unread} unread`}>
                          {t.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </motion.li>
            )
          })}
        </ul>
      </Block>
    </div>
  )
}
