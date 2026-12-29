import Dexie from 'dexie'

/**
 * Export and import of everything the Health half keeps on this phone: the settings and records in local storage (profile, goals, food, weight, body
 * scans, medicines, notes, saved records, memory, reminders, places and so on), the original documents, the meal photos and the saved Coach chats.
 * One JSON file, made and read here only. Never in it: the AI keys (they stay on the phone they were typed on) and what the app can make again
 * (the daily summary, the morning note, planned reminders). The file is not encrypted: it holds health data, so keep it somewhere private.
 */
export const HEALTH_BACKUP_APP = 'alifebook-health'
export const HEALTH_BACKUP_VERSION = 1

const PREFIX = 'h2ai.'
/** Secrets, and things that are made again when needed. */
const LEFT_OUT = [
  'h2ai.gemini.key',
  'h2ai.gateway.key',
  'h2ai.summary',
  'h2ai.morning.v1',
  'h2ai.morning.sent.v1',
  'h2ai.voicereminders.synced',
  'h2ai.voicereminders.recent',
  'h2ai.voicereminders.partial',
  'h2ai.heart.alert.last',
]

const DOCS_DB = 'h2ai-docs'
const DEXIE_STORES: { db: string; table: string }[] = [
  { db: 'health-food-photos', table: 'photos' },
  { db: 'health-chats', table: 'chats' },
]

export const isBackedUpKey = (k: string) => k.startsWith(PREFIX) && !LEFT_OUT.includes(k)

export interface HealthBackup {
  app: typeof HEALTH_BACKUP_APP
  version: number
  exportedAt: string
  local: Record<string, string>
  /** Original documents (prescriptions, lab reports): `data` is a data URL. */
  docs: { id: string; data: string }[]
  /** Dexie tables, as rows. A row's Blob (none today) would not survive JSON, so rows are stored as the app keeps them. */
  tables: Record<string, Record<string, unknown>[]>
}

export interface HealthBackupSummary { keys: number; docs: number; photos: number; chats: number; exportedAt: string }

export const summarize = (b: HealthBackup): HealthBackupSummary => ({
  keys: Object.keys(b.local).length,
  docs: b.docs.length,
  photos: b.tables['health-food-photos.photos']?.length ?? 0,
  chats: b.tables['health-chats.chats']?.length ?? 0,
  exportedAt: b.exportedAt,
})

// ---------- reading ----------

const toDataUrl = (blob: Blob) =>
  new Promise<string>((ok, bad) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = () => bad(r.error)
    r.readAsDataURL(blob)
  })

const openDocs = () =>
  new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open(DOCS_DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('files')
    r.onsuccess = () => ok(r.result)
    r.onerror = () => bad(r.error)
  })

async function readDocs(): Promise<{ id: string; data: string }[]> {
  try {
    const db = await openDocs()
    const store = db.transaction('files').objectStore('files')
    const keys = await new Promise<IDBValidKey[]>((ok, bad) => { const r = store.getAllKeys(); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error) })
    const out: { id: string; data: string }[] = []
    for (const k of keys) {
      const blob = await new Promise<Blob | undefined>((ok) => { const r = db.transaction('files').objectStore('files').get(k); r.onsuccess = () => ok(r.result as Blob | undefined); r.onerror = () => ok(undefined) })
      if (blob) out.push({ id: String(k), data: await toDataUrl(blob) })
    }
    db.close()
    return out
  } catch {
    return []
  }
}

async function readTable(dbName: string, table: string): Promise<Record<string, unknown>[]> {
  try {
    if (!(await Dexie.exists(dbName))) return []
    const db = new Dexie(dbName)
    await db.open()
    const rows = (await db.table(table).toArray()) as Record<string, unknown>[]
    db.close()
    return rows
  } catch {
    return []
  }
}

export async function buildHealthBackup(): Promise<HealthBackup> {
  const local: Record<string, string> = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      const v = k ? localStorage.getItem(k) : null
      if (k && v !== null && isBackedUpKey(k)) local[k] = v
    }
  } catch { /* storage blocked: the file just has no settings */ }
  const tables: HealthBackup['tables'] = {}
  for (const s of DEXIE_STORES) tables[`${s.db}.${s.table}`] = await readTable(s.db, s.table)
  return { app: HEALTH_BACKUP_APP, version: HEALTH_BACKUP_VERSION, exportedAt: new Date().toISOString(), local, docs: await readDocs(), tables }
}

export const healthBackupName = (d = new Date()) => `alifebook-health-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`

// ---------- checking a file ----------

export type ParsedHealth = { ok: true; backup: HealthBackup } | { ok: false; error: string }

