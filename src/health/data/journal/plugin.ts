import { registerPlugin } from '@capacitor/core'
import { DEMO, EMPTY } from '../../core/util'
import { Health } from '../health'
import type { JournalKind, JournalPlugin } from './types'

export const Journal = registerPlugin<JournalPlugin>('Journal', {
  web: () => import('./web').then(({ JournalWeb }) => new JournalWeb(DEMO, EMPTY)),
})

/** Capgo remains the only permission launcher; native Journal only checks the grants. */
export async function requestJournalPermissions(kinds: JournalKind[] = ['activity', 'sleep', 'weight']) {
  await Health.requestAuthorization({
    read: [
      ...(kinds.includes('activity') ? ['steps', 'workouts', 'distance', 'totalCalories', 'heartRate'] as const : []),
      ...(kinds.includes('sleep') ? ['sleep'] as const : []),
      ...(kinds.includes('weight') ? ['weight'] as const : []),
    ],
    write: [],
  })
  return Journal.status()
}
