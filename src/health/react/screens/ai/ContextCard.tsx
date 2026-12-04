import { useState } from 'react'
import { haptics } from '../../../core/haptics'
import { CTX, ctxHidden, ctxOn, setCtx } from '../../../data/aiContext'
import { HCard } from '../../ui'
import { Small, Switch } from '../more/common'

/** One switch for each kind of data the AI may be shown, and a sentence that says which are hidden. */
export function ContextCard() {
  const [, redraw] = useState(0)
  const hidden = ctxHidden()
  return (
    <HCard>
      <ul className="divide-y divide-line">
        {CTX.map((c) => (
          <li key={c.key}>
            <Switch
              label={c.label}
              detail={c.sub}
              checked={ctxOn(c.key)}
              onChange={(on) => {
                setCtx(c.key, on)
                haptics.select()
                redraw((n) => n + 1)
              }}
            />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-ink" aria-live="polite">
        {hidden.length ? `Hidden from the AI: ${hidden.map((c) => c.label.toLowerCase()).join(', ')}.` : 'The AI can see all of these when you ask it to summarise or chat.'}
      </p>
      <div className="mt-1">
        <Small>A new summary or chat only reads what is switched on. Copy for AI is your own copy and always includes everything.</Small>
      </div>
    </HCard>
  )
}
