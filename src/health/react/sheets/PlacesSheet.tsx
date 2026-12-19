/**
 * Time at places, from the phone's location in the background. Stays of five minutes or more are worked out on the phone, grouped
 * by where they were, and added up for the range the screens show. Places stay unnamed until you name them (Home, Work, Gym).
 * Nothing is sent anywhere and no address lookup or map is used, so no map tiles are fetched either: a list is the whole display.
 * In a browser (and anywhere without the Android app) the screen says tracking is not available.
 */
import { useState } from 'react'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { rangeFrom } from '../../core/store'
import { DEMO, NATIVE, errText, time } from '../../core/util'
import { fmtMinutes } from '../../data/metrics'
import * as Places from '../../data/places'
import { HealthIcon } from '../../ui/HealthIcon'
import { useHealth } from '../HealthProvider'
import { HButton, HCard, HCardHead, HMeter, HSheet } from '../ui'
import { Field, Small } from '../screens/more/common'
import { inputClass } from '../screens/more/formUtil'
import { ensurePlaces, useMinute } from '../screens/more/placesInit'
import type { SheetViewProps } from './index'

ensurePlaces()

const SUGGESTIONS = ['Home', 'Work', 'Gym', 'Cafe']
const available = NATIVE || DEMO

async function enable() {
  if (!available) {
    toast('Place tracking only works in the Android app.')
    return
  }
  try {
    await Places.startTracking(requestRefresh, (m) => toast(m))
    toast('Place tracking is on. Keep the app in your recent apps.')
  } catch (e) {
    toast(`Could not start: ${errText(e)}`)
  }
  requestRefresh()
}

/** "Right now": where you are if a stay has begun, or that you are on the move. */
function HereCard({ labels, now }: { labels: Map<string, string>; now: number }) {
  const here = Places.now(now)
  return (
    <HCard>
      <HCardHead icon="pin" label="Right now" tone="var(--h-body)" />
      {here ? (
        <>
          <p className="mt-1.5 text-lg font-semibold text-ink">{here.row ? labels.get(here.row.key) : 'New place'}</p>
          <p className="text-sm text-ink-2">{`since ${time(new Date(here.since).toISOString())} · ${fmtMinutes((now - here.since) / 60_000)}`}</p>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-lg font-semibold text-ink">On the move</p>
          <p className="text-sm text-ink-2">A place counts once you stay 5 minutes</p>
        </>
      )}
    </HCard>
  )
}

function NameSheet({ row, onClose }: { row: Places.Row; onClose: () => void }) {
  const [name, setName] = useState(row.name ?? '')
  const save = () => {
    Places.saveName({ place: row.place, lat: row.lat, lon: row.lon }, name)
    haptics.tap()
    onClose()
    requestRefresh()
  }
  return (
    <HSheet open onClose={onClose} title={row.name ? 'Rename place' : 'Name this place'}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Small>Visits within about 120 m of here will use this name. Clear the name and save to forget it.</Small>
        <Field id="place-name" label="Place name">
          <input id="place-name" type="text" maxLength={40} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example Home" className={inputClass} />
        </Field>
        <div role="group" aria-label="Suggested names" className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => setName(s)} className="min-h-11 rounded-full bg-surface-2 px-4 font-medium text-ink active:opacity-80">
              {s}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <HButton type="submit" className="flex-1">
            Save
          </HButton>
          <HButton tone="soft" className="flex-1" onClick={onClose}>
            Cancel
          </HButton>
        </div>
      </form>
    </HSheet>
  )
}

