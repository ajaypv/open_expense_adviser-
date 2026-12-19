import { ProjectFolder } from '@/components/motion/project-folder'
import { formatMoney } from '../db/money'
import type { Category, Transaction } from '../db/schema'
import type { CategoryTotal } from '../insights/aggregates'
import { categoryIcon } from './categoryIcon'
import { FolderCard } from './FolderCard'
import { Icon } from './Icon'

const FOLDERS = 4
const dateLabel = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric' })
}

/**
 * The month's biggest categories, each as a folder in a row you swipe along: the name and what it came to on the front, and the latest
 * things spent in it as the cards that fan out, then all of them (up to five) when it is opened.
 */
export function CategoryFolders({ txs, totals, categoryById, currency }: { txs: Transaction[]; totals: CategoryTotal[]; categoryById: Map<number, Category>; currency: string }) {
  const folders = totals.filter((t) => t.key === undefined).slice(0, FOLDERS)
  if (folders.length === 0) return null
  return (
    <section aria-label="Categories as folders" className="mt-6">
      {/* A row that scrolls sideways keeps its own drag, so it does not turn the Home page. */}
      <div data-no-pager className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {folders.map((t) => {
          const cat = categoryById.get(t.categoryId)
          const name = cat?.name ?? 'No category'
          const color = cat?.color ?? 'var(--other)'
          const latest = txs
            .filter((x) => x.categoryId === t.categoryId)
            .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
          return (
            <div key={t.categoryId} className="snap-start">
              <ProjectFolder
                title={name}
                description={formatMoney(t.totalMinor, currency)}
                itemLabel="expense"
                count={latest.length}
                ariaLabel={`${name}: ${formatMoney(t.totalMinor, currency)} in ${latest.length} ${latest.length === 1 ? 'expense' : 'expenses'}. Open to see the latest.`}
                previews={latest.slice(0, 5).map((x) => ({
                  id: String(x.id),
                  content: <FolderCard icon={<Icon name={categoryIcon(name)} size={20} />} hue={color} title={x.merchant || x.note || name} sub={dateLabel(x.date)} tail={formatMoney(x.amountMinor, currency)} />,
                }))}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}
