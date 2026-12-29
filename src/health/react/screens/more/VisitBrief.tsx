import { useState } from 'react'
import { shareOrDownload } from '../../../../data/exporters'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import { askLocal, localCoachOn } from '../../../data/overnight'
import { parseQuestions, questionsPrompt, visitBrief } from '../../../data/visitBrief'
import { HButton, HCard, HCardHead } from '../../ui'
import { Small } from './common'

/**
 * A one-page brief to bring to a doctor, from what is saved in the app. Built by code, so every number is a copy. When the model on this phone is
 * turned on it can add a few questions to ask, clearly marked as suggestions; without it the brief is just as complete.
 */
export function VisitBriefCard() {
  const [brief, setBrief] = useState<string | null>(null)
  const [questions, setQuestions] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const local = localCoachOn()

  const text = () => (brief ? `${brief}${questions.length ? `\n\nQuestions I might ask (suggested by the app, not by a doctor)\n${questions.map((q) => `- ${q}`).join('\n')}` : ''}` : '')

  async function suggest() {
    if (!brief) return
    setBusy(true)
    haptics.tap()
    try {
      const q = parseQuestions(await askLocal(questionsPrompt(brief)))
      if (!q.length) toast('The model did not give usable questions. Try again.')
      setQuestions(q)
    } catch (e) {
      toast(errText(e))
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    const r = await shareOrDownload('health-brief.txt', 'text/plain', text())
    if (r !== 'cancelled') toast(r === 'shared' ? 'Brief shared.' : 'Brief saved.')
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text())
      toast('Copied.')
    } catch {
      toast('Could not copy. Use Share instead.')
    }
  }

  return (
    <HCard>
      <HCardHead icon="copy" label="Brief for a doctor visit" />
      <p className="mt-2 text-ink-2">One page from what you saved here: your medicines, conditions and hospital stays, recent results with anything outside its printed range first, and what you told your coach about your health. Every figure is copied, not worked out by AI.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <HButton onClick={() => { setBrief(visitBrief()); setQuestions([]) }}>{brief ? 'Refresh the brief' : 'Make the brief'}</HButton>
        {brief && local && <HButton tone="soft" disabled={busy} onClick={() => void suggest()}>{busy ? 'Thinking on this phone…' : 'Suggest questions to ask'}</HButton>}
      </div>
      {brief && (
        <>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-2xl bg-surface-2 p-3 text-sm text-ink">{text()}</pre>
          <div className="mt-2 flex flex-wrap gap-2">
            <HButton tone="soft" onClick={() => void share()}>Share</HButton>
            <HButton tone="soft" onClick={() => void copy()}>Copy</HButton>
          </div>
        </>
      )}
      <Small>{local ? 'Suggested questions are written by the AI on this phone from the brief only.' : 'Turn on the model on this phone (Overnight insights, above) to also get suggested questions.'}</Small>
    </HCard>
  )
}
