/**
 * The Coach page: a coach that knows the person's meals, weight, sleep and plan. Today's plan and what stands out come first (worked out
 * from the logs, no AI needed), then questions to ask, photo and report tools, what the coach remembers, and what data it may read.
 * The key and privacy notes stay close to the actions they describe.
 */
import { useMemo, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { haptics } from '../../core/haptics'
import { DEMO } from '../../core/util'
import { COACH_ASKS, coachSignals } from '../../data/coachDigest'
import { hasGoal, memoryOn, memoryVersion, onMemory } from '../../data/coachMemory'
import { apiKey, chatKey, gatewayKey, gatewayModel, modelOverride } from '../../data/gemini'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { bodyUi } from '../body/bodyState'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { AiSummaryPanel } from '../kit'
import { HSection } from '../ui'
import { AiStrands } from './ai/AiStrands'
import { CoachMemory } from './ai/CoachMemory'
import { CoachToday } from './ai/CoachToday'
import { WeightPlanCard } from './ai/WeightPlanCard'
import { ConnectionCheck } from './ai/ConnectionCheck'
import { ContextCard } from './ai/ContextCard'

const SET_GOAL = 'Help me set a goal'

function Tile({ icon, title, sub, onClick }: { icon: IconName; title: string; sub: string; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      onClick={() => {
        haptics.tap()
        onClick()
      }}
      className="ai-scope group h-auto min-h-[4.75rem] w-full justify-start gap-3 whitespace-normal rounded-2xl border-0 bg-surface! p-3.5 text-left text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2 active:bg-surface-2"
    >
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink">
        <HealthIcon name={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-sm font-normal text-ink-2">{sub}</span>
      </span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-ink-2 transition-transform group-hover:translate-x-0.5" />
    </Button>
  )
}

export default function AiScreen() {
  const { data, version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  void version
  // The coach asks about a goal until it has one (or memory is off, when it does not nag).
  const needsGoal = useSyncExternalStore(onMemory, () => (memoryVersion(), memoryOn() && !hasGoal()))
  const asks = useMemo(
    () => [...(data ? coachSignals(data) : []).slice(0, 3).map((s) => ({ topic: 'From your data', question: s.ask })), ...COACH_ASKS.map((q) => ({ topic: 'Coach', question: q }))].slice(0, 6),
    [data],
  )
  const gateway = !!gatewayKey.get()
  const hasKey = !!chatKey()
  const hasGeminiKey = !!apiKey.get()
  const demoPreview = DEMO && !hasKey
  const model = gateway ? gatewayModel.get() : modelOverride.get() || 'Automatic'

  const status = demoPreview ? 'Demo preview' : hasKey ? (gateway ? 'AI Gateway key saved' : 'Gemini key saved') : 'Setup needed'
  const statusCopy = demoPreview
    ? 'You’re looking at sample data. No key is needed for this preview.'
    : hasKey
      ? gateway
        ? 'Chat and meal photos use your Vercel AI Gateway key.'
        : 'Using your Gemini key for chat and meal photos.'
      : 'Chat and photo tools need your own Gemini or Vercel AI Gateway key. It is saved only on this phone.'

  return (
    <div className="ai-scope">
      <Card className={cn(CARD, 'overflow-hidden')}>
        <CardHeader className="gap-4">
          <AiStrands className="-mx-2 h-36" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-2">Your coach</p>
            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2">{status}</span>
          </div>
          <div className="grid gap-2">
            <h2 className="type-title text-3xl leading-tight tracking-tight text-ink">A coach that knows your day.</h2>
            <p className="max-w-prose text-base leading-relaxed text-ink-2">It reads your meals, weight, sleep and plan, then helps you choose the next small step.</p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Button
            onClick={() => {
              haptics.tap()
              openSheet('chat', needsGoal && (hasKey || DEMO) ? { start: 'type', question: SET_GOAL } : { start: 'type' })
            }}
            className="h-12 w-full justify-between rounded-2xl px-4 text-base font-semibold"
          >
            <span>{!hasKey && !DEMO ? 'Set up your AI key' : needsGoal ? 'Set a goal with your coach' : 'Talk to your coach'}</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
          <p className="text-sm leading-relaxed text-ink-2">{statusCopy}</p>
          {hasKey && (
            <div className="grid gap-3 border-t border-line pt-3">
              <p className="text-sm text-ink-2">
                Model: <b className="font-semibold text-ink">{model}</b>. If it is busy or fails, up to two others are tried before you see an error.
              </p>
              <ConnectionCheck />
            </div>
          )}
        </CardContent>
      </Card>

      {data && <CoachToday data={data} />}

      <WeightPlanCard />

      <HSection title="Ask your coach" intro="Tapping a question sends it straight to your coach.">
        <div className="grid gap-2 sm:grid-cols-2">
          {asks.map(({ topic, question }) => (
            <Button
              key={question}
              aria-label={question}
              variant="outline"
              onClick={() => {
                haptics.select()
                openSheet('chat', { start: 'type', question })
              }}
              className="ai-scope group h-auto min-h-[5.25rem] w-full justify-between whitespace-normal rounded-2xl border-0 bg-surface! p-3.5 text-left text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2 active:bg-surface-2"
            >
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-[0.1em] text-ink-2">{topic}</span>
                <span className="mt-1 block text-[0.9375rem] font-medium leading-snug">{question}</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-ink-2 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Button>
          ))}
        </div>
      </HSection>

      <HSection title="Add to your log">
        <div className="grid gap-2 sm:grid-cols-2">
          <Tile icon="camera" title="Photo of a meal" sub="Estimate what’s on your plate" onClick={() => openSheet('chat', { start: 'meal' })} />
          <Tile icon="file" title="Prescription or report" sub="Read a photo of it" onClick={() => openSheet('chat', { start: 'doc' })} />
        </div>
      </HSection>

      {data && (
        <HSection
          title="Today’s read"
          intro={gateway && !hasGeminiKey ? 'Your AI Gateway key works for chat, but this summary needs a Gemini key.' : undefined}
        >
          <Card className={CARD}>
            <CardContent>
              <AiSummaryPanel
                data={data}
                onArea={(id) => {
                  bodyUi.select(id)
                  setTab('today')
                }}
              />
            </CardContent>
          </Card>
        </HSection>
      )}

      <HSection title="What your coach remembers" intro="Short notes about your goals and routine, so you do not have to repeat yourself. You can change or delete any of them.">
        <CoachMemory />
      </HSection>

      <HSection title="Your data controls" intro="Your coach only reads what is switched on.">
        <ContextCard />
      </HSection>
    </div>
  )
}
