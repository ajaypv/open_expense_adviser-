import { useMemo, useSyncExternalStore } from 'react'
import { RiArrowRightUpLine, RiSettings3Line } from '@remixicon/react'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../core/haptics'
import { DEMO } from '../../core/util'
import { COACH_ASKS, coachSignals } from '../../data/coachDigest'
import { hasGoal, memoryOn, memoryVersion, onMemory } from '../../data/coachMemory'
import { chatKey, gatewayKey } from '../../data/gemini'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { CoachChat } from './ai/CoachChat'
import { CoachDashboard } from './coach/CoachDashboard'
import './home/overview.css'

/**
 * The Coach page is the conversation. With no messages yet it shows who you are and how your day is going, and a few things to try; the box to type
 * in, to add a photo or a report and to choose the model is always at the bottom, above the bottom bar. Once a message is sent the tiles give way to
 * the conversation, where meals, medicines and reports are logged too.
 */
export default function AiScreen() {
  const { data } = useHealth()
  const { setTab } = useHealthUi()
  const needsGoal = useSyncExternalStore(onMemory, () => (memoryVersion(), memoryOn() && !hasGoal()))
  const hasKey = !!chatKey()
  const asks = useMemo(
    () =>
      [
        ...(needsGoal && (hasKey || DEMO) ? ['Help me set a goal'] : []),
        ...(data ? coachSignals(data).slice(0, 1).map((signal) => signal.ask) : []),
        ...COACH_ASKS,
      ].slice(0, 3),
    [data, needsGoal, hasKey],
  )
  const status = DEMO && !hasKey ? 'Demo preview' : hasKey ? 'Ready to talk' : 'Add your AI key in Profile → Health settings → AI.'

  return (
    <DirectionProvider locale="en-US">
      <div className="health-overview ai-scope" dir="ltr">
        <CoachChat
          layout="page"
          empty={(ask, _focus, actions) => (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-body-2-medium text-text-secondary">{status}</p>
                <div className="flex shrink-0 items-center gap-2">
                  {actions}
                  <Button variant="ghost" size="icon" aria-label="Coach settings in Profile" onClick={() => setTab('profile')}
                  className="size-11 shrink-0 rounded-full text-foreground-icon-secondary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                    <RiSettings3Line aria-hidden="true" className="size-5" />
                  </Button>
                </div>
              </div>

              {hasKey && <p className="-mt-3 text-caption-2-regular text-text-secondary">{gatewayKey.get() ? 'Chat and meal photos use your Vercel AI Gateway key.' : 'Using your Gemini key for chat and meal photos.'}</p>}

              <CoachDashboard data={data ?? null} onAsk={ask} />

              <section aria-label="Ask your coach" className="flex flex-col gap-3">
                <h2 className="text-body-semibold text-text-primary">Try asking</h2>
                <div className="flex flex-col gap-2">
                  {asks.map((question) => (
                    <Button key={question} variant="ghost" onClick={() => {
                      haptics.select()
                      ask(question)
                    }} className="min-h-12 h-auto w-full justify-between gap-3 whitespace-normal rounded-xl border border-border-button-default px-4 py-3 text-start text-body-2-medium text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                      <span className="min-w-0">{question}</span>
                      <RiArrowRightUpLine aria-hidden="true" className="size-4 shrink-0 text-foreground-icon-secondary rtl:-rotate-90" />
                    </Button>
                  ))}
                </div>
                <p className="text-caption-1-regular text-text-secondary">Log a meal with a photo or a few words, or add a report, from the box below. Memory, data controls and other tools are in Profile → Health settings.</p>
              </section>
            </>
          )}
        />
      </div>
    </DirectionProvider>
  )
}
