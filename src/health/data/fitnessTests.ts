import { DEMO } from '../core/util'

export type FitnessKind = 'pushups' | 'sitRise' | 'balance' | 'grip'
export type FitnessEntry = { id: string; kind: FitnessKind; value: number; at: number }
export const FITNESS_TESTS: Record<FitnessKind, { label: string; unit: string; max: number; whole?: boolean }> = {
  pushups: { label: 'Push-ups', unit: 'repetitions', max: 1000, whole: true },
  sitRise: { label: 'Sit-and-rise', unit: 'points out of 10', max: 10 },
  balance: { label: 'One-leg balance', unit: 'seconds', max: 600 },
  grip: { label: 'Grip strength', unit: 'kg', max: 200 },
}
const KEY = 'h2ai.fitness-tests.v1'
let demo: FitnessEntry[] = []

const isKind = (kind: unknown): kind is FitnessKind => typeof kind === 'string' && Object.hasOwn(FITNESS_TESTS, kind)
export function validFitnessValue(kind: FitnessKind, value: number) {
  const test = FITNESS_TESTS[kind]
  return Number.isFinite(value) && value >= 0 && value <= test.max && (!test.whole || Number.isInteger(value))
}
function validEntry(value: FitnessEntry) {
  return typeof value.id === 'string' && !!value.id && isKind(value.kind) && validFitnessValue(value.kind, value.value) && Number.isFinite(value.at)
}
export function fitnessEntries(): FitnessEntry[] {
  const raw: unknown = DEMO ? demo : JSON.parse(localStorage.getItem(KEY) ?? '[]')
  if (!Array.isArray(raw) || !raw.every((entry) => entry && validEntry(entry))) throw new Error('Fitness history is invalid.')
  return [...raw].sort((a, b) => b.at - a.at)
}
function save(entries: FitnessEntry[]) {
  if (DEMO) demo = entries
  else localStorage.setItem(KEY, JSON.stringify(entries))
}
export function addFitnessEntry(kind: FitnessKind, value: number, at = Date.now()) {
  if (!validFitnessValue(kind, value) || !Number.isFinite(at)) throw new RangeError('Check the result and try again.')
  const entries = fitnessEntries()
  if (entries.length >= 1000) throw new Error('Fitness history is full. Delete an old result first.')
  save([{ id: `${at}-${Math.random().toString(36).slice(2, 10)}`, kind, value, at }, ...entries])
}
export function removeFitnessEntry(id: string) {
  const entries = fitnessEntries()
  if (!entries.some((entry) => entry.id === id)) throw new Error('This result is no longer available.')
  save(entries.filter((entry) => entry.id !== id))
}
