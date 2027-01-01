/**
 * Spatial bounding-box parser for Dr. Trust & similar multi-column smart-scale screenshots.
 * Works directly on Google ML Kit Text Recognition v2 output (or any OCR result with line boxes).
 *
 * 4-step algorithm:
 * 1. Flatten & sort OCR lines by (top, left), stripping status badges so they never mask values.
 * 2. Merge wrapped 2-line labels ("Subcutaneous" + "Fat", "Skeletal Muscle" + "Mass",
 *    "Weight Without" + "Fat") when left-aligned and vertically touching.
 * 3. Match each known label strictly to the closest value in the same column — directly BELOW
 *    for standard cards, or directly ABOVE for inverted header labels (Age, Height, Gender).
 * 4. Disambiguate duplicate labels ("Body Fat" header vs card, "Protein" % vs g/day) by unit
 *    and numeric sanity bounds.
 */
import type { OcrLine, OcrResult } from '../../native/onDeviceOcr'
import { cleanValues } from './bodyScan'
import type { BodyScan, ScanKey, ScanValues } from './bodyScan'
import type { ScanReading } from './bodyScanRead'

interface BoxLine {
  text: string
  left: number
  top: number
  right: number
  bottom: number
  hasBox: boolean
}

interface LabelRule {
  key: ScanKey
  label: RegExp
  unit?: 'kg' | '%' | 'kcal'
  rejectUnits?: string[]
  min?: number
  max?: number
}

const IGNORED_BADGES = new Set([
  'excellent', 'good', 'high', 'standard', 'normal', 'low', 'alert',
  'average', 'optimal', 'insufficient', 'to lose', 'on target',
])

const STATUS_WORD = /\b(excellent|standard|good|normal|high|low|alert|average|obese|optimal|insufficient)\b/i
const HAS_DIGIT = /\d/
const NUMBER_RE = /^([+-]?\d{1,4}(?:[.,]\d{1,2})?)\s*(kg|%|kcal|\/100|g\/day)?/i

/** Longest / most specific names first so partial names never steal a match. */
const RULES: LabelRule[] = [
  { key: 'skeletalMuscleMass', label: /^skeletal\s*muscle\s*mass$/i, unit: 'kg', rejectUnits: ['%'], min: 5, max: 90 },
  { key: 'muscleRate', label: /^muscle\s*rate$/i, unit: '%', min: 15, max: 95 },
  { key: 'muscleMass', label: /^muscle\s*mass$/i, unit: 'kg', rejectUnits: ['%'], min: 10, max: 120 },
  { key: 'fatFreeWeight', label: /^(?:weight\s*without\s*fat|fat[\s-]*free\s*(?:weight|mass)|lean\s*(?:body\s*)?mass)$/i, unit: 'kg', rejectUnits: ['%'] },
  { key: 'idealWeight', label: /^ideal\s*(?:body\s*)?weight$/i, unit: 'kg', rejectUnits: ['%'] },
  { key: 'subcutaneousFat', label: /^subcutaneous\s*fat$/i, unit: '%', rejectUnits: ['kg'] },
  { key: 'visceralFat', label: /^visceral\s*fat$/i, rejectUnits: ['%', 'kg'] },
  { key: 'fatMass', label: /^fat\s*mass$/i, unit: 'kg', rejectUnits: ['%'] },
  { key: 'bodyFat', label: /^body\s*fat$/i, unit: '%', rejectUnits: ['kg'] },
  { key: 'waterWeight', label: /^water\s*weight$/i, unit: 'kg', rejectUnits: ['%'] },
  { key: 'bodyWater', label: /^body\s*water$/i, unit: '%', rejectUnits: ['kg'] },
  { key: 'proteinMass', label: /^protein\s*mass$/i, unit: 'kg', rejectUnits: ['%'] },
  { key: 'boneMass', label: /^bone\s*mass$/i, unit: 'kg', rejectUnits: ['%'] },
  { key: 'bodyScore', label: /^body\s*score$/i, min: 1, max: 100 },
  { key: 'metabolicAge', label: /^(?:body|metabolic)\s*age$/i, min: 8, max: 110 },
  { key: 'bmr', label: /^(?:bmr|basal\s*metabolic\s*rate)$/i, unit: 'kcal', min: 600, max: 4500 },
  { key: 'bmi', label: /^bmi$/i, min: 8, max: 80 },
  { key: 'weight', label: /^(?:weight|body\s*weight)$/i, unit: 'kg', rejectUnits: ['%'] },
]

