import { db } from '../db/schema'
import { localDateString } from '../db/money'
import { markBackedUp } from './backupState'
import { backupToJson, saveToDownloads, shareOrDownload, type BackupData } from './exporters'

/** Everything as stored, each transaction in its own currency. */
export async function snapshot(): Promise<BackupData> {
  const [transactions, categories, budgets, accounts, recurring, goals, people, currency, rates] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.budgets.toArray(),
    db.accounts.toArray(),
    db.recurring.toArray(),
    db.goals.toArray(),
    db.people.toArray(),
    db.settings.get('currency'),
    db.settings.get('rates'),
  ])
  return {
    currency: typeof currency?.value === 'string' ? currency.value : 'INR',
    categories,
    transactions,
    budgets,
    accounts,
    recurring,
    goals,
    people,
    rates: (rates?.value ?? {}) as Record<string, number>,
  }
}

/**
 * Make a backup and either save it in the Downloads folder ("download") or hand it to the share sheet ("share"). The "last backup" date
 * only moves if the file was really saved or sent, not if the person closed the sheet.
 */
export async function backUpNow(how: 'download' | 'share' = 'download'): Promise<'saved' | 'shared' | 'cancelled'> {
  const name = `expenses-backup-${localDateString()}.json`
  const json = backupToJson(await snapshot())
  const result = how === 'download' ? await saveToDownloads(name, 'application/json', json) : await shareOrDownload(name, 'application/json', json)
  const outcome = result === 'downloaded' ? 'saved' : result
  if (outcome !== 'cancelled') await markBackedUp()
  return outcome
}
