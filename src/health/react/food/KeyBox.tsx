import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BTN, INPUT } from '@/lib/look'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { apiKey, gatewayKey, modelOverride } from '../../data/gemini'
import { useHealthUi } from '../HealthUi'

/**
 * Asks for the Gemini key where it is needed (the food page, the chat). The key is the person's own, kept only on this phone. The
 * full settings, with the option to remove the key, are in More, and a link goes there.
 */
export function KeyBox({ lead, withModel = false, chat = false, onSaved }: { lead: string; /** Also ask for a model name (optional). */ withModel?: boolean; /** For the chat: a key that starts with vck_ is a Vercel AI Gateway key, anything else is a Gemini key. */ chat?: boolean; onSaved: () => void }) {
  const { setTab, closeSheet } = useHealthUi()
  const [key, setKey] = useState('')
  const [model, setModel] = useState(() => modelOverride.get())

  function save() {
    const k = key.trim()
    if (!k && !(chat ? gatewayKey.get() || apiKey.get() : apiKey.get())) {
      toast('Paste your key first')
      return
    }
    if (k && chat && /^vck_/.test(k)) gatewayKey.set(k)
    else if (k) apiKey.set(k)
    if (withModel) modelOverride.set(model)
    setKey('')
    toast('Key saved on this phone.')
    requestRefresh()
    onSaved()
  }

  return (
    <form
      className="ai-scope flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <p className="text-ink">{lead}</p>
      <Input type="password" autoComplete="off" aria-label={chat ? 'AI Gateway or Gemini API key' : 'Gemini API key'} placeholder={chat ? 'AI Gateway key (vck_…) or Gemini key' : 'Gemini API key (free at aistudio.google.com/apikey)'} value={key} onChange={(e) => setKey(e.target.value)} className={INPUT} />
      {withModel && (
        <Input type="text" autoComplete="off" aria-label="Gemini model" placeholder="Model (optional, leave empty for automatic)" value={model} onChange={(e) => setModel(e.target.value)} className={INPUT} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className={BTN} onClick={() => haptics.tap()}>
          Save key
        </Button>
        <Button
          type="button"
          variant="secondary"
          className={BTN}
          onClick={() => {
            haptics.tap()
            setTab('profile')
            closeSheet()
          }}
        >
          Open More
        </Button>
      </div>
    </form>
  )
}
