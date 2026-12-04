/**
 * The "Add or ask" menu behind the shell's button: each thing to do is one tap. Camera and file picking start from here, so the person
 * sees the camera first, not a text box. (Water and typing a meal are here too; the old menu had four tiles.)
 */
import { useState } from 'react'
import { haptics } from '../../core/haptics'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { bodyUi } from '../body/bodyState'
import { AiSummaryPage } from '../kit'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

interface Tile {
  icon: IconName
  title: string
  sub: string
  run: () => void
  ai?: boolean
}

export default function AddSheet({ onClose }: SheetViewProps) {
  const { openSheet, setTab } = useHealthUi()
  const { data } = useHealth()
  const [summary, setSummary] = useState(false)

  if (summary && data) {
    return (
      <AiSummaryPage
        data={data}
        onClose={onClose}
        onArea={(id) => {
          bodyUi.select(id)
          setTab('today')
        }}
      />
    )
  }

  const tiles: Tile[] = [
    { icon: 'camera', title: 'Photo of a meal', sub: 'Take a picture, get calories', run: () => openSheet('chat', { start: 'meal' }) },
    { icon: 'food', title: 'Log food', sub: 'Search the web or type it in', run: () => openSheet('food', { mode: 'search' }) },
    { icon: 'droplet', title: 'Water', sub: 'Add a glass', run: () => openSheet('water') },
    { icon: 'chat', title: 'Type or ask', sub: 'Meals, medicines, injuries', run: () => openSheet('chat', { start: 'type' }) },
    { icon: 'file', title: 'Prescription or report', sub: 'Read a photo or PDF', run: () => openSheet('chat', { start: 'doc' }) },
    ...(data ? [{ icon: 'sparkles', title: 'AI summary', sub: 'How today is going', run: () => setSummary(true), ai: true } satisfies Tile] : []),
    { icon: 'copy', title: 'Copy for AI', sub: 'Your data as text to paste', run: () => openSheet('copy') },
  ]

  return (
    <HSheet open onClose={onClose} title="Add">
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <button
            key={t.title}
            type="button"
            onClick={() => {
              haptics.tap()
              t.run()
            }}
            className="flex min-h-28 flex-col items-start gap-1 rounded-3xl bg-surface-2 p-4 text-left active:opacity-80 [@media(hover:hover)]:hover:bg-surface-2/70"
          >
            <span aria-hidden="true" className={`mb-1 flex size-10 items-center justify-center rounded-full ${t.ai ? 'bg-btn text-btn-ink' : 'bg-surface text-ink'}`}>
              <HealthIcon name={t.icon} size={20} />
            </span>
            <b className="font-semibold text-ink">{t.title}</b>
            <span className="text-sm text-ink-2">{t.sub}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink-2">Photos are made small on your phone before they are sent, so they use few tokens.</p>
    </HSheet>
  )
}
