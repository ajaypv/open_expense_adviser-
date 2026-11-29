import type { CSSProperties } from 'react'
import { formatMoney } from '../db/money'
import type { Category } from '../db/schema'
import type { CategoryChange, CategoryTotal } from '../insights/aggregates'
import { Icon } from '../ui/Icon'
import { useSeen } from '../ui/motion'
import { formatShare } from './share'
import { layoutTreemap } from './treemap'

interface Props {
  totals: CategoryTotal[]
  categoryById: Map<number, Category>
  currency: string
  /** What each category did against the month before (see categoryChanges); one that did not move is not in it. */
  changes: CategoryChange[]
  /** There was spending in the month before, so there is something to compare with. */
  hasPrevious: boolean
  /** The month before, by name ("October"). */
  previousLabel: string
  /** The month is not over, so the comparison is over the same days of both. */
  partial: boolean
  onPick?: (categoryId: number) => void
}

/** How far a category moved against the month before, in five steps from a big fall to a big rise. */
export type Band = 'down2' | 'down1' | 'same' | 'up1' | 'up2'

/** Under 10% either way is "about the same"; past 25% is a big move. */
export function bandOf(pct: number): Band {
  if (pct >= 25) return 'up2'
  if (pct >= 10) return 'up1'
  if (pct <= -25) return 'down2'
  if (pct <= -10) return 'down1'
  return 'same'
}

// Red for spending that went up and green for spending that went down, deeper the bigger the move. These stay the same in every
// theme, each with the text colour that reads on it, so a tile is as clear on a dark screen as a light one.
const TONE: Record<Band, { bg: string; fg: string; key: string }> = {
  down2: { bg: '#14602f', fg: '#ffffff', key: 'Down 25% or more' },
  down1: { bg: '#2a7d46', fg: '#ffffff', key: 'Down 10 to 25%' },
  same: { bg: 'var(--surface-2)', fg: 'var(--ink)', key: 'About the same' },
  up1: { bg: '#c2413e', fg: '#ffffff', key: 'Up 10 to 25%' },
  up2: { bg: '#9f1f1f', fg: '#ffffff', key: 'Up 25% or more' },
}
const BANDS: Band[] = ['down2', 'down1', 'same', 'up1', 'up2']
/** A tile with nothing to compare against is plain. */
const PLAIN = { bg: 'var(--surface-2)', fg: 'var(--ink)' }

/**
 * How much of the map each tile gets. The biggest spend is always the biggest tile, but sizes are eased so that a category with only
 * a little spent still has room for its name: each tile's share is part its share of the spending, softened by a square root so one
 * large category does not take the map, and part an equal share, so the smallest is never too small to read.
 */
export function tileAreas(minors: number[]): number[] {
  const roots = minors.map((m) => Math.sqrt(Math.max(m, 0)))
  const sum = roots.reduce((a, b) => a + b, 0)
  if (sum <= 0) return minors.map(() => 0)
  const EQUAL = 0.45
  return roots.map((r) => (1 - EQUAL) * (r / sum) + EQUAL / minors.length)
}

/** The map's width over its height: a phone-shaped one with few tiles, taller as there are more, so every tile has room for a name. */
export function mapAspect(count: number): number {
  return count <= 4 ? 0.95 : count <= 8 ? 0.8 : count <= 12 ? 0.68 : 0.6
}

interface Tile {
  key: string
  categoryId: number
  name: string
  minor: number
  share: number
  /** null when there is nothing to compare, or the category is new this month. */
  pct: number | null
  isNew: boolean
  band: Band | null
}

/**
 * Spend by category as a map of tiles: the more went on a category, the bigger its tile, and the colour says how it moved against
 * the month before (red for more, green for less, plain for about the same). Each tile also says it in words with an arrow, so the
 * colour never carries it alone. Tap a tile to see those expenses.
 */
