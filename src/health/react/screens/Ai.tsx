/**
 * The AI page: everything that uses the person's own Gemini key in one place. Ask or log in plain words, photograph a meal, read a
 * prescription or report, try a suggested question, read the day's summary in full, and choose what the AI may see. Nothing is sent
 * until the person taps.
 */
import { haptics } from '../../core/haptics'
import { apiKey } from '../../data/gemini'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { bodyUi } from '../body/bodyState'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { AiSummaryPanel } from '../kit'
import { HCard, HSection } from '../ui'
import { ContextCard } from './ai/ContextCard'

const ASKS = ['What should I eat for dinner tonight?', 'Why might my sleep be short?', 'How can I get my steps up today?', 'What does my resting heart rate say?']

function Tile({ icon, title, sub, onClick }: { icon: IconName; title: string; sub: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptics.tap()
        onClick()
      }}
      className="flex min-h-28 flex-col items-start gap-1 rounded-3xl bg-surface p-4 text-left shadow-[0_0_0_1px_var(--ring)] active:bg-surface-2 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <span aria-hidden="true" className="mb-1 flex size-10 items-center justify-center rounded-full bg-surface-2 text-ink">
        <HealthIcon name={icon} size={20} />
      </span>
      <b className="font-semibold text-ink">{title}</b>
      <span className="text-sm text-ink-2">{sub}</span>
    </button>
  )
}

export default function AiScreen() {
  const { data, version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  void version // the key line below is read again when the key was changed elsewhere
  const hasKey = !!apiKey.get()

  return (
    <div>
      <HCard>
        <h2 className="type-title text-ink">Your health assistant</h2>
        <p className="mt-1 text-ink-2">Log meals, read reports and get a plain read of your day.</p>
        <button
          type="button"
          onClick={() => {
            haptics.tap()
            openSheet('chat', { start: 'type' })
          }}
          className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-full bg-surface-2 px-4 text-left text-ink-2 shadow-[inset_0_0_0_1px_var(--edge)] active:opacity-80"
        >
          <span aria-hidden="true" className="flex text-ink">
            <HealthIcon name="sparkles" size={18} />
          </span>
          <span className="flex-1">Ask or log anything…</span>
          <span aria-hidden="true" className="flex text-ink">
            <HealthIcon name="send" size={18} />
          </span>
        </button>
        <p className="mt-2 text-sm text-ink-2">
          {hasKey
            ? 'Using your Gemini key. Photos are made small on your phone before they are sent.'
            : 'You need a free Gemini key to use these. The chat will ask for it once and keep it on this phone.'}
        </p>
      </HCard>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Tile icon="camera" title="Photo of a meal" sub="Take a picture, get calories" onClick={() => openSheet('chat', { start: 'meal' })} />
        <Tile icon="file" title="Prescription or report" sub="Read a photo or PDF" onClick={() => openSheet('chat', { start: 'doc' })} />
      </div>

      <HSection title="Try asking">
        <div className="flex flex-wrap gap-2">
          {ASKS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                haptics.select()
                openSheet('chat', { start: 'type', question: q })
              }}
              className="min-h-11 rounded-full bg-surface px-4 text-left text-[0.9375rem] font-medium text-ink shadow-[0_0_0_1px_var(--ring)] active:bg-surface-2"
            >
              {q}
            </button>
          ))}
        </div>
      </HSection>

      {data && (
        <HSection title="Today’s read">
          <HCard>
            <AiSummaryPanel
              data={data}
              onArea={(id) => {
                // The body picture is on Home: go there with that part picked.
                bodyUi.select(id)
                setTab('today')
              }}
            />
          </HCard>
        </HSection>
      )}

      <HSection title="What the AI can see">
        <ContextCard />
      </HSection>
    </div>
  )
}
