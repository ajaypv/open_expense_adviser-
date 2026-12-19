/**
 * The "next best step" buttons (connect, log a meal, add a medicine, add a note) and where each leads. The old app had every screen register
 * what it could do; here the body knows the sheets, so it can send each step straight to its sheet.
 */
import { registerAction, runAction } from '../../core/actions'
import type { ActionId } from '../../data/gaps'
import type { SheetId, SheetProps } from '../HealthUi'

type Open = (id: SheetId, props?: SheetProps) => void

/** Do what a next step asks. */
export function runBodyAction(id: ActionId, openSheet: Open) {
  if (id === 'log-meal') return openSheet('food')
  if (id === 'add-medicine') return openSheet('records', { editor: 'medicine' })
  if (id === 'add-note') return openSheet('records', { editor: 'note' })
  return runAction(id)
}

/** Lets code that only knows `runAction('add-medicine')` reach the records sheet. Safe to call more than once. */
export function registerRecordActions(openSheet: Open) {
  registerAction('add-medicine', () => openSheet('records', { editor: 'medicine' }))
  registerAction('add-note', () => openSheet('records', { editor: 'note' }))
}
