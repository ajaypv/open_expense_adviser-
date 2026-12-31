/**
 * 100% local (on-device, zero-cloud) CBC PDF parser & storage.
 * Uses `pdfjs-dist` with a locally bundled worker to extract text from diagnostic PDFs
 * (e.g. Wellcheck Diagnostics, Thyrocare, Lal PathLabs, Apollo) and normalizes Indian lab units
 * (`gm%` -> `g/dL`, `million/cmm` -> `M/µL`, `lakhs/ul` -> `Lakhs/µL`, strips leading zeros & `*` flags).
 */
import * as pdfjsLib from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc

export type CbcMarkerId =
  | 'hb'
  | 'pcv'
  | 'rbc'
  | 'mcv'
  | 'mch'
  | 'mchc'
  | 'wbc'
  | 'plt'
  | 'neut'
  | 'lymph'
  | 'eos'
  | 'mono'
  | 'baso'

export interface ParsedCbcMarker {
  id: CbcMarkerId
  value: number
  unit: string
  lo?: number
  hi?: number
  flagged: boolean
  rawUnit?: string
}

export interface ParsedCbcReport {
  id: string
  parsedAt: number
  fileName: string
  reportDate?: string
  reportNo?: string
  labName?: string
  patientName?: string
  sex?: 'male' | 'female'
  markers: Partial<Record<CbcMarkerId, ParsedCbcMarker>>
  markerCount: number
  rawText: string
}

interface MarkerSpec {
  id: CbcMarkerId
  pattern: RegExp
  unit: string
  rawUnitAlias?: (raw: string) => string | undefined
}