export default function PlacesSheet({ onClose }: SheetViewProps) {
  const { days, version } = useHealth()
  const now = useMinute()
  const [naming, setNaming] = useState<Places.Row | null>(null)
  const [confirming, setConfirming] = useState(false)
  // `days` and `version` change when the range or the places do: the figures below are worked out again.
  void days
  void version
  const rows = Places.state.enabled ? Places.totals(rangeFrom(now), now) : []
  const labels = Places.labelRows(rows)
  const max = rows[0]?.ms ?? 1

  return (
    <HSheet open onClose={onClose} title="Places" variant="page">
      <div className="flex flex-col gap-3">
        {!Places.state.enabled ? (
          <HCard>
            <HCardHead icon="pin" label="Where your time goes" tone="var(--h-body)" />
            <p className="mt-1.5 text-lg font-semibold text-ink">Home, work, gym…</p>
            <p className="text-ink-2">
              See how long you spend at each place. It runs in the background with a notification, works out places on this phone only, and is accurate to a few minutes.
            </p>
            {!available && <p className="mt-2 font-medium text-ink">Place tracking only works in the Android app. In a browser it is not available.</p>}
            <HButton
              className="mt-3 w-full"
              disabled={!available}
              onClick={() => {
                void enable()
              }}
            >
              Turn on place tracking
            </HButton>
          </HCard>
        ) : (
          <>
            <HereCard labels={labels} now={now} />
            {rows.length ? (
              <HCard>
                <HCardHead icon="pin" label="Time at each place" />
                <ul aria-label="Places" className="mt-1 divide-y divide-line">
                  {rows.map((r) => {
                    const label = labels.get(r.key)!
                    const sub = [`${r.visits} ${r.visits === 1 ? 'visit' : 'visits'}`, r.hint ?? ''].filter(Boolean).join(' · ')
                    return (
                      <li key={r.key}>
                        <button
                          type="button"
                          aria-label={`${label}, ${fmtMinutes(r.ms / 60_000)}. ${r.name ? 'Rename' : 'Name'} this place`}
                          onClick={() => {
                            haptics.tap()
                            setNaming(r)
                          }}
                          className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left active:opacity-70"
                        >
                          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                            <HealthIcon name={r.name ? 'pin' : 'help'} size={20} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-ink">{label}</b>
                            <span className="block text-sm text-ink-2">{sub}</span>
                            <span className="mt-1.5 block">
                              <HMeter label={`${label}, share of your time`} fraction={Math.max(0.04, r.ms / max)} tone="var(--h-body)" />
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-ink">{fmtMinutes(r.ms / 60_000)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <Small>Tap a place to name or rename it.</Small>
              </HCard>
            ) : (
              <HCard>
                <p className="text-ink-2">
                  No stays of 5 minutes or more in this range yet. Keep the app open in your recent apps and the places will appear as you move around.
                </p>
              </HCard>
            )}

            <details className="px-1">
              <summary className="min-h-11 cursor-pointer font-medium text-ink-2">Place tracking settings</summary>
              {confirming ? (
                <div role="alert" className="flex flex-col gap-2 pb-2">
                  <p className="text-ink">Delete all saved places and visit history from this phone?</p>
                  <div className="flex gap-2">
                    <HButton
                      className="flex-1"
                      onClick={() => {
                        Places.clearAll()
                        setConfirming(false)
                        requestRefresh()
                        toast('Place history deleted')
                      }}
                    >
                      Delete
                    </HButton>
                    <HButton tone="soft" className="flex-1" onClick={() => setConfirming(false)}>
                      Keep
                    </HButton>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 pb-2">
                  <HButton
                    tone="soft"
                    className="flex-1"
                    onClick={() => {
                      void Places.stopTracking().then(() => {
                        requestRefresh()
                        toast('Place tracking is off')
                      })
                    }}
                  >
                    Stop tracking
                  </HButton>
                  <HButton tone="soft" className="flex-1" onClick={() => setConfirming(true)}>
                    Delete place history
                  </HButton>
                </div>
              )}
            </details>
          </>
        )}
        <div className="px-1 pb-6">
          <Small>Places are worked out from your phone&rsquo;s location, on the phone. No address lookup, no map and nothing uploaded.</Small>
        </div>
      </div>
      {naming && <NameSheet key={naming.key} row={naming} onClose={() => setNaming(null)} />}
    </HSheet>
  )
}
