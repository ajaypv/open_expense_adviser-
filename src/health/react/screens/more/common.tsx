import type { ReactNode } from 'react'
/** The on/off switch of the Money settings (a real checkbox underneath), so every switch in the app is the same one. */
export { Switch } from '../../../../screens/settings/parts'


/** A name above a box. `id` is the box's id, so the name is what a screen reader says for it. */
export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-sm text-ink-2">{hint}</p>}
    </div>
  )
}

/** A line of small print. */
export const Small = ({ children }: { children: ReactNode }) => <p className="text-sm text-ink-2">{children}</p>

