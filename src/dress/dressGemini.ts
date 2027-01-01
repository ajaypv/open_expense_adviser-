import { apiKey, GEMINI_MODELS } from '../health/data/gemini'
import { splitDataUrl } from './imageCutout'
import type { StoredCategory } from './wardrobeStore'

const BASE = 'https://generativelanguage.googleapis.com/v1beta'
const IMAGE_MODELS = ['gemini-2.5-flash-image-preview', 'gemini-2.0-flash-exp-image-generation']

export interface GarmentTag {
  name: string
  category: StoredCategory
  color: string
  weather: string
}

export function hasGeminiKey(): boolean {
  return Boolean(apiKey.get())
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim()
  const match = cleaned.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    return JSON.parse(match[0]) as Record<string, unknown>
  } catch {
    return null
  }
}

export async function analyzeGarmentWithGemini(imageDataUrl: string): Promise<GarmentTag | null> {
  const key = apiKey.get()
  if (!key) return null
  const { mimeType, data } = splitDataUrl(imageDataUrl)
  const prompt =
    'Identify the main clothing item in this photo. Reply ONLY with a compact JSON object with keys: ' +
    'name (short 2-4 word title, e.g. "Navy Linen Shirt"), ' +
    'category (strictly one of: "top", "bottom", "shoe", "dress"), ' +
    'color (single color word), ' +
    'weather (short tag like "All-season", "Warm", "Cool", "Rain-friendly").'

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType, data } }] }],
          generationConfig: { temperature: 0.2 },
        }),
      })
      if (!res.ok) continue
      const json = await res.json()
      const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
      const parsed = parseJsonObject(text)
      if (!parsed) continue
      const cat = String(parsed.category ?? 'top').toLowerCase()
      const category: StoredCategory =
        cat === 'bottom' || cat === 'shoe' || cat === 'dress' ? cat : 'top'
      return {
        name: String(parsed.name ?? 'New piece').slice(0, 40),
        category,
        color: String(parsed.color ?? ''),
        weather: String(parsed.weather ?? 'All-season'),
      }
    } catch {
      continue
    }
  }
  return null
}

function extractInlineImage(json: unknown): string | null {
  const parts = (json as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }> })
    ?.candidates?.[0]?.content?.parts ?? []
  for (const p of parts) {
    if (p.inlineData?.data) {
      return `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`
    }
  }
  return null
}

export async function normalizeGarmentToFlatLay(imageDataUrl: string): Promise<string | null> {
  const key = apiKey.get()
  if (!key) return null
  const { mimeType, data } = splitDataUrl(imageDataUrl)
  const prompt =
    'Re-render the exact garment from this photo straight-on as a clean ghost-mannequin studio flat-lay, ' +
    'wrinkle-free, neatly shaped, centered with generous margins, on a pure solid #FFFFFF white background ' +
    'with soft even studio lighting. Remove hangers, beds, hands, and clutter. Preserve the exact color, fabric texture, and details.'

  for (const model of IMAGE_MODELS) {
    try {
      const res = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType, data } }] }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
        }),
      })
      if (!res.ok) continue
      const img = extractInlineImage(await res.json())
      if (img) return img
    } catch {
      continue
    }
  }
  return null
}

export async function generateGarmentFromText(
  description: string,
  category: StoredCategory
): Promise<string | null> {
  const key = apiKey.get()
  if (!key) return null
  const label = category === 'shoe' ? 'pair of shoes' : category === 'bottom' ? 'trousers or bottoms' : category
  const prompt =
    `Create a photorealistic e-commerce studio flat-lay of a single ${label}: "${description}". ` +
    'Straight-on front view, ghost-mannequin shape, wrinkle-free, centered with generous padding, ' +
    'on a pure solid #FFFFFF white background with soft even studio lighting. No model, no text, no props.'

  for (const model of IMAGE_MODELS) {
    try {
      const res = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
        }),
      })
      if (!res.ok) continue
      const img = extractInlineImage(await res.json())
      if (img) return img
    } catch {
      continue
    }
  }
  return null
}

export async function tryOnOutfitWithGemini(
  userPhotoUrl: string,
  garments: Array<{ label: string; src: string }>
): Promise<string | null> {
  const key = apiKey.get()
  if (!key) return null
  const userImg = splitDataUrl(userPhotoUrl)
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    {
      text:
        'Virtual try-on: Dress the person in the FIRST image wearing all of the following garments shown in the subsequent images. ' +
        'Preserve the person\'s exact face, hair, skin tone, body proportions, and natural pose. ' +
        'Drape the garments realistically with natural fabric folds, seams, shadows, and matching lighting. ' +
        'Output a clean full-body studio portrait on a soft off-white #F5F3EF background. Garments: ' +
        garments.map((g) => g.label).join(', ') + '.',
    },
    { inlineData: userImg },
  ]
  for (const g of garments) {
    parts.push({ inlineData: splitDataUrl(g.src) })
  }

  for (const model of IMAGE_MODELS) {
    try {
      const res = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
        }),
      })
      if (!res.ok) continue
      const img = extractInlineImage(await res.json())
      if (img) return img
    } catch {
      continue
    }
  }
  return null
}
