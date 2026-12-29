import { useId, useMemo, useState } from 'react'
import { RiSparklingLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { app } from '../../../core/store'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { DEMO, errText } from '../../../core/util'
import { chatKey } from '../../../data/gemini'
import type { AppData } from '../../../data/health'
import { myAge, setMyAge, validAge } from '../../../data/profile'
import { cachedSummary, makeSummary } from '../../../data/summary'
import { bodyAge, fitnessObservations, scoreWord, vitality, type BodyAge } from '../../../data/vitality'
import { fitnessEntries } from '../../../data/fitnessTests'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { ReferenceGauge } from '../../kit/ReferenceGauge'

const years = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'year' : 'years'}`
const signed = (n: number) => (n === 0 ? 'no change' : `${n < 0 ? '−' : '+'}${years(n)}`)
const PANEL = 'health-reference-card gap-4 rounded-3xl border border-border-button-default p-4'
const ACTION = 'min-h-11 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring'
const accordionClasses = {
  item: 'border border-border-button-default bg-transparent',
  trigger: 'min-h-11 gap-2 px-3 text-start focus-visible:ring-2 focus-visible:ring-border-focus-ring',
  title: 'text-body-2-medium text-text-primary',
  description: 'px-0 pb-0 text-body-2-regular text-text-secondary',
  chevron: 'text-foreground-icon-secondary',
}

export function VitalityCard({ data }: { data: AppData }) {
  const { openSheet } = useHealthUi()
  useVersion()
  const ageId = useId()
  const [age, setAge] = useState<number | null>(() => myAge())
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const calc = useMemo(() => vitality(data), [data])
  const local = useMemo(() => (age === null ? null : bodyAge(data, age)), [data, age])
  const [stored, setStored] = useState(() => cachedSummary())
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const aiScore = stored?.summary.score ?? null
  const aiBio = age !== null && stored?.summary.bodyAge?.age === age ? stored.summary.bodyAge : null
  const bio: (BodyAge & { ai: boolean }) | null = aiBio && age !== null
    ? { years: aiBio.years, younger: age - aiBio.years, factors: aiBio.factors.map((f) => ({ name: f.name, years: f.years, text: f.note })), ai: true }
    : local && { ...local, ai: false }
  const aiParts = stored?.summary.scoreParts ?? []
  let observations: ReturnType<typeof fitnessObservations> = []
  let fitnessError = ''
  try { observations = fitnessObservations(fitnessEntries()) } catch (e) { fitnessError = `Could not read fitness results: ${errText(e)}` }
  const v = aiScore !== null
    ? { score: aiScore, word: scoreWord(aiScore), parts: aiParts.length ? aiParts.map((p) => ({ name: p.name, score: p.score, text: p.note })) : calc.parts }
    : calc

  async function scoreWithAi() {
    const key = chatKey()
    if (!key && !DEMO) {
      setProblem('Add an AI Gateway or Gemini key in Profile → Health settings → AI to get the AI score.')
      return
    }
    haptics.tap()
    setBusy(true)
    setProblem('')
    try {
      setStored(await makeSummary(key, app.data ?? data))
      requestRefresh()
    } catch (e) {
      setProblem(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    const n = Math.round(Number(draft))
    if (!validAge(n)) return
    setMyAge(n)
    setAge(n)
    setEditing(false)
    setDraft('')
    haptics.tap()
  }

  return (
    <section aria-label="Overall score and body age" className="mt-8 flex flex-col gap-3">
      <h2 className="text-title-3-semibold text-text-primary">Your wellbeing</h2>
      <Card className={PANEL} aria-label="Overall score">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-body-semibold text-text-primary">Overall score</h3>
          <span className="rounded-full bg-background-secondary-default px-3 py-1 text-caption-2-medium text-text-secondary">{aiScore !== null ? 'AI estimate' : 'Local estimate'}</span>
        </div>
        <div className="flex items-center gap-4" aria-busy={busy}>
          <div className="w-24 shrink-0">
            <ReferenceGauge compact label="Overall score" value={v.score ?? 0} missing={v.score === null} color="var(--h-body)" formatValue={(n) => String(Math.round(n))} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-title-3-semibold text-text-primary">{v.word}</p>
            <p role="status" className="text-caption-1-regular text-text-secondary">{busy ? 'Reading your day…' : v.score === null ? 'Waiting for your health readings' : 'Out of 100 · Today'}</p>
          </div>
        </div>
        <BouncyAccordion classNames={accordionClasses} items={[{
          id: 'score',
          title: 'What makes this score',
          description: <div className="flex flex-col gap-3">
            <p>{aiScore !== null ? 'Scored by the AI from what you logged today: movement, sleep, food, water, heart and medicines.' : 'A local blend of sleep, recovery and steps. AI can include the rest of your logged day.'}</p>
            {v.parts.length > 0 ? <dl className="flex flex-col divide-y divide-separator-border">
              {v.parts.map((p) => <div key={p.name} className="flex items-start justify-between gap-3 py-2">
                <dt className="min-w-0"><span className="block text-body-2-medium text-text-primary">{p.name}</span>{p.text !== `${p.score} / 100` && <span className="text-caption-1-regular text-text-secondary">{p.text}</span>}</dt>
                <dd className="shrink-0 text-body-2-semibold text-text-primary tabular-nums">{p.score}/100</dd>
              </div>)}
            </dl> : <p>It appears once your watch shares sleep, recovery or steps.</p>}
          </div>,
        }]} />
        <Button variant="secondary" className={ACTION} onClick={() => void scoreWithAi()} disabled={busy}>
          <RiSparklingLine aria-hidden="true" className="size-4 shrink-0" />
          {busy ? 'Updating…' : aiScore !== null ? 'Update with AI' : 'Score my day with AI'}
        </Button>
        {problem && <p role="alert" className="text-caption-1-regular text-text-error-primary">{problem}</p>}
      </Card>

      <Card className={PANEL} aria-label="Body age">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-body-semibold text-text-primary">Body age</h3>
          <span className="rounded-full bg-background-secondary-default px-3 py-1 text-caption-2-medium text-text-secondary">{bio?.ai ? 'AI estimate' : 'Local estimate'}</span>
        </div>
        {age === null || editing ? (
          <div className="flex flex-col gap-3">
            <label htmlFor={ageId} className="text-body-2-regular text-text-secondary">{age === null ? 'Your age helps this estimate. It stays on this phone.' : 'Your age in years'}</label>
            <div className="flex flex-wrap gap-2">
              <Input id={ageId} inputMode="numeric" autoFocus={editing} value={draft}
                onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 3))}
                onKeyDown={(e) => { if (e.key === 'Enter' && validAge(Number(draft))) save() }}
                placeholder={age === null ? 'e.g. 34' : String(age)}
                className="min-h-11 min-w-0 flex-1 rounded-xl border-border-button-default text-body-2-medium text-text-primary tabular-nums placeholder:text-text-placeholder" />
              <Button className={ACTION} onClick={save} disabled={!validAge(Number(draft))}>Save</Button>
              {editing && <Button variant="ghost" className={ACTION} onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
          </div>
        ) : bio ? <>
          <div className="flex flex-col gap-1" aria-busy={busy}>
            <p className="flex items-baseline gap-2"><b className="text-display-1-bold text-text-primary tabular-nums">{bio.years}</b><span className="text-body-2-regular text-text-secondary">years</span></p>
            <p className="text-body-2-regular text-text-secondary">{bio.younger > 0 ? `${years(bio.younger)} younger than your age` : bio.younger < 0 ? `${years(bio.younger)} older than your age` : 'The same as your age'}</p>
          </div>
          <BouncyAccordion classNames={accordionClasses} items={[{
            id: 'body-age', title: 'What moved it',
            description: <ul className="flex flex-col divide-y divide-separator-border">
              {bio.factors.map((f) => <li key={f.name} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0"><span className="block text-body-2-medium text-text-primary">{f.name}</span><span className="text-caption-1-regular text-text-secondary">{f.text}</span></span>
                <span className="shrink-0 text-caption-1-medium text-text-secondary tabular-nums">{signed(f.years)}</span>
              </li>)}
            </ul>,
          }]} />
        </> : <p className="text-body-2-regular text-text-secondary">Not enough readings yet. It needs two of: resting heart rate, VO2 max, a few days of steps or sleep, and your weight and height.</p>}
        {age !== null && !editing && <Button variant="ghost" className={ACTION} onClick={() => { setDraft(''); setEditing(true) }}>{`Your age: ${age}. Change`}</Button>}
        <p className="text-caption-1-regular text-text-secondary">An estimate from your readings{bio?.ai ? ' and logs' : ''}, not a medical result.</p>
        <div className="flex flex-col gap-2 border-t border-separator-border pt-3">
          <Button variant="secondary" className={ACTION} onClick={() => openSheet('fitness')}>Home fitness tests</Button>
          {observations.length > 0 && <BouncyAccordion classNames={accordionClasses} items={[{
            id: 'fitness', title: 'Latest results and changes',
            description: <ul className="flex flex-col gap-3">{observations.map((observation) => <li key={observation.kind} className="text-caption-1-regular text-text-secondary">
            {observation.label}: {observation.value} {observation.unit} · {new Date(observation.at).toLocaleDateString()}
            {observation.previous && <span className="block">Change since {new Date(observation.previous.at).toLocaleDateString()}: {observation.previous.change > 0 ? '+' : ''}{Number(observation.previous.change.toPrecision(12))} {observation.unit}</span>}
          </li>)}</ul>,
          }]} />}
          <p className="text-caption-1-regular text-text-secondary">Track strength and balance without changing your body-age estimate.</p>
          {fitnessError && <p role="alert" className="text-caption-1-regular text-text-error-primary">{fitnessError}</p>}
        </div>
      </Card>
    </section>
  )
}
