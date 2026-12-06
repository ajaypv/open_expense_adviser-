/**
 * "Check connection": sends one tiny question (no health data) with the saved key, and says which model answered and how long it took.
 * When the first model fails the next is tried, so the result also says when it had to switch. Used on the AI page and beside the key.
 */
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CheckCircle2Icon, Loader2Icon, PlugZapIcon, XCircleIcon } from 'lucide-react'
import { useState } from 'react'
import { haptics } from '../../../core/haptics'
import { checkConnection } from '../../../data/gemini'
import { aiError } from '../../food/aiError'

type Result = { ok: true; text: string } | { ok: false; text: string }

export function ConnectionCheck({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  async function run() {
    if (busy) return
    haptics.tap()
    setBusy(true)
    setResult(null)
    try {
      const r = await checkConnection()
      const secs = (r.ms / 1000).toFixed(1)
      setResult({
        ok: true,
        text: r.tried.length
          ? `Working. ${r.tried[0]} did not answer, so ${r.model} did, in ${secs} s.`
          : `Working. ${r.model} answered in ${secs} s.`,
      })
    } catch (e) {
      setResult({ ok: false, text: aiError(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('grid gap-2', className)}>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void run()} className="ai-scope h-11 w-fit gap-2 rounded-full border-0 bg-surface! px-4 text-sm font-semibold text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2">
        {busy ? <Loader2Icon aria-hidden="true" className="size-4 animate-spin" /> : <PlugZapIcon aria-hidden="true" className="size-4" />}
        {busy ? 'Checking…' : 'Check connection'}
      </Button>
      <p aria-live="polite" role="status" className={cn('flex items-start gap-1.5 text-sm leading-snug', result ? 'text-ink' : 'sr-only')}>
        {result &&
          (result.ok ? <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> : <XCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />)}
        <span>{result?.text ?? ''}</span>
      </p>
    </div>
  )
}
