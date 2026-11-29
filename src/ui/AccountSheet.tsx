import { useId } from 'react'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

export interface AccountOption {
  /** The account's id, or null for "Automatic". */
  value: number | null
  label: string
  /** A second line, such as "Credit card" or what is chosen for you. */
  detail?: string
}

interface Props {
  open: boolean
  onClose: () => void
  title: string
  options: AccountOption[]
  value: number | null
  onPick: (value: number | null) => void
}

/** A short list of accounts in a bottom sheet: tap one and it is chosen and the sheet closes. */
export function AccountSheet({ open, onClose, title, options, value, onPick }: Props) {
  const id = useId()
  return (
    <Dialog open={open} onClose={onClose} labelledBy={`${id}-title`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="min-w-0 text-xl font-semibold">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2">
          <Icon name="close" />
        </button>
      </div>
      <div role="radiogroup" aria-label={title} className="-mx-2 max-h-[50dvh] overflow-y-auto overscroll-contain px-2 pb-2">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={o.value ?? 'auto'}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                onPick(o.value)
                onClose()
              }}
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-2 aria-checked:bg-surface-2"
            >
              <span className="min-w-0">
                <span className="block font-medium">{o.label}</span>
                {o.detail && <span className="block text-sm text-ink-2">{o.detail}</span>}
              </span>
              {on && <Icon name="check" size={20} />}
            </button>
          )
        })}
      </div>
    </Dialog>
  )
}
