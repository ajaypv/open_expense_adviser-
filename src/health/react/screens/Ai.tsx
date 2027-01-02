import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { RiArrowRightUpLine, RiFlashlightLine, RiFlaskLine, RiRestaurantLine, RiSettings3Line, RiSparklingLine } from '@remixicon/react'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../core/haptics'
import { DEMO } from '../../core/util'
import { COACH_ASKS, coachSignals } from '../../data/coachDigest'
import { hasGoal, memoryOn, onMemory } from '../../data/coachMemory'
import { chatKey, gatewayKey } from '../../data/gemini'
import { localCoachOn } from '../../data/overnight'
import { chatgptCoachOn, getChatGptSnapshot, subscribeChatGpt } from '../../data/chatgptAuth'
import { refreshScreenTimeContext, screenTimeCtxOn } from '../../data/screenTimeContext'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { CoachChat } from './ai/CoachChat'
import { CoachDashboard } from './coach/CoachDashboard'
import './home/overview.css'
import './coach/coach.css'

const needsGoal = () => memoryOn() && !hasGoal()

export default function AiScreen() {
  const { data } = useHealth()
  const { setTab } = useHealthUi()
  const offerGoal = useSyncExternalStore(onMemory, needsGoal)
  const gpt = useSyncExternalStore(subscribeChatGpt, getChatGptSnapshot)
  const signal = useMemo(() => data && coachSignals(data)[0], [data])

  useEffect(() => {
    if (screenTimeCtxOn()) void refreshScreenTimeContext(data?.sleep ?? [])
  }, [data?.sleep])

  return (
    <DirectionProvider locale="en-US">
      <div className="health-overview ai-scope" dir="ltr">
        <CoachChat layout="page" empty={(ask, { actions, logMeal, setup }) => {
          const provider = DEMO && !chatKey() ? 'Sample data' : localCoachOn() ? 'On device' : chatgptCoachOn() || (gpt.native && gpt.connected && gpt.enabled) ? 'ChatGPT' : gatewayKey.get() ? 'AI Gateway' : 'Gemini'
          const recoveryPct = data?.insights?.recovery?.score
          const first = signal?.ask ?? COACH_ASKS[0]
          const smartMore = [
            ...(offerGoal ? ['Help me set a goal'] : []),
            ...(recoveryPct !== undefined
              ? [`Plan today around ${Math.round(recoveryPct)}% recovery`]
              : ['Plan my day']),
            'Explain my flagged lab markers',
          ].filter((q) => q !== first).slice(0, 2)
          const send = (question: string) => { haptics.select(); ask(question) }
          return (
            <CoachDashboard data={data} onAsk={ask} logMeal={logMeal} canChat={!setup}>
              <header className="flex items-center gap-2">
                <h1 className="text-title-2-semibold text-text-primary">Coach</h1>
                {!setup && <span className="rounded-full bg-background-primary-default px-2.5 py-1 text-caption-2-medium text-text-secondary">{provider}</span>}
                <div className="ms-auto flex items-center gap-1">
                  {actions}
                  <Button variant="ghost" size="icon" aria-label="Coach settings in Profile" onClick={() => setTab('profile')}
                    className="size-11 rounded-full text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                    <RiSettings3Line aria-hidden="true" className="size-5" />
                  </Button>
                </div>
              </header>
                {setup ?? (
                  <section aria-label="Ask your coach" className="coach-welcome health-reference-card overflow-hidden rounded-3xl border border-border-button-default">
                    <Button variant="ghost" aria-label={first} aria-description={signal?.text} onClick={() => send(first)}
                      className="coach-prompt relative h-auto w-full flex-col items-start gap-2 whitespace-normal rounded-3xl p-5 text-start text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
                      <span className="flex items-center gap-2 text-caption-1-medium text-text-secondary">
                        <RiSparklingLine aria-hidden="true" className="coach-spark size-5" />Suggested for you
                      </span>
                      <span className="flex w-full items-center justify-between gap-3 text-title-2-semibold text-balance">
                        {first}
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-btn text-btn-ink">
                          <RiArrowRightUpLine aria-hidden="true" className="size-5 rtl:-rotate-90" />
                        </span>
                      </span>
                      {signal && <span className="text-body-2-regular text-text-secondary">{signal.text}</span>}
                    </Button>
                    <div className="px-4">
                      {smartMore.map((question) => (
                        <Button key={question} variant="ghost" onClick={() => send(question)}
                          className="h-auto min-h-12 w-full justify-between gap-2 whitespace-normal rounded-none border-t border-separator-border px-1 py-2 text-start text-body-2-medium text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
                          {question}<RiArrowRightUpLine aria-hidden="true" className="size-4 shrink-0 text-text-secondary rtl:-rotate-90" />
                        </Button>
                      ))}
                    </div>
                  </section>
                )}
                <div role="group" aria-label="AI coaching actions" className="coach-shortcuts grid grid-cols-3 gap-2">
                  {[
                    {
                      label: 'Suggest meal',
                      icon: RiRestaurantLine,
                      color: '#F59E0B',
                      run: () => send('Suggest my next meal based on my remaining calories and protein target today.'),
                    },
                    {
                      label: 'Lab insights',
                      icon: RiFlaskLine,
                      color: '#3B82F6',
                      run: () => send('Explain my latest flagged lab markers and what I should focus on.'),
                    },
                    {
                      label: 'Adapt workout',
                      icon: RiFlashlightLine,
                      color: '#10B981',
                      run: () => send('Adjust my workout plan today based on my recovery and strain.'),
                    },
                  ].map(({ label, icon: Icon, color, run }) => (
                    <Button key={label} variant="secondary" onClick={run}
                      className="h-auto min-h-18 min-w-0 flex-col gap-1.5 whitespace-normal rounded-2xl border-border-button-default bg-background-primary-default px-1.5 py-3 text-caption-1-medium text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                      <Icon aria-hidden="true" className="size-5" style={{ color }} />{label}
                    </Button>
                  ))}
                </div>
                <p className="px-1 text-center text-[11px] leading-snug text-text-secondary">
                  Grounded in your synced Vitals, Labs &amp; Food · Informational coaching, not medical diagnosis.
                </p>
            </CoachDashboard>
          )
        }} />
      </div>
    </DirectionProvider>
  )
}
