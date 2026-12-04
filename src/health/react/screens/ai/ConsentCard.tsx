import type { Packed } from '../../../data/gemini'
import { HButton } from '../../ui'
import { FREE_TIER_NOTICE } from './chatActions'

const kb = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/**
 * A photo or file is only sent after this card is accepted, every time. Photos are shrunk first, on the phone: a 768 px picture is one
 * 258-token tile for Gemini, where the original would be a 4 MB upload. The card says what was saved and where the file goes.
 */
export function ConsentCard({
  isImage,
  small,
  preparing,
  kinds,
  onChoose,
  onCancel,
}: {
  isImage: boolean
  small: Packed | null
  preparing: boolean
  kinds: ('meal' | 'doc')[]
  onChoose: (kind: 'meal' | 'doc') => void
  onCancel: () => void
}) {
  if (preparing) {
    return (
      <div role="status" className="rounded-2xl bg-surface-2 p-4 text-ink-2">
        Making the photo smaller…
      </div>
    )
  }
  return (
    <section aria-label="Send this to Google Gemini?" className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-4">
      {small && (
        <>
          <img src={small.dataUrl} alt="The photo you chose" className="max-h-44 w-full rounded-xl object-cover" />
          <p className="text-sm text-ink-2">{`Shrunk from ${kb(small.originalBytes)} to ${kb(small.bytes)} on your phone. About ${small.tokens} tokens to read.`}</p>
        </>
      )}
      <h5 className="font-semibold text-ink">Send this to Google Gemini?</h5>
      <p className="text-sm text-ink-2">{FREE_TIER_NOTICE}</p>
      <p className="text-sm text-ink-2">You will see everything it finds and can edit it before anything is saved.</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {kinds.map((k) => (
          <HButton key={k} onClick={() => onChoose(k)}>
            {k === 'meal' ? 'Read it as a meal' : isImage ? 'Read it as a document' : 'Send and read it'}
          </HButton>
        ))}
        <HButton tone="soft" onClick={onCancel}>
          Cancel
        </HButton>
      </div>
    </section>
  )
}
