import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { CARD } from '@/lib/look'
import { haptics } from '../../../core/haptics'
import { CTX, ctxHidden, ctxOn, setCtx } from '../../../data/aiContext'

/** One switch for each kind of data the AI may be shown, and a sentence that says which are hidden. */
export function ContextCard() {
  const [, redraw] = useState(0)
  const hidden = ctxHidden()
  return (
    <Card className={CARD}>
      <CardContent>
        <ul className="divide-y divide-line">
          {CTX.map((c) => (
            <li key={c.key} className="flex items-center gap-3 py-3">
              <Label htmlFor={`ctx-${c.key}`} className="min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-0.5">
                <span className="text-base font-medium text-ink">{c.label}</span>
                <span className="text-sm font-normal text-ink-2">{c.sub}</span>
              </Label>
              <Switch
                id={`ctx-${c.key}`}
                checked={ctxOn(c.key)}
                onCheckedChange={(on) => {
                  setCtx(c.key, on)
                  haptics.select()
                  redraw((n) => n + 1)
                }}
                className="switch-big"
              />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-ink" aria-live="polite">
          {hidden.length ? `Hidden from the AI: ${hidden.map((c) => c.label.toLowerCase()).join(', ')}.` : 'The AI can see all of these when you ask it to summarise or chat.'}
        </p>
        <p className="mt-1 text-sm text-ink-2">A new summary or chat only reads what is switched on. Copy for AI follows its export options; Journal totals are off until you select them there.</p>
      </CardContent>
    </Card>
  )
}
