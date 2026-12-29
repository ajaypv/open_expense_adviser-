import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface PlayUpdateInfo {
  available: boolean
  /** The versionCode Play has. */
  versionCode?: number
  /** Days since the version on offer reached Play; -1 when Play does not say. */
  staleDays?: number
  /** 0 to 5, set by the release in Play Console. 4 and 5 are asked for as an immediate update. */
  priority?: number
  flexible?: boolean
  immediate?: boolean
  status?: PlayUpdateStatus
  inProgress?: boolean
  /** Set when Play could not answer (an app that did not come from Play, or an account that does not own it). */
  error?: string
}
export type PlayUpdateStatus = 'none' | 'pending' | 'downloading' | 'downloaded' | 'installing' | 'installed' | 'failed' | 'cancelled'
export interface PlayUpdateState { status: PlayUpdateStatus; downloaded?: number; total?: number }

interface PlayUpdatePlugin {
  check(): Promise<PlayUpdateInfo>
  start(options: { type: 'flexible' | 'immediate' }): Promise<{ result: 'accepted' | 'cancelled' | 'failed' | 'unavailable'; error?: string }>
  complete(): Promise<void>
  addListener(event: 'state', handler: (state: PlayUpdateState) => void): Promise<PluginListenerHandle>
}

/** Google Play in-app updates (PlayUpdatePlugin.kt). Works only in an install that came from Play. */
export const PlayUpdate = registerPlugin<PlayUpdatePlugin>('PlayUpdate')

/** A release marked high priority in Play Console is taken as an immediate update; anything else is a flexible one in the background. */
export const updateType = (i: PlayUpdateInfo): 'flexible' | 'immediate' => ((i.priority ?? 0) >= 4 && i.immediate ? 'immediate' : 'flexible')