const SPECS: MarkerSpec[] = [
  {
    id: 'hb',
    pattern: /\b(?:hemoglobin|haemoglobin|hgb|hb)\b[^\d\n]{0,20}(\d+(?:\.\d+)?)\s*(\*)?\s*(gm%|g\/dl|g\/dL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'g/dL',
    rawUnitAlias: (r) => (/gm%/i.test(r) ? 'Normalized from gm%' : undefined),
  },
  {
    id: 'wbc',
    pattern: /\b(?:total\s*wbc\s*count|wbc\s*count|total\s*leucocyte\s*count|tlc|wbc)\b[^\d\n]{0,20}([\d,]+(?:\.\d+)?)\s*(\*)?\s*(cells\/u?l|\/u?l|\/cmm|\/cumm)?(?:\s+([\d,]+)\s*[-–]\s*([\d,]+))?/i,
    unit: 'cells/µL',
  },
  {
    id: 'neut',
    pattern: /\bneutrophils?\b[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
  },
  {
    id: 'lymph',
    pattern: /\blymphocytes?\b[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
  },
  {
    id: 'eos',
    pattern: /\beosinophils?\b[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
  },
  {
    id: 'mono',
    pattern: /\bmonocytes?\b[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
  },
  {
    id: 'baso',
    pattern: /\bbasophils?\b[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
  },
  {
    id: 'rbc',
    pattern: /\brbc\s*count\b[^\d\n]{0,18}(\d+(?:\.\d+)?)\s*(\*)?\s*(million\/cmm|mill\/cmm|m\/u?l|10\^6\/u?l)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'M/µL',
    rawUnitAlias: (r) => (/cmm/i.test(r) ? 'million/cmm' : undefined),
  },
  {
    id: 'plt',
    pattern: /\bplatelet\s*count\b[^\d\n]{0,18}(\d+(?:\.\d+)?)\s*(\*)?\s*(lakhs\/u?l|lakh\/u?l|lac\/u?l|\/u?l)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'Lakhs/µL',
  },
  {
    id: 'pcv',
    pattern: /\b(?:p\.?c\.?v\.?|hematocrit|haematocrit)\b[^\d]{0,24}(\d+(?:\.\d+)?)\s*(\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
  },
  {
    id: 'mcv',
    pattern: /\b(?:mean\s*corpuscular\s*volume|m\.?c\.?v\.?)\b[^\d]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(fl|fL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'fL',
  },
  {
    id: 'mchc',
    // Must be checked cleanly so it doesn't collide with MCH
    pattern: /\b(?:mean\s*corpuscular\s*ha?emoglobin\s*concentration|m\.?c\.?h\.?c\.?)\b[^\d]{0,20}(\d+(?:\.\d+)?)\s*(\*)?\s*(g\/dl|gm%|%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'g/dL',
  },
  {
    id: 'mch',
    pattern: /\b(?:mean\s*corpuscular\s*ha?emoglobin|m\.?c\.?h\.?)\b(?!\s*(?:concentration|c\.?))[^\d]{0,16}(\d+(?:\.\d+)?)\s*(\*)?\s*(pg)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'pg',
  },
]

const num = (s?: string): number | undefined => {
  if (!s) return undefined
  const n = Number(s.replace(/,/g, ''))
  return Number.isFinite(n) ? n : undefined
}

/** Pure text parser (can also be tested independently on raw OCR strings). */
export function parseCbcText(rawText: string, fileName = 'CBC Report.pdf'): ParsedCbcReport {
  // Collapse weird whitespace and join multi-line wrapped labels cleanly
  const text = rawText.replace(/\r/g, '\n').replace(/[ \t]+/g, ' ')
  const flat = text.replace(/\n+/g, ' ')
  const markers: Partial<Record<CbcMarkerId, ParsedCbcMarker>> = {}

  for (const spec of SPECS) {
    const m = text.match(spec.pattern) ?? flat.match(spec.pattern)
    if (!m) continue
    const val = num(m[1])
    if (val === undefined) continue
    const rawUnit = m[3] ?? ''
    const lo = num(m[4])
    const hi = num(m[5])
    const flagged = Boolean(m[2]) || (lo !== undefined && val < lo) || (hi !== undefined && val > hi)
    markers[spec.id] = {
      id: spec.id,
      value: val,
      unit: spec.unit,
      lo,
      hi,
      flagged,
      rawUnit: spec.rawUnitAlias?.(rawUnit),
    }
  }

  // Extract metadata when present
  const reportNo = text.match(/\b(?:WECK\d+|report\s*no\.?\s*:?\s*([A-Z0-9-]+))/i)
  const reportDate = text.match(/\b(\d{1,2}\/[A-Za-z]{3}\/\d{4})\b/)
  const patientMatch = text.match(/\b(?:Mr|Mrs|Ms)\.?\s+[A-Z][A-Za-z ]{1,24}/)
  const labMatch = text.match(/([A-Z][A-Z ]{3,32}(?:DIAGNOSTICS|LABS?|PATHOLOGY|HOSPITAL))/)
  const sex: 'male' | 'female' | undefined = /\bfemale\b/i.test(text)
    ? 'female'
    : /\bmale\b/i.test(text)
      ? 'male'
      : undefined

  return {
    id: `cbc-${Date.now().toString(36)}`,
    parsedAt: Date.now(),
    fileName,
    reportDate: reportDate?.[1],
    reportNo: reportNo?.[1] ?? reportNo?.[0],
    labName: labMatch?.[1]?.trim(),
    patientName: patientMatch?.[0]?.trim(),
    sex,
    markers,
    markerCount: Object.keys(markers).length,
    rawText: text.slice(0, 4000),
  }
}

/** Extracts text from every page of a local PDF file completely offline. */
export async function extractPdfText(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const line = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    pages.push(line)
  }
  return pages.join('\n')
}

export async function parseCbcPdfFile(file: File): Promise<ParsedCbcReport> {
  const text = await extractPdfText(file)
  return parseCbcText(text, file.name)
}

/* ---------------- localStorage persistence + reactive hook ---------------- */

const STORAGE_KEY = 'h2ai.labs.cbcReports.v1'
let version = 0
let cached: ParsedCbcReport[] = load()
const listeners = new Set<() => void>()

function load(): ParsedCbcReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ParsedCbcReport[]) : []
  } catch {
    return []
  }
}

export function saveCbcReport(report: ParsedCbcReport): void {
  cached = [report, ...cached].slice(0, 20)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cached))
  } catch {
    /* ignore */
  }
  version++
  for (const fn of listeners) fn()
}

export const getCbcReports = (): ParsedCbcReport[] => cached
export const getLatestCbcReport = (): ParsedCbcReport | null => cached[0] ?? null
export const cbcVersion = (): number => version
export const onCbcReports = (fn: () => void): (() => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
