/**
 * The AI page: everything that uses the person's own Gemini key in one place. Ask or log in plain words, photograph a meal, read a
 * prescription or report, try a suggested question, read the day's summary in full, and choose what the AI may see. Nothing is sent
 * until the person taps. Built from the shadcn parts (Card, Button, Badge, Alert) in the app's look.
 */
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { BTN, CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { KeyRoundIcon } from 'lucide-react'
import { haptics } from '../../core/haptics'
import { chatKey, gatewayKey } from '../../data/gemini'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { bodyUi } from '../body/bodyState'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { AiSummaryPanel } from '../kit'
import { HSection } from '../ui'
import { ContextCard } from './ai/ContextCard'

const ASKS = ['What should I eat for dinner tonight?', 'Why might my sleep be short?', 'How can I get my steps up today?', 'What does my resting heart rate say?']

/** A big button with an icon, a title and a line under it. */
function Tile({ icon, title, sub, onClick }: { icon: IconName; title: string; sub: string; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      onClick={() => {
        haptics.tap()
        onClick()
      }}
      className="ai-scope h-auto min-h-28 flex-col items-start justify-start gap-1 whitespace-normal rounded-3xl border-0 bg-surface! p-4 text-left text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2 active:bg-surface-2"
    >
      <span aria-hidden="true" className="mb-1 flex size-10 items-center justify-center rounded-full bg-surface-2 text-ink">
        <HealthIcon name={icon} size={20} />
      </span>
      <b className="font-semibold text-ink">{title}</b>
      <span className="text-sm font-normal text-ink-2">{sub}</span>
    </Button>
  )
}

export default function AiScreen() {
  const { data, version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  void version // the key line below is read again when the key was changed elsewhere
  const gateway = !!gatewayKey.get()
  const hasKey = !!chatKey()

  return (
    <div className="ai-scope">
      <Card className={CARD}>
        <CardHeader className="gap-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <h2 className="type-title text-ink">Your health assistant</h2>
            <Badge variant={hasKey ? 'secondary' : 'outline'} className="shrink-0 rounded-full px-2.5 py-1 text-xs">
              {hasKey ? (gateway ? 'AI Gateway key saved' : 'Gemini key saved') : 'Key needed'}
            </Badge>
          </div>
          <CardDescription className="text-base text-ink-2">Log meals, read reports and get a plain read of your day.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              haptics.tap()
              openSheet('chat', { start: 'type' })
            }}
            className="h-12 w-full min-w-0 justify-start gap-3 rounded-full px-4 text-base font-normal text-ink-2 shadow-[inset_0_0_0_1px_var(--edge)]"
          >
            <span aria-hidden="true" className="flex text-ink">
              <HealthIcon name="sparkles" size={18} />
            </span>
            <span className="min-w-0 flex-1 truncate text-left">Ask or log anything…</span>
            <span aria-hidden="true" className="flex text-ink">
              <HealthIcon name="send" size={18} />
            </span>
          </Button>
          {hasKey ? (
            <p className="text-sm text-ink-2">{gateway ? 'The chat uses your Vercel AI Gateway key.' : 'Using your Gemini key.'} Photos are made small on your phone before they are sent.</p>
          ) : (
            <Alert className="rounded-2xl border-0 bg-surface-2! text-ink">
              <KeyRoundIcon />
              <AlertDescription className="text-sm text-ink-2">You need an AI Gateway or free Gemini key to use these. The chat will ask for it once and keep it on this phone.</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3">
        <Tile icon="camera" title="Photo of a meal" sub="Take a picture, get calories" onClick={() => openSheet('chat', { start: 'meal' })} />
        <Tile icon="file" title="Prescription or report" sub="Read a photo or PDF" onClick={() => openSheet('chat', { start: 'doc' })} />
      </div>

      <HSection title="Try asking">
        <div className="flex flex-wrap gap-2">
          {ASKS.map((q) => (
            <Button
              key={q}
              variant="outline"
              onClick={() => {
                haptics.select()
                openSheet('chat', { start: 'type', question: q })
              }}
              className={cn(BTN, 'ai-scope h-auto whitespace-normal border-0 bg-surface! py-2.5 text-left text-[0.9375rem] font-medium text-ink shadow-[0_0_0_1px_var(--ring)] hover:bg-surface-2 active:bg-surface-2')}
            >
              {q}
            </Button>
          ))}
        </div>
      </HSection>

      {data && (
        <HSection title="Today’s read">
          <Card className={CARD}>
            <CardContent>
              <AiSummaryPanel
                data={data}
                onArea={(id) => {
                  // The body picture is on Home: go there with that part picked.
                  bodyUi.select(id)
                  setTab('today')
                }}
              />
            </CardContent>
          </Card>
        </HSection>
      )}

      <HSection title="What the AI can see">
        <ContextCard />
      </HSection>
    </div>
  )
}
