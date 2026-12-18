import { UserRound } from 'lucide-react'
import { useId, useState } from 'react'
import { useLivePlace } from '../connect/livePlace'

const KEY = 'profile.name'
const readName = () => {
  try {
    return localStorage.getItem(KEY)?.trim() || ''
  } catch {
    return ''
  }
}

/**
 * The top of the Profile, the same in Money and in Health: a round picture (the first letter of your name, or a person until you give one), your name,
 * which you can change by pressing it, and where you are, from the weather lookup when that is on. The name is only kept on this phone.
 */
export function ProfileHero() {
  const [name, setName] = useState(readName)
  const [editing, setEditing] = useState(false)
  const place = useLivePlace()
  const city = place.enabled && place.live ? place.live.name : null
  const id = useId()
  const save = (value: string) => {
    const v = value.trim().slice(0, 30)
    setName(v)
    setEditing(false)
    try {
      localStorage.setItem(KEY, v)
    } catch {
      /* not kept */
    }
  }
  return (
    <section aria-label="You" className="mt-4 flex items-center gap-4">
      <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[1.75rem] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--ring)]">
        {name ? name[0].toUpperCase() : <UserRound size={28} strokeWidth={1.75} />}
      </span>
      <div className="min-w-0 flex-1">
        {editing ? (
          <>
            <label htmlFor={id} className="sr-only">
              Your name
            </label>
            <input
              id={id}
              autoFocus
              defaultValue={name}
              maxLength={30}
              placeholder="Your name"
              onBlur={(e) => save(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') setEditing(false)
              }}
              className="min-h-11 w-full rounded-xl bg-surface-2 px-3 text-[1.25rem] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--ring)]"
            />
          </>
        ) : (
          <button type="button" onClick={() => setEditing(true)} aria-label={name ? `Your name, ${name}. Change it` : 'Add your name'} className="block max-w-full truncate rounded-lg text-left active:opacity-70">
            <span className="type-title block truncate">{name || 'Add your name'}</span>
          </button>
        )}
        <p className="mt-0.5 truncate text-sm text-ink-2">{city ? city : 'On this phone only'}</p>
      </div>
    </section>
  )
}
