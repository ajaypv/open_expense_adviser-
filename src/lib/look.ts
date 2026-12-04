/**
 * The app's look, as the class names the shadcn parts (src/components/ui) get so they sit in the app: round, hairline rings instead of
 * borders, and at least 44 px to tap. `ai-scope` is what gives those parts the app's colours (see index.css).
 */
export const CARD = 'ai-scope gap-3 rounded-3xl border-0 bg-surface! py-4 text-ink shadow-[0_0_0_1px_var(--ring)]'
/** A card that sits on the page or on another card: the grey surface, no ring. */
export const SOFT_CARD = 'ai-scope gap-3 rounded-2xl border-0 bg-surface-2! py-4 text-ink shadow-none'
export const BTN = 'min-h-11 rounded-full px-5 text-base font-semibold'
export const INPUT = 'h-11 rounded-xl border-0 bg-surface! px-3.5 text-base shadow-[inset_0_0_0_1px_var(--edge)]'
export const FIELD = 'flex-col items-stretch gap-1.5 text-sm font-medium text-ink-2 [&_[data-slot=native-select-wrapper]]:w-full'
