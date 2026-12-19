import { useEffect, useState } from 'react'
import { getPhoto, peekPhoto } from '../data/foodPhotos'

/** The picture of a meal as a data URL (the small one for lists, or the full one), or null while it is read or when the meal has none. */
export function usePhoto(id: string | undefined, size: 'thumb' | 'full' = 'thumb'): string | null {
  const [url, setUrl] = useState<string | null>(() => (id ? (peekPhoto(id)?.[size] ?? null) : null))
  useEffect(() => {
    if (!id) {
      setUrl(null)
      return
    }
    let live = true
    const hit = peekPhoto(id)
    if (hit) setUrl(hit[size])
    else void getPhoto(id).then((p) => live && setUrl(p ? p[size] : null))
    return () => {
      live = false
    }
  }, [id, size])
  return url
}
