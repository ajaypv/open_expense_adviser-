import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '../../core/notify'
import { errText } from '../../core/util'
import type { LineAudio } from '../../data/dayLine'
import { gatewayKey } from '../../data/gemini'
import { soundOf } from '../../data/quoteSound'

/** The one that is playing now: starting another stops it, so there is only ever one voice. */
let current: { stop: () => void } | null = null

/**
 * Plays a sound and says so: `playing` while it is heard, `busy` while a quote's voice is being made. `play` takes a sound that is already made,
 * `say` takes a quote (its id and words) and uses the kept sound or makes one. Starting one stops the other, leaving the screen stops it, and a
 * second press (`toggle`) stops it. Without the AI Gateway key a quote with no kept sound shows a note and nothing is made.
 */
export function useSpeaker() {
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const player = useRef<{ el: HTMLAudioElement; url: string } | null>(null)
  const token = useRef(0)

  const stop = useCallback(() => {
    token.current++
    const p = player.current
    if (p) {
      p.el.pause()
      URL.revokeObjectURL(p.url)
      player.current = null
    }
    if (current?.stop === stop) current = null
    setPlaying(false)
    setBusy(false)
  }, [])
  useEffect(() => stop, [stop])

  const play = useCallback((a: LineAudio) => {
    current?.stop()
    current = { stop }
    const mine = ++token.current
    const url = URL.createObjectURL(new Blob([a.data], { type: a.type }))
    const el = new Audio(url)
    player.current = { el, url }
    el.onended = stop
    el.onerror = stop
    setBusy(false)
    setPlaying(true)
    el.play().catch(() => {
      if (token.current === mine) stop()
      toast('Could not play the sound.')
    })
  }, [stop])

  /** Reads a quote aloud. `quiet` keeps the note about a missing key and about failures to itself (an automatic read does not nag). */
  const say = useCallback(async (id: string, text: string, quiet = false) => {
    if (!gatewayKey.get()) {
      if (!quiet) toast('Add your AI Gateway key to hear this read aloud.')
      return
    }
    current?.stop()
    current = { stop }
    const mine = ++token.current
    setBusy(true)
    try {
      const a = await soundOf(id, text)
      // Stopped, or something else started, while it was being made: it is kept, but not played.
      if (token.current !== mine) return
      play(a)
    } catch (e) {
      if (token.current === mine) {
        stop()
        if (!quiet) toast(`Could not read this aloud. ${errText(e)}`)
      }
    }
  }, [play, stop])

  const toggle = useCallback((again: () => void) => {
    if (playing || busy) stop()
    else again()
  }, [playing, busy, stop])

  return { playing, busy, play, say, stop, toggle }
}
