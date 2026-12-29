import { LocalNotifications } from '@capacitor/local-notifications'
import { CHECKUP_IDS, CHECKUP_NAMES, checkupRules, type Checkup } from '../data/checkups'
import { NATIVE } from './util'
import { SOUND_FIELDS, ensureChannel, expandable } from '../../reminders/channel'

/** IDs are outside the ordinary reminder range so routine resyncs do not cancel these rules. */
export async function syncCheckups(items: Checkup[]): Promise<void> {
  if (!NATIVE) throw new Error('Check-up notifications are available in the Android app.')
  const rules = checkupRules(items)
  if (rules.length && (await LocalNotifications.checkPermissions()).display !== 'granted') throw new Error('Allow notifications to use check-up reminders.')
  await LocalNotifications.cancel({ notifications: CHECKUP_IDS.map((id) => ({ id })) })
  if (!rules.length) return
  await ensureChannel()
  await LocalNotifications.schedule({ notifications: rules.map((rule) => {
    const title = CHECKUP_NAMES[rule.kind]
    const body = 'Your scheduled check-up reminder. Choose timing with your clinician.'
    return {
      id: rule.id, title, body, ...SOUND_FIELDS, ...expandable('Health', body),
      autoCancel: true, extra: { kind: 'checkup', checkup: rule.kind },
      schedule: { on: { month: rule.month, day: rule.day, hour: 9, minute: 0, second: 0 } },
    }
  }) })
}
