import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { BTN, SOFT_CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { haptics } from '../../../core/haptics'
import type { Packed } from '../../../data/gemini'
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
      <Card role="status" className={cn(SOFT_CARD, 'flex-row items-center gap-3 px-4 text-ink-2')}>
        <Skeleton className="size-12 shrink-0 rounded-xl" />
        <span>Making the photo smaller…</span>
      </Card>
    )
  }
  return (
    <Card role="region" aria-label="Send this to Google Gemini?" className={SOFT_CARD}>
      <CardHeader className="gap-1">
        <CardTitle className="text-base">Send this to Google Gemini?</CardTitle>
        <CardDescription className="text-sm text-ink-2">{FREE_TIER_NOTICE}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {small && (
          <>
            <img src={small.dataUrl} alt="The photo you chose" className="max-h-44 w-full rounded-xl object-cover" />
            <p className="text-sm text-ink-2">{`Shrunk from ${kb(small.originalBytes)} to ${kb(small.bytes)} on your phone. About ${small.tokens} tokens to read.`}</p>
          </>
        )}
        <p className="text-sm text-ink-2">You will see everything it finds and can edit it before anything is saved.</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {kinds.map((k) => (
            <Button
              key={k}
              className={BTN}
              onClick={() => {
                haptics.tap()
                onChoose(k)
              }}
            >
              {k === 'meal' ? 'Read it as a meal' : isImage ? 'Read it as a document' : 'Send and read it'}
            </Button>
          ))}
          <Button variant="secondary" className={BTN} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
