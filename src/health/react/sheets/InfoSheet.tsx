import { INFO } from '../../data/info'
import { HSheet } from '../ui'
import type { InfoSheetProps } from '../kit/InfoButton'
import type { SheetViewProps } from './index'

/**
 * "What it is, what is usual, what moves it" for a number on the Health screens. Open it with `openSheet('info', { info: 'resting' })`
 * (any key of `data/info.ts`), or with the words of your own: `openSheet('info', { title, what, usual?, moves? })`. Nothing else is needed.
 */
export default function InfoSheet({ onClose, props }: SheetViewProps) {
  const p = props as Partial<InfoSheetProps> & { info?: keyof typeof INFO; title?: string; what?: string; usual?: string; moves?: string[]; parts?: { title: string; text: string }[] }
  const known = p.info !== undefined ? INFO[p.info] : undefined
  const title = known?.title ?? p.title ?? 'About this'
  const what = known?.what ?? p.what
  const usual = known?.usual ?? p.usual
  const moves = known?.moves ?? p.moves ?? []
  // A list of named parts (the sleep stages): each is a plain title over its words, set in the Sleep page's face and sizes, with room between.
  if (p.parts?.length) {
    return (
      <HSheet open onClose={onClose} title={title}>
        <div className="font-gsans grid gap-8 pb-2 text-ink">
          {p.parts.map((part) => (
            <section key={part.title}>
              <h3 className="text-[1.25rem] font-medium leading-snug">{part.title}</h3>
              <p className="mt-1 text-[1rem] leading-normal text-ink-2">{part.text}</p>
            </section>
          ))}
        </div>
      </HSheet>
    )
  }
  return (
    <HSheet open onClose={onClose} title={title}>
      <div className="grid gap-4 text-ink">
        {what && (
          <section>
            <h3 className="font-semibold">What it is</h3>
            <p className="mt-1 text-ink-2">{what}</p>
          </section>
        )}
        {usual && (
          <section>
            <h3 className="font-semibold">What is usual</h3>
            <p className="mt-1 text-ink-2">{usual}</p>
          </section>
        )}
        {moves.length > 0 && (
          <section>
            <h3 className="font-semibold">What moves it</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-2">
              {moves.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </section>
        )}
        <p className="rounded-2xl bg-surface-2 p-3 text-[0.9375rem] text-ink-2">General information, not medical advice. Ask a clinician about anything that worries you.</p>
      </div>
    </HSheet>
  )
}
