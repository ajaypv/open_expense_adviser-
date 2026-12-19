import { useState, type ReactNode } from 'react'
import { useAppMode } from '../../../../ui/appMode'
import { haptics } from '../../../core/haptics'
import { sounds } from '../../../core/sounds'
import { toast } from '../../../core/notify'
import { Health } from '../../../data/health'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { useHealth } from '../../HealthProvider'
import { HButton, HCard, HSection } from '../../ui'
import { Small, Switch } from './common'
import { setHealthSky, useHealthSky } from '../../../../ui/skyPref'
import { WeatherQualityPicker } from '../../../../ui/WeatherQualityPicker'
import { GestureControls } from '../../../../screens/settings/GestureSection'

/** The privacy policy, a page of the app's own (public/health-privacypolicy.html). */
const PRIVACY_URL = `${import.meta.env.BASE_URL}health-privacypolicy.html`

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

/**
 * Health's own settings: Health Connect access, gestures, haptics, the weather sky, sounds and what stays on the phone, and the way back to Money.
 * They live in the Profile (the round button at the top left), beside Money's, so every setting is in one place; More keeps what you record and set up.
 */
export function HealthSettings() {
  const { data, connect } = useHealth()
  const { setMode } = useAppMode()
  const [haptic, setHaptic] = useState(() => haptics.enabled())
  const [sound, setSound] = useState(() => sounds.enabled())
  const sky = useHealthSky()
  return (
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
  )
}
