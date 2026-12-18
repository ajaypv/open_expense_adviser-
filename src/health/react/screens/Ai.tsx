import { useMemo, useSyncExternalStore } from 'react'
import { RiArrowRightLine, RiArrowRightUpLine, RiSettings3Line } from '@remixicon/react'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { haptics } from '../../core/haptics'
import { DEMO } from '../../core/util'
import { COACH_ASKS, coachSignals } from '../../data/coachDigest'
import { hasGoal, memoryOn, memoryVersion, onMemory } from '../../data/coachMemory'
import { chatKey, gatewayKey } from '../../data/gemini'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import './home/overview.css'

export default function AiScreen() {
  const { data } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  const needsGoal = useSyncExternalStore(onMemory, () => (memoryVersion(), memoryOn() && !hasGoal()))
  const asks = useMemo(() => [
    ...(data ? coachSignals(data).slice(0, 1).map((signal) => signal.ask) : []),
    ...COACH_ASKS,
  ].slice(0, 3), [data])
  const hasKey = !!chatKey()
  const status = DEMO && !hasKey ? 'Demo preview' : hasKey ? 'Ready to talk' : 'Add your AI key in Profile → Health settings → AI.'

  return (
    <DirectionProvider locale="en-US">
      <div className="health-overview ai-scope flex flex-col gap-6" dir="ltr">
        <Card className="health-reference-card gap-4 rounded-3xl border border-border-button-default p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <h2 className="text-title-2-semibold text-text-primary">A coach that knows your day.</h2>
              <p className="text-body-2-regular text-text-secondary">Ask a question, log a meal or choose your next small step.</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Coach settings in Profile"
              onClick={() => setTab('profile')}
              className="size-11 shrink-0 rounded-full text-foreground-icon-secondary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <RiSettings3Line aria-hidden="true" className="size-5" />
            </Button>
          </div>
          <Button onClick={() => {
            haptics.tap()
            openSheet('chat', needsGoal && (hasKey || DEMO) ? { start: 'type', question: 'Help me set a goal' } : { start: 'type' })
          }} className="min-h-12 w-full justify-between rounded-xl px-4 text-body-2-semibold focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <span>{needsGoal && (hasKey || DEMO) ? 'Set a goal with your coach' : 'Talk to your coach'}</span>
            <RiArrowRightLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
          </Button>
          <p className="text-caption-1-regular text-text-secondary">{status}</p>
          {hasKey && <p className="text-caption-2-regular text-text-secondary">{gatewayKey.get() ? 'Chat and meal photos use your Vercel AI Gateway key.' : 'Using your Gemini key for chat and meal photos.'}</p>}
        </Card>

        <section aria-label="Ask your coach" className="flex flex-col gap-3">
          <h2 className="text-body-semibold text-text-primary">Try asking</h2>
          <div className="flex flex-col gap-2">
            {asks.map((question) => <Button key={question} variant="ghost" onClick={() => {
              haptics.select()
              openSheet('chat', { start: 'type', question })
            }} className="min-h-12 h-auto w-full justify-between gap-3 whitespace-normal rounded-xl border border-border-button-default px-4 py-3 text-start text-body-2-medium text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <span className="min-w-0">{question}</span>
              <RiArrowRightUpLine aria-hidden="true" className="size-4 shrink-0 text-foreground-icon-secondary rtl:-rotate-90" />
            </Button>)}
          </div>
          <p className="text-caption-1-regular text-text-secondary">Memory, data controls, reports and other tools are in Profile → Health settings.</p>
        </section>
      </div>
    </DirectionProvider>
  )
}
