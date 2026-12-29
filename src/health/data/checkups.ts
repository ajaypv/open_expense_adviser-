import { DEMO } from '../core/util'

export type CheckupKind = 'blood' | 'dentist' | 'eye'
export type Checkup = { kind: CheckupKind; enabled: boolean; month: number; day: number; intervalMonths: 6 | 12 }
const KEY = 'h2ai.checkups.v1'
const APPLIED_KEY = 'h2ai.checkups.applied.v1'
const kinds: CheckupKind[] = ['blood', 'dentist', 'eye']
const defaults = (): Checkup[] => {
  const now = new Date()
  return kinds.map((kind) => ({ kind, enabled: false, month: now.getMonth() + 1, day: Math.min(now.getDate(), 28), intervalMonths: kind === 'dentist' ? 6 : 12 }))
}
let demo: Checkup[] | null = null
let demoApplied: string | null = null

export function validCheckup(item: Checkup): boolean {
  return kinds.includes(item.kind) && typeof item.enabled === 'boolean' &&
    Number.isInteger(item.month) && item.month >= 1 && item.month <= 12 &&
    Number.isInteger(item.day) && item.day >= 1 && item.day <= 28 &&
    (item.intervalMonths === 6 || item.intervalMonths === 12)
}

export function checkups(): Checkup[] {
  const raw: unknown = DEMO ? demo : JSON.parse(localStorage.getItem(KEY) ?? 'null')
  if (raw === null) return defaults()
  if (!Array.isArray(raw) || raw.length !== kinds.length || !raw.every((item) => item && validCheckup(item)) ||
      new Set(raw.map((item) => item.kind)).size !== kinds.length) throw new Error('Check-up settings are invalid.')
  return kinds.map((kind) => ({ ...raw.find((item) => item.kind === kind) }))
}

export function saveCheckups(items: Checkup[]) {
  if (items.length !== kinds.length || !items.every(validCheckup) || new Set(items.map((item) => item.kind)).size !== kinds.length) {
    throw new Error('Check-up settings are invalid.')
  }
  if (DEMO) demo = items.map((item) => ({ ...item }))
  else localStorage.setItem(KEY, JSON.stringify(items))
}

export function checkupsApplied(items: Checkup[]) {
  const saved = DEMO ? demoApplied : localStorage.getItem(APPLIED_KEY)
  return saved === JSON.stringify(items)
}

export function markCheckupsApplied(items: Checkup[]) {
  if (DEMO) demoApplied = JSON.stringify(items)
  else localStorage.setItem(APPLIED_KEY, JSON.stringify(items))
}

export function invalidateCheckupsApplied() {
  if (DEMO) demoApplied = null
  else localStorage.removeItem(APPLIED_KEY)
}

export const CHECKUP_NAMES: Record<CheckupKind, string> = { blood: 'Blood test', dentist: 'Dental check-up', eye: 'Eye exam' }
export const CHECKUP_IDS = kinds.flatMap((_, index) => [4_100_000 + index * 2, 4_100_001 + index * 2])

/** Separate annual calendar rules provide true six-month repetition, not fixed 180-day intervals. */
export function checkupRules(items: Checkup[]) {
  return items.flatMap((item) => {
    if (!validCheckup(item)) throw new Error('Check-up settings are invalid.')
    if (!item.enabled) return []
    const baseId = CHECKUP_IDS[kinds.indexOf(item.kind) * 2]
    return Array.from({ length: item.intervalMonths === 6 ? 2 : 1 }, (_, index) => ({
      id: baseId + index,
      kind: item.kind,
      month: (item.month - 1 + index * 6) % 12,
      day: item.day,
    }))
  })
}
