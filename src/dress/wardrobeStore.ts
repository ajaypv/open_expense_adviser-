export type StoredCategory = 'top' | 'bottom' | 'shoe' | 'dress'

export interface CustomGarment {
  id: string
  name: string
  category: StoredCategory
  src: string
  color?: string
  weather?: string
  createdAt: number
}

const DB_NAME = 'alifebook.wardrobe.v1'
const DB_VERSION = 1
const STORE_GARMENTS = 'garments'
const STORE_META = 'meta'
const STORE_TRYON = 'tryon_cache'
const BODY_PHOTO_KEY = 'body_photo'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_GARMENTS)) {
        db.createObjectStore(STORE_GARMENTS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META)
      }
      if (!db.objectStoreNames.contains(STORE_TRYON)) {
        db.createObjectStore(STORE_TRYON)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function listCustomGarments(): Promise<CustomGarment[]> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GARMENTS, 'readonly')
    const req = tx.objectStore(STORE_GARMENTS).getAll()
    req.onsuccess = () => {
      const rows = (req.result as CustomGarment[]) ?? []
      rows.sort((a, b) => b.createdAt - a.createdAt)
      resolve(rows)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function saveCustomGarment(item: CustomGarment): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GARMENTS, 'readwrite')
    tx.objectStore(STORE_GARMENTS).put(item)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function deleteCustomGarment(id: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GARMENTS, 'readwrite')
    tx.objectStore(STORE_GARMENTS).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function getBodyPhoto(): Promise<string | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly')
    const req = tx.objectStore(STORE_META).get(BODY_PHOTO_KEY)
    req.onsuccess = () => resolve((req.result as string) ?? null)
    req.onerror = () => reject(req.error)
  })
}

export async function saveBodyPhoto(dataUrl: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite')
    tx.objectStore(STORE_META).put(dataUrl, BODY_PHOTO_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function clearBodyPhoto(): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_TRYON], 'readwrite')
    tx.objectStore(STORE_META).delete(BODY_PHOTO_KEY)
    tx.objectStore(STORE_TRYON).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export function tryOnCacheKey(topId: string, bottomId: string, shoeId: string, isDress: boolean): string {
  return isDress ? `dress_${topId}_${shoeId}` : `outfit_${topId}_${bottomId}_${shoeId}`
}

export async function getCachedTryOn(key: string): Promise<string | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRYON, 'readonly')
    const req = tx.objectStore(STORE_TRYON).get(key)
    req.onsuccess = () => resolve((req.result as string) ?? null)
    req.onerror = () => reject(req.error)
  })
}

export async function saveCachedTryOn(key: string, dataUrl: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRYON, 'readwrite')
    tx.objectStore(STORE_TRYON).put(dataUrl, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export interface WardrobeFlags {
  laundryIds: string[]
  hiddenIds: string[]
}

const FLAGS_KEY = 'wardrobe_flags'

export async function getWardrobeFlags(): Promise<WardrobeFlags> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly')
    const req = tx.objectStore(STORE_META).get(FLAGS_KEY)
    req.onsuccess = () => {
      const val = req.result as Partial<WardrobeFlags> | undefined
      resolve({
        laundryIds: Array.isArray(val?.laundryIds) ? val.laundryIds : [],
        hiddenIds: Array.isArray(val?.hiddenIds) ? val.hiddenIds : [],
      })
    }
    req.onerror = () => reject(req.error)
  })
}

export async function saveWardrobeFlags(flags: WardrobeFlags): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite')
    tx.objectStore(STORE_META).put(flags, FLAGS_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
