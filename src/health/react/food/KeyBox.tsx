import { useState } from 'react'
import { requestRefresh } from '../../core/events'
import { toast } from '../../core/notify'
import { apiKey, modelOverride } from '../../data/gemini'
import { field } from '../../../screens/settings/parts'
import { useHealthUi } from '../HealthUi'
import { HButton } from '../ui'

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
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <p className="text-ink">{lead}</p>
      <input type="password" autoComplete="off" aria-label="Gemini API key" placeholder="Gemini API key (free at aistudio.google.com/apikey)" value={key} onChange={(e) => setKey(e.target.value)} className={field} />
      {withModel && (
        <input type="text" autoComplete="off" aria-label="Gemini model" placeholder="Model (optional, leave empty for automatic)" value={model} onChange={(e) => setModel(e.target.value)} className={field} />
      )}
      <div className="flex flex-wrap gap-2">
        <HButton type="submit">Save key</HButton>
        <HButton
          tone="soft"
          onClick={() => {
            setTab('more')
            closeSheet()
          }}
        >
          Open More
        </HButton>
      </div>
    </form>
  )
}
