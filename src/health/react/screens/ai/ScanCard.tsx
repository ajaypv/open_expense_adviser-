/**
 * What the coach read from a photo of a smart scale's body report: the weight and the main numbers, each with the scale's own word, to check against the
 * photo before saving. Nothing is kept until Save is tapped; then it is a body scan (see bodyScan.ts), so it shows on the Coach page and in Body composition.
 */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Message, MessageContent } from '@/components/ai-elements/message'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { dayKey } from '../../../core/util'
import { SCAN_FIELDS, addScan, fmt, toneOfLabel } from '../../../data/bodyScan'
import type { ScanKey } from '../../../data/bodyScan'
import type { ScanReading } from '../../../data/bodyScanRead'
import { newPhotoId, savePhoto } from '../../../data/foodPhotos'

const SHOWN: ScanKey[] = ['weight', 'bmi', 'bodyFat', 'muscleMass', 'bodyWater', 'visceralFat', 'bmr', 'bodyScore']
const DOT = { good: 'var(--pin-good)', watch: 'var(--pin-watch)', bad: 'var(--critical)', note: 'var(--h-body)' }

export function ScanCard({ reading, photo, onDone, onOpen }: { reading: ScanReading; photo: string; onDone: () => void; onOpen: () => void }) {
  const [saved, setSaved] = useState(false)
  const rest = SCAN_FIELDS.filter((f) => reading.values[f.key] !== undefined && !SHOWN.includes(f.key)).length

  function save() {
    const picture = newPhotoId()
    void savePhoto(picture, photo)
    addScan({ day: reading.day ?? dayKey(new Date()), values: reading.values, labels: reading.labels, obesityLevel: reading.obesityLevel, obesityGrade: reading.obesityGrade, about: reading.about, photo: picture, source: 'screenshot' })
    haptics.success()
    requestRefresh()
    toast('Body scan saved')
    setSaved(true)
  }

  return (
    <Message from="assistant">
      <MessageContent>
        <div className="flex w-full flex-col gap-3 rounded-3xl border border-border-button-default p-3.5">
          <p className="text-body-semibold text-text-primary">Body composition{reading.about?.age !== undefined ? ` · age ${reading.about.age}` : ''}</p>
          <div className="grid grid-cols-2 gap-2">
            {SHOWN.filter((k) => reading.values[k] !== undefined).map((k) => {
              const f = SCAN_FIELDS.find((x) => x.key === k)!
              const word = reading.labels?.[k]
              const tone = toneOfLabel(word)
              return (
                <div key={k} className="rounded-2xl bg-surface-2 p-2.5">
                  <p className="text-caption-1-regular text-text-secondary">{f.label}</p>
                  <p className="tabular-nums text-body-semibold text-text-primary">
                    {fmt(k, reading.values[k] as number)}
                    {f.unit && <span className="ml-1 text-caption-1-regular text-text-secondary">{f.unit}</span>}
                  </p>
                  {word && (
                    <p className="flex items-center gap-1.5 text-caption-2-regular text-text-secondary">
                      {tone && <i aria-hidden="true" className="block size-2 rounded-full" style={{ background: DOT[tone] }} />}
                      {word.charAt(0) + word.slice(1).toLowerCase()}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
          {rest > 0 && <p className="text-caption-2-regular text-text-secondary">{`And ${rest} more numbers from the report.`}</p>}
          <p className="text-caption-2-regular text-text-secondary">The AI can make mistakes. Check these against your report before saving.</p>
          <div className="flex flex-wrap gap-2">
            {saved ? (
              <Button type="button" size="sm" onClick={onOpen}>See body composition</Button>
            ) : (
              <>
                <Button type="button" size="sm" onClick={save}>Save scan</Button>
                <Button type="button" size="sm" variant="outline" onClick={onDone}>Skip</Button>
              </>
            )}
          </div>
        </div>
      </MessageContent>
    </Message>
  )
}
