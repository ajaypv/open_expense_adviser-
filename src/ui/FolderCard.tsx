import type { ReactNode } from 'react'

/**
 * One card to put in a folder (`ProjectFolder`): a round coloured icon, a name and a line under it. The folder shows the card small, in
 * its fan, and the overlay shows it larger, so everything is sized by the card's own width (container units) and reads at both.
 * Pass the colour as a real colour or a variable with a fallback: the overlay is not always where the variable was set.
 */
export function FolderCard({ icon, hue, title, sub, tail }: { icon: ReactNode; hue: string; title: string; sub?: string; tail?: string }) {
  return (
    <span className="flex size-full flex-col items-center justify-center gap-[6cqw] p-[9cqw] text-center [container-type:size]">
      <span aria-hidden="true" className="grid size-[36cqw] shrink-0 place-items-center rounded-full text-white [&_svg]:size-[52%]" style={{ background: hue }}>
        {icon}
      </span>
      <span className="line-clamp-2 w-full shrink-0 text-[12cqw] font-semibold leading-tight text-ink">{title}</span>
      {sub && <span className="line-clamp-2 w-full shrink-0 text-[10cqw] leading-tight text-ink-2">{sub}</span>}
      {tail && <span className="w-full shrink-0 truncate text-[11cqw] font-semibold tabular-nums text-ink">{tail}</span>}
    </span>
  )
}
