/**
 * Unified 100% local (offline, zero-cloud) multi-panel Lab PDF parser.
 * Automatically recognizes and routes markers from single-page OR multi-page reports
 * (Wellcheck Diagnostics, Redcliffe Labs, Thyrocare, Apollo, Lal PathLabs):
 *   - CBC (`cbc`)
 *   - Metabolic / HbA1c (`metabolic`)
 *   - Lipid Profile (`lipid`)
 *   - Iron Studies & Vitamins (`vitamins`)
 *   - Thyroid (`thyroid`)
 *   - Liver Function (`lft`) & Kidney Function (`kft`)
 */
import { extractPdfText, parseCbcText, type ParsedCbcReport } from './cbcParser'

export type PanelId = 'cbc' | 'metabolic' | 'lipid' | 'vitamins' | 'thyroid' | 'lft' | 'kft'

export interface ParsedLabMarker {
  panelId: PanelId
  id: string
  name: string
  value: number
  unit: string
  lo: number
  hi: number
  flagged: 'high' | 'low' | null
}

export interface ParsedLabBundle {
  id: string
  parsedAt: number
  fileName: string
  reportDate?: string
  labName?: string
  patientName?: string
  sex?: 'male' | 'female'
  age?: number
  panelsDetected: PanelId[]
  markers: ParsedLabMarker[]
  cbcReport?: ParsedCbcReport
}

interface LabSpec {
  panelId: PanelId
  id: string
  name: string
  pattern: RegExp
  unit: string
  defaultLo: number
  defaultHi: number
}