export function parseHealthBackup(text: string): ParsedHealth {
  let o: unknown
  try { o = JSON.parse(text) } catch { return { ok: false, error: 'That file is not a Health backup.' } }
  const b = o as Partial<HealthBackup> | null
  if (!b || b.app !== HEALTH_BACKUP_APP) return { ok: false, error: 'That file is not a Health backup from this app.' }
  if (typeof b.version !== 'number' || b.version > HEALTH_BACKUP_VERSION) return { ok: false, error: 'That backup is from a newer version of the app. Update the app first.' }
  if (!b.local || typeof b.local !== 'object') return { ok: false, error: 'That backup has no data in it.' }
  const local: Record<string, string> = {}
  // Only this app's own keys, and only text, so a doctored file cannot write anything else.
  for (const [k, v] of Object.entries(b.local)) if (isBackedUpKey(k) && typeof v === 'string') local[k] = v
  const docs = (Array.isArray(b.docs) ? b.docs : []).filter((d) => typeof d?.id === 'string' && typeof d?.data === 'string' && d.data.startsWith('data:'))
  const tables: HealthBackup['tables'] = {}
  for (const s of DEXIE_STORES) {
    const rows = b.tables?.[`${s.db}.${s.table}`]
    tables[`${s.db}.${s.table}`] = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string')
  }
  return { ok: true, backup: { app: HEALTH_BACKUP_APP, version: b.version, exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : '', local, docs, tables } }
}

// ---------- putting it back ----------

/**
 * Adds what is in the file to what is here, keeping what is here where they clash: lists of things with an id are joined, a day-by-day log gets the
 * days it lacks, anything else stays as it is.
 */
export function mergeValue(here: string | null, file: string): string {
  if (here === null) return file
  try {
    const a = JSON.parse(here) as unknown
    const b = JSON.parse(file) as unknown
    if (Array.isArray(a) && Array.isArray(b)) {
      const hasId = (x: unknown): x is { id: unknown } => !!x && typeof x === 'object' && 'id' in x
      if (b.every(hasId) && a.every(hasId)) {
        const seen = new Set(a.map((x) => String(x.id)))
        return JSON.stringify([...a, ...b.filter((x) => !seen.has(String(x.id)))])
      }
      return here
    }
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) return JSON.stringify({ ...(b as object), ...(a as object) })
  } catch { /* not JSON: what is here stays */ }
  return here
}

export interface RestoreResult { keys: number; docs: number; rows: number }

export async function restoreHealthBackup(b: HealthBackup, mode: 'merge' | 'replace'): Promise<RestoreResult> {
  let keys = 0
  let docs = 0
  let rows = 0
  if (mode === 'replace') {
    const old: string[] = []
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && isBackedUpKey(k)) old.push(k) }
    old.forEach((k) => localStorage.removeItem(k))
  }
  for (const [k, v] of Object.entries(b.local)) {
    const next = mode === 'replace' ? v : mergeValue(localStorage.getItem(k), v)
    if (next !== localStorage.getItem(k)) { localStorage.setItem(k, next); keys++ }
  }
  // the original documents
  try {
    const db = await openDocs()
    if (mode === 'replace') await new Promise<void>((ok) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').clear(); tx.oncomplete = () => ok(); tx.onerror = () => ok() })
    for (const d of b.docs) {
      const exists = mode === 'merge' && (await new Promise<boolean>((ok) => { const r = db.transaction('files').objectStore('files').getKey(d.id); r.onsuccess = () => ok(r.result !== undefined); r.onerror = () => ok(false) }))
      if (exists) continue
      const blob = await (await fetch(d.data)).blob()
      await new Promise<void>((ok, bad) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(blob, d.id); tx.oncomplete = () => ok(); tx.onerror = () => bad(tx.error) })
      docs++
    }
    db.close()
  } catch { /* the details are back; an original that would not be written is just missing */ }
  for (const s of DEXIE_STORES) {
    const list = b.tables[`${s.db}.${s.table}`] ?? []
    if (!list.length && mode === 'merge') continue
    try {
      const db = new Dexie(s.db)
      db.version(1).stores({ [s.table]: s.table === 'photos' ? 'id, at' : 'id, updatedAt' })
      await db.open()
      const t = db.table(s.table)
      if (mode === 'replace') await t.clear()
      const have = mode === 'merge' ? new Set((await t.toCollection().primaryKeys()) as string[]) : new Set<string>()
      const fresh = list.filter((r) => !have.has(r.id as string))
      await t.bulkPut(fresh)
      rows += fresh.length
      db.close()
    } catch { /* that table could not be written; the rest is back */ }
  }
  return { keys, docs, rows }
}
