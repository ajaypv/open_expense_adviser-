/**
 * The More tab: where the app keeps what you tell it and how it is set up. Medicines and notes, food, places and goals each open their own
 * page; reminders, the Gemini key and the settings are here on the screen; and one button goes back to Money.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useAppMode } from '../../../ui/appMode'
import { haptics } from '../../core/haptics'
import { sounds } from '../../core/sounds'
import { toast } from '../../core/notify'
import { startOfDay } from '../../core/util'
import { calorieGoal } from '../../data/goals'
import * as Food from '../../data/food'
import { Health } from '../../data/health'
import * as Places from '../../data/places'
import * as R from '../../data/records'
import { stepGoal } from '../../data/walking'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { registerRecordActions } from '../body/actions'
import { useHealth } from '../HealthProvider'
import { useHealthUi, type SheetId } from '../HealthUi'
import { HButton, HCard, HSection } from '../ui'
import { GatewaySettings } from './more/GatewaySettings'
import { VoiceSettings } from './more/VoiceSettings'
import { GeminiSettings } from './more/GeminiSettings'
import { DoseMonth } from './more/DoseMonth'
import { MedicineFolder } from './more/MedicineFolder'
import { RemindersCard } from './more/Reminders'
import { Small, Switch } from './more/common'
import { setHealthSky, useHealthSky } from '../../../ui/skyPref'
import { WeatherQualityPicker } from '../../../ui/WeatherQualityPicker'
import { GestureControls } from '../../../screens/settings/GestureSection'
import { ensurePlaces, useMinute } from './more/placesInit'
import { ScreenTimeCard } from './more/ScreenTime'
import { MeditationCard } from './more/Meditation'
import { VoiceRemindersCard } from './more/VoiceReminders'

ensurePlaces()

/** The privacy policy, a page of the app's own (public/health-privacypolicy.html). */
const PRIVACY_URL = `${import.meta.env.BASE_URL}health-privacypolicy.html`

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function MoreRow({ icon, title, sub, sheet }: { icon: IconName; title: string; sub: string; sheet: SheetId }) {
  const { openSheet } = useHealthUi()
  return (
    <HCard onClick={() => openSheet(sheet)} label={`${title}. ${sub}`}>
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

function InfoLine({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
        <HealthIcon name={icon} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-ink">{title}</b>
        {children && <span className="block text-sm text-ink-2">{children}</span>}
      </span>
    </li>
  )
}

export default function MoreScreen() {
  const { data, connect, version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  const { setMode } = useAppMode()
  const [haptic, setHaptic] = useState(() => haptics.enabled())
  const [sound, setSound] = useState(() => sounds.enabled())
  const sky = useHealthSky()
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
    <div className="pb-24">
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
      </HSection>

      <HSection title="AI">
        <GatewaySettings />
        <VoiceSettings />
        <GeminiSettings />
      </HSection>

      <HSection title="Settings">
        <HCard>
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-ink">Health Connect</p>
            <p className="text-ink-2">{data && data.denied.length ? `Not allowed yet: ${data.denied.join(', ')}.` : 'Health Connect access. Change what this app may read.'}</p>
            <div className="mt-2 flex gap-2">
              <HButton className="flex-1" onClick={() => void connect()}>
                Allow access
              </HButton>
              <HButton
                tone="soft"
                className="flex-1"
                onClick={() => {
                  Health.openHealthConnectSettings().catch(() => toast('Open Health Connect from your phone settings.'))
                }}
              >
                Open Health Connect
              </HButton>
            </div>
            <Small>If the allow screen does not appear, Android has stopped asking. Tap Open Health Connect, then App permissions, then this app, and switch the data on.</Small>
          </div>
        </HCard>

        <HCard>
          <GestureControls />
        </HCard>

        <HCard>
          <ul className="divide-y divide-line">
            <li className="pb-1">
              <Switch
                label="Haptic feedback"
                detail="A small tap when you press things"
                checked={haptic}
                onChange={(v) => {
                  haptics.set(v)
                  setHaptic(v)
                  haptics.tap()
                }}
              />
            </li>
            <li className="py-1">
              <Switch
                label="Weather sky"
                detail="A soft moving sky behind the top, from the weather where you are"
                checked={sky}
                onChange={setHealthSky}
              />
              {sky && <WeatherQualityPicker className="pb-1 pt-1" />}
            </li>
            <li className="py-1">
              <Switch
                label="Sounds"
                detail="A soft sound when you change tabs"
                checked={sound}
                onChange={(v) => {
                  sounds.set(v)
                  setSound(v)
                  sounds.preview()
                }}
              />
            </li>
            <InfoLine icon="shield" title="Your data stays here">
              Read from Health Connect on this phone. Nothing is uploaded unless you copy or share it, or ask the AI something (then only what you ask about goes to Google Gemini, with your own key).
            </InfoLine>
            <InfoLine icon="info" title="Health">{`Version ${__APP_VERSION__}. Not medical advice.`}</InfoLine>
            <li className="py-3">
              <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2">
                Privacy policy
              </a>
            </li>
          </ul>
        </HCard>

        {data && (data.empty.length > 0 || data.denied.length > 0 || data.problems.length > 0) && (
          <details className="px-1">
            <summary className="min-h-11 cursor-pointer font-medium text-ink-2">Data not shown</summary>
            <div className="flex flex-col gap-1 pb-2 text-sm text-ink-2">
              {data.empty.length > 0 && <p>{`No data in this range: ${data.empty.join(', ')}.`}</p>}
              {data.denied.length > 0 && <p>{`Not allowed: ${data.denied.join(', ')}.`}</p>}
              {data.problems.length > 0 && <p>{`Errors: ${data.problems.join('; ')}`}</p>}
            </div>
          </details>
        )}

        <HButton tone="soft" className="w-full" onClick={() => setMode('money')}>
          Back to Money
        </HButton>
      </HSection>
    </div>
  )
}
