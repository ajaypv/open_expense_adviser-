import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DynamicIsland, DynamicIslandView } from '../components/motion/dynamic-island'
import { Icon, type IconName } from './Icon'

export interface ToastOptions {
  message: string
  actionLabel?: string
  onAction?: () => void
  /** A second button, shown before the first (such as "Change" beside "Undo"). */
  secondaryLabel?: string
  onSecondary?: () => void
  /** How long it stays, in milliseconds, when the usual time is too short to read what it asks. */
  holdMs?: number
  /** What the message is about, drawn in the pop-up. A tick when none is given. */
  icon?: IconName
  /** The colour that goes with it, such as a category's own colour. */
  color?: string
}

const ToastContext = createContext<(options: ToastOptions) => void>(() => {})

export const useToast = () => useContext(ToastContext)

/** A message that only tells you something. Brief: it has done its job once it has been seen. */
const VISIBLE_MS = 3000
/** With an Undo it stays a little longer, in case it is needed. */
const VISIBLE_WITH_ACTION_MS = 4500
/** How long it lingers after a finger, pointer or keyboard focus leaves it. */
const LINGER_MS = 2000
/** The time the island takes to fold back up before it is taken off the screen. */
const FOLD_MS = 700

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * The pop-up that confirms what just happened: beUI's Dynamic Island, pinned under the top edge of the screen. It blooms out of a small
 * pill to show the words (and Undo or Change when there is something to take back), and folds back up when its time is up.
 * It waits while it is being read or used. With reduced motion it simply fades.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null)
  const [open, setOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const hideIn = useCallback((ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      setOpen(false)
      timer.current = window.setTimeout(() => setToast(null), reducedMotion() ? 0 : FOLD_MS)
    }, ms)
  }, [])

  const stay = useCallback(() => {
    window.clearTimeout(timer.current)
    setOpen(true)
  }, [])

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current)
    setOpen(false)
    timer.current = window.setTimeout(() => setToast(null), reducedMotion() ? 0 : FOLD_MS)
  }, [])

  const show = useCallback(
    (options: ToastOptions) => {
      setToast({ ...options, id: Date.now() })
      setOpen(true)
      hideIn(options.holdMs ?? (options.actionLabel ? VISIBLE_WITH_ACTION_MS : VISIBLE_MS))
    },
    [hideIn],
  )

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const long = (toast?.message.length ?? 0) > 44
  const hasButtons = !!(toast?.actionLabel || toast?.secondaryLabel)
  const buttons = toast && (
    <>
      {toast.secondaryLabel && (
        <button
          type="button"
          onClick={() => {
            toast.onSecondary?.()
            dismiss()
          }}
          className="min-h-11 shrink-0 rounded-full px-3 font-semibold underline underline-offset-2"
        >
          {toast.secondaryLabel}
        </button>
      )}
      {toast.actionLabel && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.()
            dismiss()
          }}
          className="min-h-11 shrink-0 rounded-full px-3 font-semibold underline underline-offset-2"
        >
          {toast.actionLabel}
        </button>
      )}
    </>
  )

  return (
    <ToastContext value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex items-start justify-center px-4">
        {toast && (
          <div
            // It waits while it is being read or used, and goes a moment after the person lets go.
            onPointerEnter={stay}
            onPointerLeave={() => hideIn(LINGER_MS)}
            onFocus={stay}
            onBlur={() => hideIn(LINGER_MS)}
            className="toast pointer-events-auto"
          >
            <DynamicIsland key={toast.id} view={open ? 'toast' : null} className="max-w-[calc(100vw-2rem)] bg-[var(--island)] text-[var(--island-ink)]">
              {/* A short message sits on one line with its buttons beside it. A long one spreads across the island, and its buttons drop to a row of their own at the right. */}
              <DynamicIslandView id="toast" className={long ? 'flex-col items-stretch gap-2 px-4 py-3' : 'gap-3 px-3 py-2.5'}>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                    style={
                      {
                        '--c': toast.color ?? 'var(--island-ink)',
                        background: 'color-mix(in oklab, var(--c) 26%, var(--island))',
                        color: 'color-mix(in oklab, var(--c) 55%, white)',
                      } as CSSProperties
                    }
                  >
                    <Icon name={toast.icon ?? 'check'} size={20} />
                  </span>
                  <span className={`py-1 text-left leading-snug ${long ? 'w-[min(20rem,calc(100vw-7.5rem))]' : 'w-max max-w-[14rem]'}`}>{toast.message}</span>
                </div>
                {hasButtons && (
                  <div className={`flex items-center gap-1 ${long ? 'justify-end' : ''}`}>{buttons}</div>
                )}
              </DynamicIslandView>
            </DynamicIsland>
          </div>
        )}
      </div>
    </ToastContext>
  )
}
