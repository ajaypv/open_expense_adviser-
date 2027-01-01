/**
 * Local, zero-dependency, 100% on-device PII scrubber & tokenizer (DPDP / HIPAA aligned).
 * Runs BEFORE any health context, OCR text, or record note leaves the phone for an external LLM.
 *
 * - Drops hard identifiers: Aadhaar, ABHA ID, PAN, phone numbers, emails, MRN/UHID/Insurance IDs.
 * - Tokenizes conversational identifiers: Doctor names (DOCTOR_01), Patient labels (PATIENT_01),
 *   and Facility/Lab names (FACILITY_01) while keeping all clinical vitals, units & reference ranges intact.
 */

const HARD_ID_PATTERNS: [RegExp, string][] = [
  // ABHA ID (14-digit: XX-XXXX-XXXX-XXXX)
  [/\b\d{2}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, '[ABHA_REDACTED]'],
  // Aadhaar (12-digit: XXXX XXXX XXXX) — guard against matching normal timestamps/decimals
  [/(?<![.\d])\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b(?![.\d])/g, '[ID_REDACTED]'],
  // Indian PAN (ABCDE1234F)
  [/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN_REDACTED]'],
  // Email addresses
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]'],
  // Indian mobile numbers (+91 XXXXX XXXXX or standalone 10-digit starting 6-9)
  [/(?:\+91[\s-]?)?(?<![.\d])\b[6-9]\d{4}[\s-]?\d{5}\b(?![.\d])/g, '[PHONE_REDACTED]'],
  // Explicit MRN / UHID / Reg / Lab Order / Patient ID lines
  [/\b(?:UHID|MRN|Patient\s*ID|Lab\s*ID|Order\s*ID|Reg\.?\s*No\.?|Policy\s*No\.?)\s*[:#-]*\s*[A-Z0-9/-]{4,24}/gi, '[RECORD_ID_REDACTED]'],
]

export interface ScrubResult {
  text: string
  redactions: number
  /** Local-only session map (never sent to the LLM). */
  tokens: Record<string, string>
}

/**
 * Strips hard identifiers and replaces named clinical roles with typed placeholder tokens.
 * Preserves every numeric biomarker, vital sign, unit, and reference range verbatim.
 */
export function scrubPii(input: string): ScrubResult {
  let out = input
  let redactions = 0
  const tokens: Record<string, string> = {}

  for (const [re, replacement] of HARD_ID_PATTERNS) {
    out = out.replace(re, () => {
      redactions++
      return replacement
    })
  }

  let docCount = 0
  let patCount = 0
  let facCount = 0
  const seenDocs = new Map<string, string>()

  // Tokenize explicit "Patient Name: ..."
  out = out.replace(/\b(Patient(?:\s*Name)?\s*[:=-]\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/g, (_m, prefix: string, name: string) => {
    patCount++
    const tok = `PATIENT_${String(patCount).padStart(2, '0')}`
    tokens[tok] = name.trim()
    redactions++
    return `${prefix}${tok}`
  })

  // Tokenize explicit "Dr. Firstname Lastname"
  out = out.replace(/\bDr\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/g, (_m, name: string) => {
    const key = name.trim().toLowerCase()
    let tok = seenDocs.get(key)
    if (!tok) {
      docCount++
      tok = `DOCTOR_${String(docCount).padStart(2, '0')}`
      seenDocs.set(key, tok)
      tokens[tok] = `Dr. ${name.trim()}`
    }
    redactions++
    return tok
  })

  // Tokenize explicit "Lab/Hospital/Facility: ..."
  out = out.replace(/\b((?:Lab|Hospital|Clinic|Facility|Center|Centre)\s*(?:Name)?\s*[:=-]\s*)([A-Z][A-Za-z0-9 &.,'-]{2,40})/g, (_m, prefix: string, name: string) => {
    facCount++
    const tok = `FACILITY_${String(facCount).padStart(2, '0')}`
    tokens[tok] = name.trim()
    redactions++
    return `${prefix}${tok}`
  })

  return { text: out, redactions, tokens }
}

/** Convenience wrapper that re-hydrates placeholder tokens locally on-device for display only. */
export function rehydrateTokens(text: string, tokens: Record<string, string>): string {
  let out = text
  for (const [tok, real] of Object.entries(tokens)) {
    out = out.split(tok).join(real)
  }
  return out
}
