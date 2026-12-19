// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearPhotos, deletePhoto, forgetPhotoCache, getPhoto, newPhotoId, peekPhoto, prunePhotos, savePhoto } from './foodPhotos'

const JPEG = 'data:image/jpeg;base64,QUJD'

beforeEach(async () => {
  await clearPhotos()
})

describe('meal photos kept on the phone', () => {
  it('keeps a photo, shows it at once, and still has it after the memory is forgotten', async () => {
    const id = newPhotoId()
    const saving = savePhoto(id, JPEG)
    expect(peekPhoto(id)?.full).toBe(JPEG) // before the database is done
    await saving
    forgetPhotoCache()
    expect(peekPhoto(id)).toBeNull()
    const read = await getPhoto(id)
    expect(read?.full).toBe(JPEG)
    expect(read?.thumb).toBeTruthy()
  })

  it('has nothing for an id that was never saved, or was deleted', async () => {
    expect(await getPhoto('nope')).toBeNull()
    const id = newPhotoId()
    await savePhoto(id, JPEG)
    await deletePhoto(id)
    forgetPhotoCache()
    expect(await getPhoto(id)).toBeNull()
  })

  it('cleans away old photos that no meal points at, and leaves recent ones and the ones in use', async () => {
    const used = newPhotoId()
    const old = newPhotoId()
    const fresh = newPhotoId()
    await savePhoto(used, JPEG)
    await savePhoto(old, JPEG)
    await savePhoto(fresh, JPEG)
    // age two of them past the hour
    const { default: Dexie } = await import('dexie')
    const db = new Dexie('health-food-photos')
    db.version(1).stores({ photos: 'id, at' })
    await db.table('photos').update(used, { at: Date.now() - 2 * 3_600_000 })
    await db.table('photos').update(old, { at: Date.now() - 2 * 3_600_000 })
    db.close()
    forgetPhotoCache()
    expect(await prunePhotos(new Set([used]))).toBe(1)
    expect(await getPhoto(old)).toBeNull()
    expect(await getPhoto(used)).not.toBeNull()
    expect(await getPhoto(fresh)).not.toBeNull()
  })
})