const LAB_SPECS: LabSpec[] = [
  // ---- HbA1c / Metabolic ----
  {
    panelId: 'metabolic',
    id: 'hba1c',
    name: 'HbA1c',
    pattern: /Glycosylated\s+Hemoglobin\s*\(HbA1c\)(?:\s+HPLC)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(%)?(?:\s*<\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
    defaultLo: 4.0,
    defaultHi: 5.6,
  },
  {
    panelId: 'metabolic',
    id: 'eag',
    name: 'Estimated Avg Glucose',
    pattern: /Estimated\s+Average\s+Glucose(?:\s+calculated\.?)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?/i,
    unit: 'mg/dL',
    defaultLo: 68,
    defaultHi: 117,
  },
  // ---- Lipid Profile ----
  {
    panelId: 'lipid',
    id: 'chol',
    name: 'Total Cholesterol',
    pattern: /Total\s+Cholesterol(?:\s+enzymatic\s+CHOD-PAP)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?(?:\s*<\s*(\d+))?/i,
    unit: 'mg/dL',
    defaultLo: 120,
    defaultHi: 200,
  },
  {
    panelId: 'lipid',
    id: 'tg',
    name: 'Triglycerides',
    pattern: /Triglycerides(?:\s+Glycerol\s+phosphate\s+oxidase)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?(?:\s*<\s*(\d+))?/i,
    unit: 'mg/dL',
    defaultLo: 40,
    defaultHi: 150,
  },
  {
    panelId: 'lipid',
    id: 'hdl',
    name: 'HDL Cholesterol',
    pattern: /(?<!Non\s)HDL\s+Cholesterol(?:\s+cholesterol\s+oxidase\s+and\s+peroxidase)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?(?:\s*>\s*(\d+))?/i,
    unit: 'mg/dL',
    defaultLo: 40,
    defaultHi: 90,
  },
  {
    panelId: 'lipid',
    id: 'non_hdl',
    name: 'Non-HDL Cholesterol',
    pattern: /Non\s+HDL\s+Cholesterol(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?(?:\s*<\s*(\d+))?/i,
    unit: 'mg/dL',
    defaultLo: 50,
    defaultHi: 130,
  },
  {
    panelId: 'lipid',
    id: 'ldl',
    name: 'LDL Cholesterol',
    pattern: /(?<!Non\s)(?<!V\.)(?<!HDL\/\s)LDL\s+Cholesterol(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?(?:\s*<\s*(\d+))?/i,
    unit: 'mg/dL',
    defaultLo: 50,
    defaultHi: 100,
  },
  {
    panelId: 'lipid',
    id: 'vldl',
    name: 'VLDL Cholesterol',
    pattern: /V\.?L\.?D\.?L\.?\s+Cholesterol(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(mg\/dL)?(?:\s*<\s*(\d+))?/i,
    unit: 'mg/dL',
    defaultLo: 5,
    defaultHi: 30,
  },
  {
    panelId: 'lipid',
    id: 'chol_hdl',
    name: 'Chol / HDL Ratio',
    pattern: /Chol\s*\/\s*HDL\s+Ratio(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:Ratio)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'Ratio',
    defaultLo: 0,
    defaultHi: 5.0,
  },
  {
    panelId: 'lipid',
    id: 'hdl_ldl',
    name: 'HDL / LDL Ratio',
    pattern: /HDL\s*\/\s*LDL\s+Ratio(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:Ratio)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'Ratio',
    defaultLo: 0.5,
    defaultHi: 3.0,
  },
  {
    panelId: 'lipid',
    id: 'ldl_hdl',
    name: 'LDL / HDL Ratio',
    pattern: /LDL\s*\/\s*HDL\s+Ratio(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:Ratio)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'Ratio',
    defaultLo: 0,
    defaultHi: 3.0,
  },
  // ---- Iron Studies & Vitamins ----
  {
    panelId: 'vitamins',
    id: 'iron',
    name: 'Serum Iron',
    pattern: /\bIron\s+(?:Ferrozine\s+)?(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:µg\/dL|ug\/dL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'µg/dL',
    defaultLo: 65,
    defaultHi: 175,
  },
  {
    panelId: 'vitamins',
    id: 'tibc',
    name: 'TIBC',
    pattern: /TIBC[,\s]*(?:\(Total\s+Iron\s+Binding\s+Capacity\))?(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:µg\/dL|ug\/dL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'µg/dL',
    defaultLo: 228,
    defaultHi: 428,
  },
  {
    panelId: 'vitamins',
    id: 'uibc',
    name: 'UIBC',
    pattern: /\bUIBC\s+(?:Ferrozine\s+)?(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:µg\/dL|ug\/dL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'µg/dL',
    defaultLo: 69,
    defaultHi: 240,
  },
  {
    panelId: 'vitamins',
    id: 'tsat',
    name: 'Transferrin Saturation',
    pattern: /Transferrin\s+Saturation(?:\s+Calculated)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(%)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: '%',
    defaultLo: 16,
    defaultHi: 45,
  },
  {
    panelId: 'vitamins',
    id: 'b12',
    name: 'Vitamin B12',
    pattern: /Vitamin\s*[-–]?\s*B12(?:\s+CMIA)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:pg\/mL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'pg/mL',
    defaultLo: 187,
    defaultHi: 883,
  },
  {
    panelId: 'vitamins',
    id: 'vitd',
    name: 'Vitamin D (25-OH)',
    pattern: /Vitamin\s+D\s+25\s*[-–]?\s*Hydroxy(?:\s+CMIA)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:ng\/mL)?/i,
    unit: 'ng/mL',
    defaultLo: 30,
    defaultHi: 100,
  },
  // ---- Thyroid ----
  {
    panelId: 'thyroid',
    id: 'tsh',
    name: 'TSH (Ultrasensitive)',
    pattern: /Thyroid\s+Stimulating\s+Hormone\s*\(Ultrasensitive\)(?:\s+CMIA)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:mIU\/L|µIU\/mL)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'mIU/L',
    defaultLo: 0.35,
    defaultHi: 4.94,
  },
  // ---- Liver Function Test (LFT) ----
  {
    panelId: 'lft',
    id: 'bili',
    name: 'Bilirubin (Total)',
    pattern: /Bilirubin\s*[-–]?\s*Total\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:mg\/dl)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'mg/dL',
    defaultLo: 0.3,
    defaultHi: 1.2,
  },
  {
    panelId: 'lft',
    id: 'bili_direct',
    name: 'Bilirubin (Direct)',
    pattern: /Bilirubin\s*[-–]?\s*Direct\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:mg\/dl)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'mg/dL',
    defaultLo: 0,
    defaultHi: 0.3,
  },
  {
    panelId: 'lft',
    id: 'bili_indirect',
    name: 'Bilirubin (Indirect)',
    pattern: /Bilirubin\s*[-–]?\s*Indirect\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:mg\/dl)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'mg/dL',
    defaultLo: 0.1,
    defaultHi: 1.0,
  },
  {
    panelId: 'lft',
    id: 'total_protein',
    name: 'Total Protein',
    pattern: /Total\s+Protein\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:gm\/dl|g\/dl)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'g/dL',
    defaultLo: 6.0,
    defaultHi: 8.5,
  },
  {
    panelId: 'lft',
    id: 'alb',
    name: 'Albumin (Serum)',
    pattern: /Albumin(?:\s*[-–]\s*Serum)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:gm\/dl|g\/dl)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'g/dL',
    defaultLo: 3.2,
    defaultHi: 5.0,
  },
  {
    panelId: 'lft',
    id: 'globulin',
    name: 'Globulin (Serum)',
    pattern: /Globulin(?:\s*[-–]\s*Serum)?\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:gm\/dl|g\/dl)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'g/dL',
    defaultLo: 2.3,
    defaultHi: 3.6,
  },
  {
    panelId: 'lft',
    id: 'ag_ratio',
    name: 'A/G Ratio',
    pattern: /A\/G\s+Ratio\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'Ratio',
    defaultLo: 1.0,
    defaultHi: 2.3,
  },
  {
    panelId: 'lft',
    id: 'ast',
    name: 'SGOT (AST)',
    pattern: /SGOT\s*\(AST\)\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:U\/L)?(?:\s*<\s*(\d+(?:\.\d+)?))?/i,
    unit: 'U/L',
    defaultLo: 0,
    defaultHi: 50,
  },
  {
    panelId: 'lft',
    id: 'alt',
    name: 'SGPT (ALT)',
    pattern: /SGPT\s*\(ALT\)\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:U\/L)?(?:\s*<\s*(\d+(?:\.\d+)?))?/i,
    unit: 'U/L',
    defaultLo: 0,
    defaultHi: 50,
  },
  {
    panelId: 'lft',
    id: 'alp',
    name: 'Alkaline Phosphatase',
    pattern: /Alkaline\s+Phosphatase\s+(\d+(?:\.\d+)?)\s*(H\*|L\*|\*)?\s*(?:U\/L)?(?:\s+(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?))?/i,
    unit: 'U/L',
    defaultLo: 30,
    defaultHi: 120,
  },
]

