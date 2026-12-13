import { useEffect, useRef, useState } from 'react'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { errText } from '../../../core/util'
import { gatewayKey } from '../../../data/gemini'
import { VOICES, chosenVoice, setChosenVoice, speakLine, type VoiceGender, type VoiceId } from '../../../data/lineAudio'
import { HButton, HCard, HCardHead, HSegmented } from '../../ui'
import { Small } from './common'

const SAMPLE = 'Your steady week is paying off.'
const voiceOf = (id: VoiceId) => VOICES.find((v) => v.id === id)!

/**
 * Which voice reads the line of the day aloud (tap the line on Home): male or female, then which of that kind. The choice is kept on this
 * phone; the next sound made uses it, and a sound already kept in another voice is made again. "Hear it" says a short sample in the chosen voice
 * (not kept). Reading aloud goes through the AI Gateway, so it needs the gateway key above.
 */
export function VoiceSettings() {
  const [voice, setVoice] = useState<VoiceId>(chosenVoice)
  const [busy, setBusy] = useState(false)
  const player = useRef<{ el: HTMLAudioElement; url: string } | null>(null)
  const gender = voiceOf(voice).gender

  const stop = () => {
    const p = player.current
    if (!p) return
    p.el.pause()
    URL.revokeObjectURL(p.url)
    player.current = null
  }
  useEffect(() => stop, [])

  const pick = (id: VoiceId) => {
    setChosenVoice(id)
    setVoice(id)
    stop()
  }
  // Switching between male and female takes the first voice of that kind.
  const pickGender = (g: VoiceGender) => pick(VOICES.find((v) => v.gender === g)!.id)

  async function hear() {
    if (!gatewayKey.get()) {
      toast('Add your AI Gateway key above to hear the voice.')
      return
    }
    haptics.tap()
    stop()
    setBusy(true)
    try {
      const a = await speakLine(SAMPLE, voiceOf(voice).voice)
      const url = URL.createObjectURL(new Blob([a.data], { type: a.type }))
      const el = new Audio(url)
      player.current = { el, url }
      el.onended = stop
      await el.play()
    } catch (e) {
      stop()
      toast(`Could not play the voice. ${errText(e)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <HCard>
      <HCardHead icon="play" label="Voice for the AI" />
      <div className="mt-1.5">
        <Small>Reads the line of the day (tap it on Home) and your AI voice reminders. Choose who reads them.</Small>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <HSegmented<VoiceGender> label="Kind of voice" options={[['male', 'Male'], ['female', 'Female']]} value={gender} onChange={pickGender} />
        <HSegmented<VoiceId> label={`${gender === 'male' ? 'Male' : 'Female'} voice`} options={VOICES.filter((v) => v.gender === gender).map((v) => [v.id, v.name] as [VoiceId, string])} value={voice} onChange={pick} />
      </div>
      <div className="mt-3">
        <HButton tone="soft" className="w-full" disabled={busy} onClick={() => void hear()}>
          {busy ? 'Getting the voice…' : 'Hear it'}
        </HButton>
      </div>
    </HCard>
  )
}
