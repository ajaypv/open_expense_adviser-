import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2Icon, SquareIcon, Volume2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import type { LineAudio } from '../../../data/dayLine'
import { gatewayKey } from '../../../data/gemini'
import { speakLine, speechText, speechVoice } from '../../../data/lineAudio'

/** The sounds made so far in this visit, newest last, so listening to an answer again does not make (and pay for) it again. */
const made = new Map<string, LineAudio>()
const KEEP = 8

/** The one that is playing now: starting another stops it. */
let playing: { stop: () => void } | null = null

/**
 * A button under an answer of the Coach that reads it aloud. The voice is made only when it is pressed, never by itself: the text of the
 * answer (without its markdown) goes to the AI Gateway's speech model, in the voice chosen under More, and the sound is played; pressing
 * again stops it. A sound made once is kept for the rest of the visit. It needs the Gateway key (a Gemini key cannot make speech).
 */
export function ListenButton({ text }: { text: string }) {
  const [busy, setBusy] = useState(false)
  const [on, setOn] = useState(false)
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
    if (playing?.stop === stop) playing = null
    setOn(false)
    setBusy(false)
  }, [])
  useEffect(() => stop, [stop])

  const play = (a: LineAudio) => {
    const url = URL.createObjectURL(new Blob([a.data], { type: a.type }))
    const el = new Audio(url)
    player.current = { el, url }
    el.onended = stop
    el.onerror = stop
    setOn(true)
    el.play().catch(() => {
      stop()
      toast('Could not play the sound.')
    })
  }

  const press = async () => {
    haptics.tap()
    if (on || busy) return stop()
    if (!gatewayKey.get()) {
      toast('Add your AI Gateway key to hear answers read aloud.')
      return
    }
    const words = speechText(text)
    if (!words) return
    // Whatever else is playing stops: one voice at a time.
    playing?.stop()
    playing = { stop }
    const voice = speechVoice()
    const id = `${voice}|${words}`
    const mine = ++token.current
    const have = made.get(id)
    if (have) return play(have)
    setBusy(true)
    try {
      const a = await speakLine(words, voice)
      made.set(id, a)
      if (made.size > KEEP) made.delete(made.keys().next().value as string)
      // Stopped, or another answer started, while it was being made: it is kept, but not played.
      if (token.current !== mine) return
      setBusy(false)
      play(a)
    } catch (e) {
      if (token.current === mine) {
        stop()
        toast(`Could not read the answer aloud. ${errText(e)}`)
      }
    }
  }

  return (
    <Button type="button" size="sm" variant="ghost" className="-ml-2 w-fit gap-1.5 text-muted-foreground" aria-pressed={on || busy} aria-label={on || busy ? 'Stop listening' : 'Listen to this answer'} onClick={() => void press()}>
      {busy ? <Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : on ? <SquareIcon aria-hidden="true" /> : <Volume2Icon aria-hidden="true" />}
      {busy ? 'Getting the voice' : on ? 'Stop' : 'Listen'}
    </Button>
  )
}