export function parseLabReportText(rawText: string, fileName = 'Lab Report.pdf'): ParsedLabBundle {
  const normalized = rawText.replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n+/g, ' ')
  const markers: ParsedLabMarker[] = []
  const panelSet = new Set<PanelId>()

  // 1. Check CBC markers via existing dedicated parser
  const hasCbc = /\b(?:complete\s+blood\s+count|hemoglobin|haemoglobin|platelet\s+count|p\.?c\.?v\.?)\b/i.test(normalized)
  const cbcReport = hasCbc ? parseCbcText(rawText, fileName) : undefined
  if (cbcReport && cbcReport.markerCount >= 3) {
    panelSet.add('cbc')
  }

  // 2. Check all Biochemistry / Endocrine / Lipid / Iron / Vitamin markers
  const UPPER_ONLY_IDS = new Set(['hba1c', 'chol', 'tg', 'non_hdl', 'ldl', 'vldl', 'ast', 'alt'])
  for (const spec of LAB_SPECS) {
    const m = normalized.match(spec.pattern)
    if (!m) continue
    const val = Number(m[1])
    if (!Number.isFinite(val)) continue
    const flagStr = (m[2] ?? '').toUpperCase()

    // Extract trailing numeric bounds from the matched tail (after value & flag) so
    // optional capturing vs non-capturing unit groups can never shift lo/hi indices.
    const nums = m.slice(3)
      .filter((x): x is string => typeof x === 'string' && /^\d+(?:\.\d+)?$/.test(x))
      .map(Number)
      .filter(Number.isFinite)

    let lo = spec.defaultLo
    let hi = spec.defaultHi
    if (nums.length >= 2 && nums[0] < nums[1]) {
      lo = nums[0]
      hi = nums[1]
    } else if (nums.length === 1) {
      if (spec.id === 'hdl') {
        lo = nums[0]
        hi = spec.defaultHi
      } else if (UPPER_ONLY_IDS.has(spec.id)) {
        lo = spec.defaultLo
        hi = nums[0]
      }
    }
    if (lo >= hi) {
      lo = spec.defaultLo
      hi = spec.defaultHi
    }

    let flagged: 'high' | 'low' | null = null
    if (flagStr.startsWith('H') || val > hi) flagged = 'high'
    else if (flagStr.startsWith('L') || val < lo) flagged = 'low'

    panelSet.add(spec.panelId)
    markers.push({
      panelId: spec.panelId,
      id: spec.id,
      name: spec.name,
      value: val,
      unit: spec.unit,
      lo,
      hi,
      flagged,
    })
  }

  const dateMatch =
    normalized.match(/Report\s+Date\s*:?\s*([A-Za-z]{3}\s+\d{1,2},\s*\d{4}|\d{1,2}\/[A-Za-z]{3}\/\d{4})/i) ??
    normalized.match(/\b(\d{1,2}\/[A-Za-z]{3}\/\d{4})\b/)
  const labMatch = normalized.match(/(Redcliffe\s+labs?|Wellcheck\s+Diagnostics|Thyrocare|Apollo\s+Diagnostics|Lal\s+PathLabs)/i)
  const patientMatch = normalized.match(/Patient\s+NAME\s*:?\s*(Mr\.?|Mrs\.?|Ms\.?)?\s*([A-Za-z ]{2,28})/i)
  const ageSexMatch =
    normalized.match(/DOB\/Age\/Gender\s*:?\s*(\d+)\s*Y\s*\/\s*(Male|Female)/i) ??
    normalized.match(/\b(\d{1,3})\s*(?:Year|Yrs?|Y)\s*\/\s*(Male|Female)/i)

  return {
    id: `lab-${Date.now().toString(36)}`,
    parsedAt: Date.now(),
    fileName,
    reportDate: dateMatch?.[1] ?? cbcReport?.reportDate,
    labName: labMatch?.[1] ?? cbcReport?.labName,
    patientName: patientMatch?.[2]?.trim() ?? cbcReport?.patientName,
    sex: ageSexMatch ? (ageSexMatch[2].toLowerCase() === 'female' ? 'female' : 'male') : cbcReport?.sex,
    age: ageSexMatch ? Number(ageSexMatch[1]) : undefined,
    panelsDetected: [...panelSet],
    markers,
    cbcReport: cbcReport && cbcReport.markerCount >= 3 ? cbcReport : undefined,
  }
}

export async function parseLabPdfFile(file: File): Promise<ParsedLabBundle> {
  const text = await extractPdfText(file)
  return parseLabReportText(text, file.name)
}
