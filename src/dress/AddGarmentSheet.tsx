import React, { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Check, Copy, Image as ImageIcon, Loader2, Scissors, Sparkles, X } from 'lucide-react'
import {
  analyzeGarmentWithGemini,
  generateGarmentFromText,
  hasGeminiKey,
  normalizeGarmentToFlatLay,
} from './dressGemini'
import { fileToDataUrl, removeSolidBackground } from './imageCutout'
import type { CustomGarment, StoredCategory } from './wardrobeStore'

interface AddGarmentSheetProps {
  open: boolean
  onClose: () => void
  onSave: (item: CustomGarment) => Promise<void>
}

const CATEGORIES: Array<{ id: StoredCategory; label: string }> = [
  { id: 'top', label: 'Top' },
  { id: 'dress', label: 'Dress' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'shoe', label: 'Shoes' },
]

const STUDIO_CLEANUP_PROMPT =
  'Re-render the exact garment from my attached photo straight-on as a clean ghost-mannequin studio flat-lay, wrinkle-free, neatly shaped, centered with generous margins, on a pure solid #FFFFFF white background with soft even studio lighting. Remove hangers, beds, hands, and clutter. Preserve the exact color, fabric texture, and details. No model, no text, no props.'

export function AddGarmentSheet({ open, onClose, onSave }: AddGarmentSheetProps) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<'pick' | 'describe' | 'preview'>('pick')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [rawUrl, setRawUrl] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<StoredCategory>('top')
  const [color, setColor] = useState('')
  const [weather, setWeather] = useState('All-season')
  const [description, setDescription] = useState('')
  const [bgRemoved, setBgRemoved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copiedKey, setCopiedKey] = useState<'photo' | 'text' | null>(null)

  const copyPrompt = async (text: string, which: 'photo' | 'text') => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopiedKey(which)
    window.setTimeout(() => setCopiedKey((c) => (c === which ? null : c)), 2000)
  }

  const buildDescribePrompt = () => {
    const label = category === 'shoe' ? 'pair of shoes' : category === 'bottom' ? 'trousers or bottoms' : category
    const subject = description.trim() || '[describe color, fabric, cut & details]'
    return `Create a photorealistic e-commerce studio flat-lay of a single ${label}: "${subject}". Straight-on front view, ghost-mannequin shape, wrinkle-free, centered with generous margins, on a pure solid #FFFFFF white background with soft even studio lighting. No model, no text, no props.`
  }

  const geminiReady = hasGeminiKey()

  const reset = () => {
    setStep('pick')
    setBusy(null)
    setError(null)
    setRawUrl(null)
    setPreviewUrl(null)
    setName('')
    setCategory('top')
    setColor('')
    setWeather('All-season')
    setDescription('')
    setBgRemoved(false)
    setSaving(false)
  }

  const handleClose = () => {
    if (busy || saving) return
    reset()
    onClose()
  }

  const processFile = async (file: File) => {
    setError(null)
    setBusy('Reading photo…')
    try {
      const dataUrl = await fileToDataUrl(file, 960)
      setRawUrl(dataUrl)
      let currentUrl = dataUrl

      if (geminiReady) {
        setBusy('Analyzing garment with Gemini…')
        const [tag, flatLay] = await Promise.all([
          analyzeGarmentWithGemini(dataUrl),
          normalizeGarmentToFlatLay(dataUrl),
        ])
        if (tag) {
          setName(tag.name)
          setCategory(tag.category)
          setColor(tag.color)
          setWeather(tag.weather)
        }
        if (flatLay) {
          currentUrl = flatLay
        }
      }

      setBusy('Removing background…')
      const cutout = await removeSolidBackground(currentUrl, 34)
      setPreviewUrl(cutout)
      setBgRemoved(true)
      if (!name && !geminiReady) {
        setName('New piece')
      }
      setStep('preview')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not process this photo.')
    } finally {
      setBusy(null)
    }
  }

  const handleDescribeGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim()) return
    setError(null)
    if (!geminiReady) {
      setError('Add your Gemini API key in Health → Settings to generate wish-list items from text.')
      return
    }
    setBusy('Generating studio flat-lay…')
    try {
      const generated = await generateGarmentFromText(description.trim(), category)
      if (!generated) {
        setError('Gemini image generation was unavailable for this key/model. Try uploading a photo instead.')
        return
      }
      setRawUrl(generated)
      setBusy('Removing background…')
      const cutout = await removeSolidBackground(generated, 30)
      setPreviewUrl(cutout)
      setBgRemoved(true)
      setName(description.trim().slice(0, 34))
      setStep('preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate item.')
    } finally {
      setBusy(null)
    }
  }

  const toggleCutout = async () => {
    if (!rawUrl || busy) return
    if (bgRemoved) {
      setPreviewUrl(rawUrl)
      setBgRemoved(false)
    } else {
      setBusy('Removing background…')
      try {
        setPreviewUrl(await removeSolidBackground(rawUrl, 34))
        setBgRemoved(true)
      } finally {
        setBusy(null)
      }
    }
  }

  const handleSave = async () => {
    if (!previewUrl || saving) return
    setSaving(true)
    try {
      const item: CustomGarment = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || `My ${category}`,
        category,
        src: previewUrl,
        color: color || undefined,
        weather: weather || undefined,
        createdAt: Date.now(),
      }
      await onSave(item)
      reset()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save to closet.')
      setSaving(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close add garment sheet"
            onClick={handleClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]"
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Add to Closet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg rounded-t-[28px] bg-[#FAF9F6] text-[#161616] shadow-[0_-12px_40px_rgba(0,0,0,0.18)] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-black/15" />

            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Add to closet</h2>
                <p className="text-[12px] text-[#7A7772]">
                  {geminiReady
                    ? 'Gemini auto-tags & cleans up photos into studio flat-lays'
                    : 'Instant on-device cutout · Add a Gemini key for studio cleanup'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={handleClose}
                className="w-8 h-8 rounded-full bg-black/5 flex items-center justify-center hover:bg-black/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void processFile(f)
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
                if (f) void processFile(f)
              }}
            />

            {error && (
              <div className="mb-3 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[12.5px] text-rose-700">
                {error}
              </div>
            )}

            {busy ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#161616]" />
                <p className="text-[13.5px] font-medium">{busy}</p>
              </div>
            ) : step === 'pick' ? (
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                  className="flex items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-[0_1px_6px_rgba(0,0,0,0.06)] hover:bg-neutral-50 transition-colors"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#161616] text-white flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold">Take photo</div>
                    <div className="text-[12px] text-[#7A7772]">Snap a dress, top, trousers, or shoes</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => galleryRef.current?.click()}
                  className="flex items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-[0_1px_6px_rgba(0,0,0,0.06)] hover:bg-neutral-50 transition-colors"
                >
                  <span className="w-10 h-10 rounded-xl bg-black/5 text-[#161616] flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold">Upload from gallery</div>
                    <div className="text-[12px] text-[#7A7772]">Use an existing product shot or photo</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setStep('describe')}
                  className="flex items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-[0_1px_6px_rgba(0,0,0,0.06)] hover:bg-neutral-50 transition-colors"
                >
                  <span className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold">Describe an item</div>
                    <div className="text-[12px] text-[#7A7772]">Generate a wish-list piece with Gemini</div>
                  </div>
                </button>

                <div className="mt-1 rounded-2xl bg-[#F0EDE7] p-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11.5px] font-semibold text-[#55534E]">
                      Studio prompt for direct upload
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyPrompt(STUDIO_CLEANUP_PROMPT, 'photo')}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#161616] shadow-sm hover:bg-neutral-50"
                    >
                      {copiedKey === 'photo' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] leading-[1.4] text-[#6A6761] select-text">
                    {STUDIO_CLEANUP_PROMPT}
                  </p>
                </div>
              </div>
            ) : step === 'describe' ? (
              <form onSubmit={handleDescribeGenerate} className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                        category === c.id
                          ? 'bg-[#161616] text-white'
                          : 'bg-white text-[#55534E] border border-black/10'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="e.g. Emerald satin midi slip dress with thin straps"
                  className="w-full rounded-2xl bg-white border border-black/10 p-3 text-[13.5px] focus:outline-none focus:border-black/40"
                />
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F0EDE7] px-3 py-2">
                  <span className="text-[11.5px] text-[#55534E]">
                    No API key? Copy this prompt & upload the image back.
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyPrompt(buildDescribePrompt(), 'text')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#161616] shadow-sm hover:bg-neutral-50"
                  >
                    {copiedKey === 'text' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('pick')}
                    className="h-11 px-4 rounded-full bg-black/5 text-[13.5px] font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={!description.trim()}
                    className="flex-1 h-11 rounded-full bg-[#161616] text-white text-[13.5px] font-medium disabled:opacity-40"
                  >
                    Generate piece
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3.5">
                <div className="relative flex h-52 w-full items-center justify-center rounded-2xl bg-[#F0EDE7] p-4">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={name || 'Preview'}
                      className="max-h-full max-w-full object-contain garment-shadow"
                    />
                  )}
                  <button
                    type="button"
                    onClick={toggleCutout}
                    className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[11.5px] font-medium shadow-sm hover:bg-white"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    {bgRemoved ? 'Original' : 'Cutout BG'}
                  </button>
                  {weather && (
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#55534E]">
                      {weather}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-[#7A7772] mb-1">Item name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Floral wrap dress"
                    className="w-full h-10 rounded-xl bg-white border border-black/10 px-3 text-[13.5px] focus:outline-none focus:border-black/40"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-[#7A7772] mb-1.5">Category</label>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                          category === c.id
                            ? 'bg-[#161616] text-white'
                            : 'bg-white text-[#55534E] border border-black/10'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep('pick')}
                    className="h-11 px-4 rounded-full bg-black/5 text-[13.5px] font-medium"
                  >
                    Retake
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="flex-1 h-11 rounded-full bg-[#161616] text-white text-[13.5px] font-medium disabled:opacity-50"
                  >
                    {saving ? 'Adding…' : 'Add to Closet'}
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
