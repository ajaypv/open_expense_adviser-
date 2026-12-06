/**
 * The photos of meals, kept on this phone in their own small IndexedDB database (Dexie, as the chats are), so a meal keeps its picture after
 * the app is closed. Each photo is the small JPEG that was sent for the estimate (about 768 px) and a tiny copy of it for lists. A food entry
 * points at its photo by id. Nothing here is sent anywhere. In the demo (?demo) photos are kept in memory only.
 */
import Dexie from 'dexie'
import type { Table } from 'dexie'
import { DEMO } from '../core/util'

export interface StoredPhoto {
  id: string
  /** The picture as a data URL (JPEG). */
  full: string
  /** A small copy for lists, or the same picture when it could not be made smaller. */
  thumb: string
  at: number
}

class PhotoDb extends Dexie {
  photos!: Table<StoredPhoto, string>
  constructor() {
    super('health-food-photos')
    this.version(1).stores({ photos: 'id, at' })
  }
}

let db: PhotoDb | null = null
const open = () => (db ??= new PhotoDb())
/** What was read or saved this session, so a list does not read the database again for every row. */
const cache = new Map<string, StoredPhoto>()
const memory = new Map<string, StoredPhoto>()

export const newPhotoId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

const THUMB_SIDE = 160

/** A small JPEG of the picture. Where a canvas is not there (tests), or the picture does not load in a few seconds, the picture itself is used. */
export function makeThumb(dataUrl: string, side = THUMB_SIDE): Promise<string> {
  return new Promise((resolve) => {
    try {
      if (typeof document === 'undefined' || typeof Image === 'undefined' || /jsdom/i.test(navigator.userAgent)) return resolve(dataUrl)
      const img = new Image()
      const giveUp = setTimeout(() => resolve(dataUrl), 4000)
      img.onload = () => {
        clearTimeout(giveUp)
        try {
          const scale = Math.min(1, side / Math.max(img.width, img.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(img.width * scale))
          canvas.height = Math.max(1, Math.round(img.height * scale))
          const ctx = canvas.getContext('2d')
          if (!ctx) return resolve(dataUrl)
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          resolve(canvas.toDataURL('image/jpeg', 0.7) || dataUrl)
        } catch {
          resolve(dataUrl)
        }
      }
      img.onerror = () => {
        clearTimeout(giveUp)
        resolve(dataUrl)
      }
      img.src = dataUrl
    } catch {
      resolve(dataUrl)
    }
  })
}

/** Keeps a photo (a JPEG data URL). It can be shown straight away; the thumbnail and the database follow. */
export async function savePhoto(id: string, dataUrl: string): Promise<void> {
  const photo: StoredPhoto = { id, full: dataUrl, thumb: dataUrl, at: Date.now() }
  cache.set(id, photo)
  const thumb = await makeThumb(dataUrl)
  const done = { ...photo, thumb }
  cache.set(id, done)
  if (DEMO) {
    memory.set(id, done)
    return
  }
  try {
    await open().photos.put(done)
  } catch {
    /* storage full or blocked: the picture still shows this session */
  }
}

/** A photo by id, or null when there is none (it was deleted, or storage was cleared). */
export async function getPhoto(id: string): Promise<StoredPhoto | null> {
  const hit = cache.get(id)
  if (hit) return hit
  const found = DEMO ? memory.get(id) : await open().photos.get(id).catch(() => undefined)
  if (found) cache.set(id, found)
  return found ?? null
}

export async function deletePhoto(id: string): Promise<void> {
  cache.delete(id)
  memory.delete(id)
  if (!DEMO) await open().photos.delete(id).catch(() => {})
}

/**
 * Deletes the photos no meal points at (a meal was deleted). Only photos kept for longer than `olderThanMs` (an hour) are looked at, so a
 * meal that was just deleted can still be brought back with its photo by Undo.
 */
export async function prunePhotos(keep: Set<string>, olderThanMs = 3_600_000): Promise<number> {
  const cutoff = Date.now() - olderThanMs
  const ids = DEMO
    ? [...memory.values()].filter((p) => p.at < cutoff).map((p) => p.id)
    : ((await open().photos.where('at').below(cutoff).primaryKeys().catch(() => [])) as string[])
  const gone = ids.filter((id) => !keep.has(id))
  await Promise.all(gone.map((id) => deletePhoto(id)))
  return gone.length
}

/** For tests: forget what was read this session. */
export function forgetPhotoCache() {
  cache.clear()
}

export async function clearPhotos(): Promise<void> {
  cache.clear()
  memory.clear()
  if (!DEMO) await open().photos.clear()
}

/** A photo that is already in memory (saved or read this session), without waiting. */
export const peekPhoto = (id: string) => cache.get(id) ?? null
