import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BTN, INPUT } from '@/lib/look'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { apiKey, modelOverride } from '../../data/gemini'
import { useHealthUi } from '../HealthUi'

/**
 * Asks for the Gemini key where it is needed (the food page, the chat). The key is the person's own, kept only on this phone. The
 * full settings, with the option to remove the key, are in More, and a link goes there.
 */
export function KeyBox({ lead, withModel = false, onSaved }: { lead: string; /** Also ask for a model name (optional). */ withModel?: boolean; onSaved: () => void }) {
  const { setTab, closeSheet } = useHealthUi()
  const [key, setKey] = useState('')
  const [model, setModel] = useState(() => modelOverride.get())

  function save() {
    const k = key.trim()
    if (!k && !apiKey.get()) {
      toast('Paste your key first')
      return
    }
    if (k) apiKey.set(k)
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
      <Input type="password" autoComplete="off" aria-label="Gemini API key" placeholder="Gemini API key (free at aistudio.google.com/apikey)" value={key} onChange={(e) => setKey(e.target.value)} className={INPUT} />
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
            setTab('more')
            closeSheet()
          }}
        >
          Open More
        </Button>
      </div>
    </form>
  )
}