export function CategoryHeatmap({ totals, categoryById, currency, changes, hasPrevious, previousLabel, partial, onPick }: Props) {
  const [watch, seen] = useSeen()
  const grand = totals.reduce((a, t) => a + t.totalMinor, 0)
  if (grand <= 0) return null

  const money = (m: number) => formatMoney(m, currency)
  const changeOf = new Map(changes.map((c) => [c.categoryId, c]))

  const tiles: Tile[] = totals
    .filter((t) => t.totalMinor > 0)
    .map((t) => {
      const cat = categoryById.get(t.categoryId)
      // A part of a category (the EMIs inside Bills) has no figure of its own for the month before, so it is plain.
      const compared = hasPrevious && t.key === undefined
      const c = compared ? changeOf.get(t.categoryId) : undefined
      const previous = c ? c.previousMinor : undefined
      const isNew = compared && c !== undefined && previous === 0
      const pct = compared && c && previous ? Math.round((c.deltaMinor / previous) * 100) : compared && !c ? 0 : null
      return {
        key: t.key ?? String(t.categoryId),
        categoryId: t.categoryId,
        name: t.name ?? cat?.name ?? 'No category',
        minor: t.totalMinor,
        share: t.totalMinor / grand,
        pct,
        isNew,
        band: pct === null ? null : bandOf(pct),
      }
    })

  const aspect = mapAspect(tiles.length)
  const rects = layoutTreemap(tileAreas(tiles.map((t) => t.minor)), aspect)

  const moved = (t: Tile) => (t.pct === null ? null : t.pct === 0 ? 'no change' : `${t.pct > 0 ? 'up' : 'down'} ${Math.abs(t.pct)}%`)
  const label = (t: Tile) =>
    [t.name, money(t.minor), `${formatShare(t.share)} of the spending`, t.isNew ? `new since ${previousLabel}` : moved(t) && `${moved(t)} on ${previousLabel}`].filter(Boolean).join(', ')

  // The one thing worth saying about it: what rose most, or else what fell most.
  const rises = tiles.filter((t) => t.pct !== null && t.pct >= 10).map((t) => ({ t, d: changeOf.get(t.categoryId)?.deltaMinor ?? 0 })).sort((a, b) => b.d - a.d)
  const falls = tiles.filter((t) => t.pct !== null && t.pct <= -10).map((t) => ({ t, d: changeOf.get(t.categoryId)?.deltaMinor ?? 0 })).sort((a, b) => a.d - b.d)
  const over = partial ? `, over the same days` : ''
  const insight = !hasPrevious
    ? `There is no spending in ${previousLabel} to compare with yet, so every tile is plain. Once there is, red shows what went up and green what went down.`
    : rises.length > 0
      ? `${rises[0].t.name} is up ${rises[0].t.pct}% on ${previousLabel}${over}, the biggest rise.`
      : falls.length > 0
        ? `${falls[0].t.name} is down ${Math.abs(falls[0].t.pct!)}% on ${previousLabel}${over}, the biggest fall.`
        : `Nothing moved much against ${previousLabel}${over}.`

  return (
    <div ref={watch} data-seen={seen} className="when-seen">
      <div data-heatmap role="list" aria-label="Spending by category, biggest first, coloured by change" className="relative w-full overflow-hidden rounded-2xl" style={{ aspectRatio: `${aspect}` }}>
        {tiles.map((t, i) => {
          const r = rects[i]
          const tone = t.band ? TONE[t.band] : PLAIN
          // The name is always there. The amount and how it moved come where the tile has room for them, and the full reading is
          // still there for a screen reader.
          const roomy = r.w > 0.3 && r.h > 0.15
          const some = r.w > 0.2 && r.h > 0.1
          const change = t.isNew ? 'New' : t.pct === 0 ? 'Same' : t.pct === null ? null : `${Math.abs(t.pct)}%`
          const content = (
            <span className={`flex size-full flex-col justify-between overflow-hidden text-left leading-tight ${r.w > 0.3 ? 'p-2' : 'p-1.5'}`}>
              <span className={`line-clamp-2 break-words font-semibold ${roomy ? 'text-[0.9375rem]' : r.w > 0.34 ? 'text-sm' : r.w > 0.3 ? 'text-xs' : 'text-[0.6875rem]'}`}>{t.name}</span>
              {(roomy || some) && (
                <span className="flex min-w-0 flex-col">
                  {roomy && <span className="num truncate text-sm opacity-90">{money(t.minor)}</span>}
                  {change && (
                    <span className="flex items-center gap-0.5 text-sm font-semibold">
                      {!t.isNew && t.pct !== 0 && <Icon name={t.pct! > 0 ? 'arrowUp' : 'arrowDown'} size={13} weight={2.5} />}
                      {change}
                    </span>
                  )}
                </span>
              )}
            </span>
          )
          const place: CSSProperties = { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }
          const look = { background: tone.bg, color: tone.fg, '--d': `${i * 70}ms` } as CSSProperties
          return (
            <div key={t.key} role="listitem" data-tile={t.key} data-band={t.band ?? 'none'} className="absolute p-[1.5px]" style={place}>
              {onPick ? (
                <button type="button" aria-label={`${label(t)}. Show these expenses`} onClick={() => onPick(t.categoryId)} className="row-in size-full overflow-hidden rounded-xl active:opacity-80" style={look}>
                  {content}
                </button>
              ) : (
                <div aria-label={label(t)} role="img" className="row-in size-full overflow-hidden rounded-xl" style={look}>
                  {content}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <ul aria-label="What the colours mean" className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-ink-2">
        {BANDS.map((b) => (
          <li key={b} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-[4px] shadow-[0_0_0_1px_var(--ring)]" style={{ background: TONE[b].bg }} />
            {TONE[b].key}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-ink-2">
        {`Biggest spend first, top left. Sizes are eased so every name can be read.${hasPrevious ? ` Colour is the change against ${previousLabel}${over}.` : ''}`}
      </p>

      <p className="mt-3 rounded-2xl bg-surface-2 p-3.5 text-[0.9375rem] leading-snug text-ink-2">{insight}</p>
    </div>
  )
}
