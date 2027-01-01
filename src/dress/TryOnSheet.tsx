import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Image as ImageIcon, Loader2, RefreshCw, Sparkles, Trash2, X } from 'lucide-react'
import { hasGeminiKey, tryOnOutfitWithGemini } from './dressGemini'
import { fileToDataUrl, removeSolidBackground } from './imageCutout'
import {
  clearBodyPhoto,
  getBodyPhoto,
  getCachedTryOn,
  saveBodyPhoto,
  saveCachedTryOn,
  tryOnCacheKey,
} from './wardrobeStore'

interface TryOnGarmentInput {
  id: string
  name: string
  src: string
}

interface TryOnSheetProps {
  open: boolean
  onClose: () => void
  top: TryOnGarmentInput
  bottom: TryOnGarmentInput
  shoe: TryOnGarmentInput
  isDress: boolean
}

export function TryOnSheet({ open, onClose, top, bottom, shoe, isDress }: TryOnSheetProps) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const [bodyPhoto, setBodyPhoto] = useState<string | null>(null)
  const [rendered, setRendered] = useState<string | null>(null)
  const [loadingPhoto, setLoadingPhoto] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const geminiReady = hasGeminiKey()
  const cacheKey = tryOnCacheKey(top.id, bottom.id, shoe.id, isDress)

  useEffect(() => {
    if (!open) return
    let active = true
    setError(null)
    setLoadingPhoto(true)
    void Promise.all([getBodyPhoto(), getCachedTryOn(cacheKey)])
      .then(([photo, cached]) => {
        if (!active) return
        setBodyPhoto(photo)
        setRendered(cached)
      })
      .finally(() => {
        if (active) setLoadingPhoto(false)
      })
    return () => {
      active = false
    }
  }, [open, cacheKey])

  const handleSetBodyPhoto = async (file: File) => {
    setError(null)
    setLoadingPhoto(true)
    try {
      const raw = await fileToDataUrl(file, 960)
      const cleaned = await removeSolidBackground(raw, 28).catch(() => raw)
      await saveBodyPhoto(cleaned)
      setBodyPhoto(cleaned)
      setRendered(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save body photo.')
    } finally {
      setLoadingPhoto(false)
    }
  }

  const handleDeletePhoto = async () => {
    await clearBodyPhoto()
    setBodyPhoto(null)
    setRendered(null)
  }

  const runTryOn = async () => {
    if (!bodyPhoto || generating) return
    setError(null)
    if (!geminiReady) {
      setError('Add your Gemini API key in Health → Settings to generate photorealistic virtual try-on renders.')
      return
    }
    setGenerating(true)
    try {
      const garments = isDress
        ? [
            { label: top.name, src: top.src },
            { label: shoe.name, src: shoe.src },
          ]
        : [
            { label: top.name, src: top.src },
            { label: bottom.name, src: bottom.src },
            { label: shoe.name, src: shoe.src },
          ]
      const result = await tryOnOutfitWithGemini(bodyPhoto, garments)
      if (!result) {
        setError('Could not render try-on with your current Gemini key/model. Your body photo stays saved privately on this device.')
        return
      }
      await saveCachedTryOn(cacheKey, result)
      setRendered(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Virtual try-on failed.')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close try-on sheet"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]"
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Try on me"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg rounded-t-[28px] bg-[#FAF9F6] text-[#161616] shadow-[0_-12px_40px_rgba(0,0,0,0.18)] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-black/15" />

            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  Try on me
                </h2>
                <p className="text-[12px] text-[#7A7772]">
                  Private on-device body profile · Cached per outfit combo
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-black/5 flex items-center justify-center hover:bg-black/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void handleSetBodyPhoto(f)
              }}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void handleSetBodyPhoto(f)
              }}
            />

            {error && (
              <div className="mb-3 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[12.5px] text-rose-700">
                {error}
              </div>
            )}

            {loadingPhoto ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : !bodyPhoto ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#F0EDE7] p-4 text-[13px] text-[#55534E]">
                  Add one front-facing full-body photo in neutral lighting. It is stored privately in your browser/app and can be deleted in one tap.
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => cameraRef.current?.click()}
                    className="h-12 rounded-2xl bg-[#161616] text-white text-[13.5px] font-medium flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    Take photo
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="h-12 rounded-2xl bg-white border border-black/10 text-[13.5px] font-medium flex items-center justify-center gap-2"
                  >
                    <ImageIcon className="w-4 h-4" />
                    Upload
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative flex h-72 w-full items-center justify-center overflow-hidden rounded-2xl bg-[#F0EDE7]">
                  <img
                    src={rendered ?? bodyPhoto}
                    alt={rendered ? 'Virtual try-on result' : 'Saved body photo'}
                    className="max-h-full max-w-full object-contain"
                  />
                  {generating && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F5F3EF]/75 backdrop-blur-[2px]">
                      <Loader2 className="w-7 h-7 animate-spin text-[#161616]" />
                      <span className="text-[12.5px] font-medium">Draping outfit with Gemini…</span>
                    </div>
                  )}
                  {rendered && !generating && (
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-[#161616]/85 px-2.5 py-1 text-[10.5px] font-medium text-white">
                      Cached look
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleDeletePhoto}
                    aria-label="Delete body photo"
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1.5 text-[11px] font-medium text-rose-600 shadow-sm hover:bg-white"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                </div>

                {/* Selected garment chips */}
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-white border border-black/10 px-2.5 py-1 text-[11.5px] text-[#55534E]">
                    {top.name}
                  </span>
                  {!isDress && (
                    <span className="rounded-full bg-white border border-black/10 px-2.5 py-1 text-[11.5px] text-[#55534E]">
                      {bottom.name}
                    </span>
                  )}
                  <span className="rounded-full bg-white border border-black/10 px-2.5 py-1 text-[11.5px] text-[#55534E]">
                    {shoe.name}
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="h-11 px-4 rounded-full bg-black/5 text-[13px] font-medium"
                  >
                    Change photo
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={runTryOn}
                    className="flex-1 h-11 rounded-full bg-[#161616] text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {rendered ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                    {rendered ? 'Re-render look' : 'Render try-on'}
                  </button>
                </div>
              </div>
            )}
          </motion.section>
        </>
      )}
    </AnimatePresence>
  )
}
