import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { BTN, FIELD, INPUT, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { CheckIcon } from 'lucide-react'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import type { Action } from '../../../data/assistant'
import { HEADING, fieldsFor, initialValues } from './chatActions'
import { MealCard } from './MealCard'

/**
 * One thing the chat found, as boxes to change before saving: a meal, a medicine, a dose taken, or a health note. Save keeps it
 * (and says "Saved."), "Not this" drops it. Nothing is saved until Save is tapped.
 */
export function ActionCard(props: {
  action: Action
  onSave: (type: Action['type'], values: Record<string, string>) => Promise<void>
  onDismiss: () => void
  /** Once a meal is saved, "View food log" is offered next to "Saved." */
  onViewFood?: () => void
}) {
  // a meal has its own card: the calories large, the macros in a row, and the time it was eaten
  return props.action.type === 'log_meal' ? <MealCard {...props} action={props.action} /> : <FormCard {...props} />
}

function FormCard({
  action,
  onSave,
  onDismiss,
  onViewFood,
}: {
  action: Action
  onSave: (type: Action['type'], values: Record<string, string>) => Promise<void>
  onDismiss: () => void
  onViewFood?: () => void
}) {
  const [values, setValues] = useState(() => initialValues(action))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const heading = HEADING[action.type]

  if (saved) {
    return (
      <Alert role="status" className={cn(SOFT_CARD, 'px-4')}>
        <CheckIcon />
        <AlertTitle className="text-sm font-semibold text-ink-2">{heading}</AlertTitle>
        <AlertDescription className="text-base text-ink">Saved.</AlertDescription>
        {action.type === 'log_meal' && onViewFood && (
          <Button type="button" variant="outline" className={cn(BTN, 'col-start-2 mt-2 w-fit border-0 bg-surface! text-ink shadow-[0_0_0_1px_var(--ring)]')} onClick={onViewFood}>
            View food log
          </Button>
        )}
      </Alert>
    )
  }

  async function save() {
    setBusy(true)
    try {
      await onSave(action.type, values)
      haptics.success()
      setSaved(true)
    } catch (e) {
      setBusy(false)
      toast(errText(e))
    }
  }

  return (
    <Card className={SOFT_CARD}>
      <form
        aria-label={heading}
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <CardHeader className="gap-0">
          <CardTitle className="text-sm font-semibold text-ink-2">{heading}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2.5">
          {fieldsFor(action).map((f) => {
            const set = (v: string) => setValues((cur) => ({ ...cur, [f.key]: v }))
            return (
              <Label key={f.key} className={FIELD}>
                {f.label}
                {f.kind === 'select' ? (
                  <NativeSelect value={values[f.key]} onChange={(e) => set(e.target.value)} className={cn(INPUT, 'pr-9')}>
                    {f.options!.map(([v, l]) => (
                      <NativeSelectOption key={v} value={v}>
                        {l}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                ) : f.kind === 'area' ? (
                  <Textarea value={values[f.key]} rows={f.key === 'findingsText' ? 6 : 3} onChange={(e) => set(e.target.value)} className={cn(INPUT, 'h-auto py-2')} />
                ) : (
                  <Input
                    type={f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'}
                    inputMode={f.kind === 'number' ? 'decimal' : undefined}
                    value={values[f.key]}
                    onChange={(e) => set(e.target.value)}
                    className={INPUT}
                  />
                )}
              </Label>
            )
          })}
          <div className="mt-1 flex flex-wrap gap-2">
            <Button type="submit" disabled={busy} className={BTN} onClick={() => haptics.tap()}>
              Save
            </Button>
            <Button type="button" variant="secondary" className={BTN} onClick={onDismiss}>
              Not this
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  )
}
