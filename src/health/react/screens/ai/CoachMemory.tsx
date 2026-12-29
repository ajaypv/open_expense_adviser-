import { useState, useSyncExternalStore } from 'react'
import { askPermission, syncReminders } from '../../../core/reminders'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { BTN, CARD, INPUT } from '@/lib/look'
import { cn } from '@/lib/utils'
import { haptics } from '../../../core/haptics'
import { MEMORY_KINDS, MEMORY_TEXT, addMemory, clearMemory, coachMemory, memoryOn, memoryVersion, onMemory, removeMemory, setMemoryOn, updateMemory } from '../../../data/coachMemory'
import type { MemoryKind } from '../../../data/coachMemory'

const kindLabel = (k: MemoryKind) => MEMORY_KINDS.find((m) => m.id === k)?.label ?? k

/**
 * What the coach remembers, in plain lines the person can read, change and delete, with one switch to stop remembering. The coach suggests a
 * line in the chat and it is kept only when they tap Save there; they can also add one here.
 */
export function CoachMemory() {
  useSyncExternalStore(onMemory, memoryVersion)
  const on = memoryOn()
  const items = coachMemory()
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [kind, setKind] = useState<MemoryKind>('goal')
  const [text, setText] = useState('')
  const [when, setWhen] = useState('')

  return (
    <Card className={CARD}>
      <CardContent className="grid gap-3">
        <div className="flex items-center gap-3">
          <Label htmlFor="coach-memory-on" className="min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-0.5">
            <span className="text-base font-medium text-ink">Remember things about me</span>
            <span className="text-sm font-normal text-ink-2">Kept on this phone and sent to the AI with your questions. Switch off and nothing is kept or sent.</span>
          </Label>
          <Switch
            id="coach-memory-on"
            checked={on}
            onCheckedChange={(v) => {
              haptics.select()
              setMemoryOn(v)
            }}
            className="switch-big"
          />
        </div>

        {on && (
          <>
            {items.length === 0 ? (
              <p className="text-sm text-ink-2">Nothing yet. Tell your coach what you want to change, or add it below.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line" aria-label="What your coach remembers">
                {items.map((m) => (
                  <li key={m.id} className="grid gap-2 py-3">
                    {editing === m.id ? (
                      <form
                        className="grid gap-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          updateMemory(m.id, draft)
                          setEditing(null)
                        }}
                      >
                        <Label className="grid gap-1 text-sm text-ink-2">
                          {kindLabel(m.kind)}
                          <Input value={draft} maxLength={MEMORY_TEXT} onChange={(e) => setDraft(e.target.value)} className={INPUT} autoFocus />
                        </Label>
                        <div className="flex gap-2">
                          <Button type="submit" className={BTN}>
                            Save
                          </Button>
                          <Button type="button" variant="secondary" className={BTN} onClick={() => setEditing(null)}>
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className="text-base text-ink">
                          <span className="mb-0.5 block text-xs font-semibold uppercase tracking-[0.08em] text-ink-2">{kindLabel(m.kind)}</span>
                          {m.text}
                          {m.date && <span className="mt-0.5 block text-sm text-ink-2">{new Date(`${m.date}T12:00`).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                        </p>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            className={cn(BTN, 'min-h-11')}
                            aria-label={`Change: ${m.text}`}
                            onClick={() => {
                              setDraft(m.text)
                              setEditing(m.id)
                            }}
                          >
                            Change
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className={cn(BTN, 'min-h-11')}
                            aria-label={`Delete: ${m.text}`}
                            onClick={() => {
                              haptics.tap()
                              removeMemory(m.id)
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form
              aria-label="Add to what your coach remembers"
              className="grid gap-2 border-t border-line pt-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (kind === 'reminder' && !when) return
                if (addMemory(kind, text, when || undefined)) {
                  haptics.success()
                  setText('')
                  setWhen('')
                  if (kind === 'reminder') void askPermission().then(() => syncReminders())
                }
              }}
            >
              <Label className="grid gap-1 text-sm text-ink-2">
                About
                <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as MemoryKind)} className={cn(INPUT, 'pr-9')}>
                  {MEMORY_KINDS.map((k) => (
                    <NativeSelectOption key={k.id} value={k.id}>
                      {k.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Label>
              <Label className="grid gap-1 text-sm text-ink-2">
                Something to remember
                <Input value={text} maxLength={MEMORY_TEXT} onChange={(e) => setText(e.target.value)} placeholder={MEMORY_KINDS.find((k) => k.id === kind)?.hint} className={INPUT} />
              </Label>
              <Label className="grid gap-1 text-sm text-ink-2">
                {kind === 'reminder' ? 'Remind me on' : 'Day (optional)'}
                <Input type="date" value={when} onChange={(e) => setWhen(e.target.value)} className={INPUT} />
              </Label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" className={BTN} disabled={!text.trim() || (kind === 'reminder' && !when)}>
                  Add
                </Button>
                {items.length > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    className={BTN}
                    onClick={() => {
                      haptics.tap()
                      clearMemory()
                    }}
                  >
                    Forget everything
                  </Button>
                )}
              </div>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  )
}
