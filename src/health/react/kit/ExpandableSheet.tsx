import { useEffect, useRef, type ReactNode } from 'react'
import { RiCloseLine, RiFullscreenExitLine, RiFullscreenLine } from '@remixicon/react'
import { BottomSheet } from '@/components/motion/bottom-sheet'
import { Button } from '@/components/motion/button/base'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { cx } from '@/utils/cx'
import { useBackClose } from '../../../ui/backStack'

export function ExpandableSheet({ title, expanded, onExpandedChange, onClose, resetKey, children }: {
  title: string
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onClose: () => void
  resetKey?: string
  children: ReactNode
}) {
  const fade = useScrollFade()
  const scroll = useRef<HTMLDivElement>(null)
  useBackClose(!expanded, onClose)
  useBackClose(expanded, () => onExpandedChange(false))
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 })
    fade.reset()
  }, [expanded, resetKey, fade.reset])

  return (
    <BottomSheet open onOpenChange={(open) => {
      if (!open) {
        if (expanded) onExpandedChange(false)
        else onClose()
      }
    }}
      snapPoints={expanded ? [1] : ['auto']}
      labels={{ label: title, close: `Dismiss ${title.toLowerCase()} sheet` }}
      className={cx('health-root ai-scope w-full text-text-primary [&>div:last-child]:flex [&>div:last-child]:min-h-0 [&>div:last-child]:flex-col [&>div:last-child]:overflow-hidden [&>div:last-child]:p-0',
        expanded ? 'h-dvh! max-w-none rounded-none border-0 [&>div:first-child]:hidden' : 'max-w-xl rounded-t-3xl')}>
      <div className={cx('mx-auto flex w-full max-w-xl shrink-0 items-center justify-between gap-3 px-5 py-3', expanded && 'pt-[max(0.75rem,env(safe-area-inset-top))]')}>
        <h2 className="text-title-2-semibold text-text-primary">{title}</h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" aria-expanded={expanded}
            aria-label={expanded ? 'Collapse to quick sheet' : 'Expand to full screen'}
            onClick={() => onExpandedChange(!expanded)}
            className="min-h-11 rounded-xl px-3 text-text-primary hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            {expanded ? <RiFullscreenExitLine aria-hidden="true" className="size-4" /> : <RiFullscreenLine aria-hidden="true" className="size-4" />}
            <span className="text-caption-1-semibold">{expanded ? 'Collapse' : 'Expand'}</span>
          </Button>
          <Button variant="ghost" aria-label="Close" onClick={onClose}
            className="size-11 rounded-full p-0 text-foreground-icon-secondary hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <RiCloseLine aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
      <div className="relative mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div ref={scroll} onScroll={fade.onScroll} role="region" aria-label={`${title} content`} tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          {children}
        </div>
        <ScrollFade progress={fade.progress} surfaceClassName="from-background-full" />
      </div>
    </BottomSheet>
  )
}
