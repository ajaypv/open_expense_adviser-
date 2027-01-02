/**
 * The More tab: where the app keeps what you tell it and how it is set up. Medicines and notes, food, places and goals each open their own
 * page; reminders, the Gemini key and the settings are here on the screen; and one button goes back to Money.
 */
import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { Button } from '@/components/motion/button/base'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { startOfDay } from '../../core/util'
import { calorieGoal } from '../../data/goals'
import * as Food from '../../data/food'
import * as Places from '../../data/places'
import * as R from '../../data/records'
import { stepGoal } from '../../data/walking'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { registerRecordActions } from '../body/actions'
import { bodyUi } from '../body/bodyState'
import { useHealth } from '../HealthProvider'
import { useHealthUi, type SheetId } from '../HealthUi'
import { HCard, HSection } from '../ui'
import { AiSummaryPanel } from '../kit'
import { CoachMemory } from './ai/CoachMemory'
import { OvernightInsightsCard } from './more/OvernightInsights'
import { HealthBackupCard } from './more/HealthBackup'
import { VisitBriefCard } from './more/VisitBrief'
import { CoachToday } from './ai/CoachToday'
import { ContextCard } from './ai/ContextCard'
import { ConnectionCheck } from './ai/ConnectionCheck'
import { WeightPlanCard } from './ai/WeightPlanCard'
import { JournalWalkSettings } from './home/JournalWalkRecorder'
import { GatewaySettings } from './more/GatewaySettings'
import { AgentSyncCard } from './more/AgentSyncCard'
import { VoiceSettings } from './more/VoiceSettings'
import { GeminiSettings } from './more/GeminiSettings'
import { DoseMonth } from './more/DoseMonth'
import { MedicineFolder } from './more/MedicineFolder'
import { RemindersCard } from './more/Reminders'
import { ensurePlaces, useMinute } from './more/placesInit'
import { ScreenTimeCard } from './more/ScreenTime'
import { MeditationCard } from './more/Meditation'
import { VoiceRemindersCard } from './more/VoiceReminders'
import { BreakRemindersCard } from './more/BreakReminders'

ensurePlaces()

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function MoreRow({ icon, title, sub, sheet, onOpen }: { icon: IconName; title: string; sub: string; sheet?: SheetId; onOpen?: () => void }) {
  const { openSheet } = useHealthUi()
  return (
    <HCard onClick={() => (onOpen ? onOpen() : sheet && openSheet(sheet))} label={`${title}. ${sub}`}>
      <span className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
          <HealthIcon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-ink">{title}</b>
          <span className="block text-sm text-ink-2">{sub}</span>
        </span>
        <span aria-hidden="true" className="text-ink-2">
          <HealthIcon name="chevron" size={20} />
        </span>
      </span>
    </HCard>
  )
}

export default function MoreScreen({ embedded = false }: { /** Shown inside Health's settings page, which has its own space below. */ embedded?: boolean }) {
  const { data, version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  const now = useMinute()

  useEffect(() => registerRecordActions(openSheet), [openSheet])

  void version // what the rows say is read again when something was added or changed elsewhere
  const meds = R.activeMedications().length
  const notes = R.activeNotes().length
  const todayMeals = Food.inRange(startOfDay(new Date(now)).getTime(), now).length
  const here = Places.state.enabled ? Places.now(now) : null
  const placesSub = !Places.state.enabled
    ? 'Off. See how long you spend at home, work or the gym.'
    : here?.row?.name
      ? `On. Right now at ${here.row.name}.`
      : 'On. Time at each place, worked out on this phone.'

  return (
    <div className={embedded ? '' : 'pb-24'}>
      <HSection title="Demo screens">
        <HCard onClick={() => setTab('whoop')} label="Open WHOOP Home demo with mock data" className="rounded-3xl border border-border-button-default bg-background-primary-default">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-headline-semibold text-text-primary">WHOOP Home</p>
              <p className="text-body-2-regular text-text-secondary">Sleep, recovery, strain, daily plan and dashboard.</p>
            </div>
            <span className="shrink-0 rounded-full bg-background-secondary-default px-3 py-1 text-caption-1-medium text-text-secondary">Mock data</span>
          </div>
        </HCard>
      </HSection>
      <ScreenTimeCard />
      <MeditationCard />
      {Capacitor.isNativePlatform() && <HSection title="Activity recording"><JournalWalkSettings /></HSection>}
      <HSection title="Your records">
        <MedicineFolder now={now} />
        <DoseMonth now={now} />
        <MoreRow
          icon="pulse"
          title="Medicines and notes"
          sub={meds || notes ? `${plural(meds, 'medicine')} · ${plural(notes, 'note')}` : 'Doses, reminders, injuries and conditions'}
          sheet="records"
        />
        <MoreRow icon="food" title="Food" sub={todayMeals ? `${plural(todayMeals, 'meal')} logged today` : 'Log a meal from a photo or a few words'} sheet="food" />
        <MoreRow icon="pin" title="Places" sub={placesSub} sheet="places" />
        <MoreRow icon="steps" title="Daily goals" sub={`${stepGoal().toLocaleString()} steps · ${calorieGoal().toLocaleString()} calories a day`} sheet="goals" />
        <MoreRow icon="copy" title="Copy my data for AI" sub="Your data as text to paste into any AI" sheet="copy" />
      </HSection>

      <HSection title="Reminders">
        <RemindersCard />
        <VoiceRemindersCard />
        <BreakRemindersCard />
      </HSection>

      <HSection title="AI">
        <AgentSyncCard />
        <GatewaySettings />
        <VoiceSettings />
        <GeminiSettings />
        <OvernightInsightsCard />
      </HSection>

      <HSection title="Your data">
        <VisitBriefCard />
        <HealthBackupCard />
      </HSection>

      <HSection title="Coach tools" intro="Manage what your coach remembers, what it can read and the tools behind your conversations.">
        <BouncyAccordion className="ai-scope" classNames={{
          item: 'rounded-3xl border border-border-button-default bg-transparent',
          trigger: 'min-h-12 gap-2 px-4 text-start focus-visible:ring-2 focus-visible:ring-border-focus-ring',
          title: 'text-body-2-medium text-text-primary',
          description: 'px-0 pb-0 text-body-2-regular text-text-secondary',
          chevron: 'text-foreground-icon-secondary',
        }} items={[
          { id: 'memory', title: 'What your coach remembers', description: <CoachMemory /> },
          { id: 'context', title: 'Your data controls', description: <ContextCard /> },
          { id: 'tools', title: 'Photos and reports', description: <div className="flex flex-col gap-2">
            <Button variant="secondary" className="min-h-11 rounded-xl text-body-2-medium" onClick={() => openSheet('chat', { start: 'meal' })}>Photo of a meal</Button>
            <Button variant="secondary" className="min-h-11 rounded-xl text-body-2-medium" onClick={() => openSheet('chat', { start: 'doc' })}>Prescription or report</Button>
          </div> },
          { id: 'connection', title: 'Check AI connection', description: <ConnectionCheck /> },
          { id: 'weight-plan', title: 'Weight goal plan', description: <WeightPlanCard /> },
          ...(data ? [{
            id: 'day', title: 'Day review and plans', description: <div>
              <AiSummaryPanel data={data} onArea={(id) => { bodyUi.select(id); setTab('today') }} />
              <CoachToday data={data} />
            </div>,
          }] : []),
        ]} />
      </HSection>

    </div>
  )
}
