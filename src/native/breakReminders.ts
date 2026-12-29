import { registerPlugin } from '@capacitor/core'

export interface BreakSettings {
  sit: boolean
  eyes: boolean
  meal: boolean
  speak: boolean
  voiceReady: boolean
  from: number
  to: number
  applied: boolean
}

export interface MealChange {
  action: 'added' | 'removed' | 'updated'
  id: string
  at: number
}

interface BreakRemindersPlugin {
  settings(): Promise<BreakSettings>
  configure(settings: Omit<BreakSettings, 'applied' | 'voiceReady'> & {
    voiceClips?: { sit: { audio: string; ext: string }; meal: { audio: string; ext: string } }
  }): Promise<void>
  mealChanged(change: MealChange): Promise<{ scheduled: boolean }>
}

export const BreakReminders = registerPlugin<BreakRemindersPlugin>('BreakReminders')