function normalize(text: string): string {
  return text
    .replace(/\b0\/0\b/g, '%')
    .replace(/^[•·|]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function toBoxLine(raw: OcrLine): BoxLine | null {
  const text = normalize(raw.text)
  if (!text || IGNORED_BADGES.has(text.toLowerCase())) return null
  const hasBox =
    typeof raw.left === 'number' &&
    typeof raw.top === 'number' &&
    typeof raw.right === 'number' &&
    typeof raw.bottom === 'number'
  return {
    text,
    left: hasBox ? raw.left! : 0,
    top: hasBox ? raw.top! : 0,
    right: hasBox ? raw.right! : 0,
    bottom: hasBox ? raw.bottom! : 0,
    hasBox,
  }
}

/** Step 2: merge stacked non-numeric lines (e.g. "Subcutaneous" + "Fat", "Skeletal Muscle" + "Mass"). */
function mergeWrappedLabels(lines: BoxLine[]): BoxLine[] {
  const used = new Array<boolean>(lines.length).fill(false)
  const merged: BoxLine[] = []
  for (let i = 0; i < lines.length; i++) {
    if (used[i]) continue
    let cur = lines[i]
    if (cur.hasBox && !HAS_DIGIT.test(cur.text)) {
      const h = Math.max(12, cur.bottom - cur.top)
      for (let j = i + 1; j < lines.length; j++) {
        if (used[j]) continue
        const next = lines[j]
        if (!next.hasBox || HAS_DIGIT.test(next.text)) continue
        const vGap = next.top - cur.bottom
        const leftDiff = Math.abs(next.left - cur.left)
        if (vGap >= -5 && vGap <= h * 1.15 && leftDiff < 25 && /^(fat|mass|weight)$/i.test(next.text)) {
          cur = {
            text: `${cur.text} ${next.text}`,
            left: Math.min(cur.left, next.left),
            top: Math.min(cur.top, next.top),
            right: Math.max(cur.right, next.right),
            bottom: Math.max(cur.bottom, next.bottom),
            hasBox: true,
          }
          used[j] = true
        }
      }
    }
    merged.push(cur)
  }
  return merged
}

function parseNumber(text: string): { value: number; unit: string } | null {
  const m = text.match(NUMBER_RE)
  if (!m) return null
  const value = parseFloat(m[1].replace(',', '.'))
  if (!Number.isFinite(value)) return null
  return { value, unit: (m[2] ?? '').toLowerCase() }
}

function findSpatialCandidate(
  lines: BoxLine[],
  labelLine: BoxLine,
  direction: 'below' | 'above',
  rule?: LabelRule,
): BoxLine | null {
  if (!labelLine.hasBox) return null
  const labelH = Math.max(14, labelLine.bottom - labelLine.top)
  const labelW = Math.max(40, labelLine.right - labelLine.left)
  const maxVerticalDist = labelH * 3.8
  const xTolerance = Math.max(45, labelW * 0.85)
  const labelCx = (labelLine.left + labelLine.right) / 2

  let best: { cand: BoxLine; gap: number } | null = null
  for (const cand of lines) {
    if (cand === labelLine) continue
    if (!cand.hasBox) continue
    const parsed = parseNumber(cand.text)
    if (!parsed) continue
    if (rule) {
      if (rule.rejectUnits && parsed.unit && rule.rejectUnits.includes(parsed.unit)) continue
      if (rule.min !== undefined && parsed.value < rule.min) continue
      if (rule.max !== undefined && parsed.value > rule.max) continue
    }

    const candCx = (cand.left + cand.right) / 2
    const sameCol =
      Math.abs(cand.left - labelLine.left) <= xTolerance ||
      (candCx >= labelLine.left - 24 && candCx <= labelLine.right + 24) ||
      Math.abs(candCx - labelCx) <= xTolerance
    if (!sameCol) continue

    const gap = direction === 'below' ? cand.top - labelLine.bottom : labelLine.top - cand.bottom
    if (gap < -10 || gap > maxVerticalDist) continue

    if (!best || gap < best.gap) best = { cand, gap }
  }
  return best?.cand ?? null
}

function findStatusBelow(allRaw: OcrLine[], anchor: BoxLine): string | undefined {
  if (!anchor.hasBox) return undefined
  const cx = (anchor.left + anchor.right) / 2
  for (const raw of allRaw) {
    if (typeof raw.top !== 'number' || typeof raw.left !== 'number' || typeof raw.right !== 'number') continue
    const dy = raw.top - anchor.bottom
    if (dy < -4 || dy > 80) continue
    const rx = (raw.left + raw.right) / 2
    if (Math.abs(rx - cx) > 100 && Math.abs(raw.left - anchor.left) > 40) continue
    const m = raw.text.match(STATUS_WORD)
    if (m) return m[1].toUpperCase()
  }
  return undefined
}

export function parseBodyScanOcr(result: OcrResult): ScanReading | null {
  const sourceLines = result.lines.length
    ? result.lines
    : result.text.split(/\r?\n/).map((text) => ({ text: text.trim() }))

  const rawBoxLines = sourceLines
    .map(toBoxLine)
    .filter((l): l is BoxLine => l !== null)
    .sort((a, b) => (a.hasBox && b.hasBox ? a.top - b.top || a.left - b.left : 0))

  if (!rawBoxLines.length) return null
  const lines = mergeWrappedLabels(rawBoxLines)

  const rawValues: Record<string, number> = {}
  const labels: NonNullable<BodyScan['labels']> = {}

  for (const rule of RULES) {
    const matching = lines.filter((l) => rule.label.test(l.text))
    for (const labelLine of matching) {
      if (rawValues[rule.key] !== undefined) break
      const cand = findSpatialCandidate(lines, labelLine, 'below', rule)
      if (!cand) continue
      const parsed = parseNumber(cand.text)
      if (!parsed) continue
      rawValues[rule.key] = parsed.value
      const status = findStatusBelow(sourceLines, cand)
      if (status) labels[rule.key] = status
    }
  }

  const values: ScanValues = cleanValues(rawValues)
  if (Object.keys(values).length < 3) return null

  // Header card (inverted: value ABOVE label)
  let age: number | undefined
  let height: string | undefined
  const fullText = result.text || lines.map((l) => l.text).join('\n')
  const genderMatch = fullText.match(/\b(male|female)\b/i)

  const ageLabel = lines.find((l) => /^age$/i.test(l.text))
  if (ageLabel) {
    const above = findSpatialCandidate(lines, ageLabel, 'above')
    const p = above ? parseNumber(above.text) : null
    if (p && p.value >= 10 && p.value <= 110) age = Math.round(p.value)
  }
  const heightLabel = lines.find((l) => /^height/i.test(l.text))
  if (heightLabel) {
    const above = findSpatialCandidate(lines, heightLabel, 'above')
    const m = above?.text.match(/(\d\.\d{1,2})/)
    if (m) height = m[1]
  }

  const obesityGrade = fullText.match(/\b(Pre-obesity|Normal weight|Underweight|Overweight|Obese(?:\s+Class\s+[IVX1-3]+)?)\b/i)?.[1]
  const obesityLevel =
    fullText.match(/\bObesity\s*Level\s*[:\n\r]*\s*(OWT|NOR|UND|OBE[1-3]?)\b/i)?.[1]?.toUpperCase() ??
    fullText.match(/\b(OWT)\b/)?.[1]

  return {
    values,
    labels,
    obesityLevel,
    obesityGrade,
    about: {
      ...(age !== undefined ? { age } : {}),
      ...(height ? { height } : {}),
      ...(genderMatch?.[1] ? { gender: genderMatch[1].toLowerCase() } : {}),
    },
  }
}
