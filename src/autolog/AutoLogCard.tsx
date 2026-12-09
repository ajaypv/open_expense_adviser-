import { Icon } from '../ui/Icon'

/**
 * The one quiet reminder on Home for someone who closed the offer without answering. It has two buttons and is gone for good after
 * either: "Set up" opens the offer again, "No thanks" is the answer "no", after which nothing about auto-log is offered again (the
 * switch in Settings stays). It is not a notification and does not come back.
 */
export function AutoLogCard({ onSetUp, onNoThanks }: { onSetUp: () => void; onNoThanks: () => void }) {
  return (
    <section aria-label="Auto-log" className="mt-3 flex items-start gap-3 rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
      <span aria-hidden="true" className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2">
        <Icon name="bell" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">Don’t type your payments</p>
        <p className="text-sm text-ink-2">Let Expense Tracker log what your bank and payment apps tell you. It stays on this phone.</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={onSetUp} className="min-h-11 rounded-full bg-btn px-4 text-sm font-semibold text-btn-ink">
            Set up
          </button>
          <button type="button" onClick={onNoThanks} className="min-h-11 rounded-full px-3 text-sm font-medium">
            No thanks
          </button>
        </div>
      </div>
    </section>
  )
}
