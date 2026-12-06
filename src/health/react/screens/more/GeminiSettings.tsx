import { useState } from 'react'
import { requestRefresh } from '../../../core/events'
import { toast } from '../../../core/notify'
import { apiKey, modelOverride } from '../../../data/gemini'
import { HButton, HCard, HCardHead } from '../../ui'
import { Field, Small } from './common'
import { inputClass } from './formUtil'

/**
 * The Gemini key. Calories from a photo or a web search, the chat and the day's AI summary are all made by Google Gemini with the person's
 * own free API key, which stays in this phone's storage. Says plainly what is sent to Google.
 */
export function GeminiSettings() {
  const [has, setHas] = useState(() => !!apiKey.get())
  const [editing, setEditing] = useState(false)
  const [key, setKey] = useState('')
  const [model, setModel] = useState(() => modelOverride.get())

  function save() {
    const k = key.trim()
    if (!k && !apiKey.get()) {
      toast('Paste your key first')
      return
    }
    if (k) apiKey.set(k)
    modelOverride.set(model)
    setHas(true)
    setEditing(false)
    setKey('')
    toast('Saved on this phone')
    requestRefresh()
  }

  return (
    <HCard>
      <HCardHead icon="sparkles" label="Gemini key" />
      <p className="mt-1.5 font-semibold text-ink">{has ? 'A key is saved on this phone' : 'No key yet'}</p>
      {has && modelOverride.get() && <Small>{`Model: ${modelOverride.get()}`}</Small>}
      <div className="mt-2">
        <Small>
          Calories are estimated, and the chat and the day&rsquo;s summary are written, by Google Gemini with your own free API key from aistudio.google.com/apikey, saved only on this phone. On the free plan Google may use what you send, including photos, to improve its products, and people may read it, so avoid photos of other people or anything private. Calorie estimates from a photo or a description are approximate. The photos of your meals are kept only on this phone.
        </Small>
      </div>
      {editing ? (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <Field id="gemini-key" label="Gemini API key">
            <input id="gemini-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={has ? 'Paste a new key to replace it' : 'Paste your key'} className={inputClass} />
          </Field>
          <Field id="gemini-model" label="Gemini model" hint="Optional. Leave empty and the app picks one your key can use.">
            <input id="gemini-model" type="text" autoComplete="off" value={model} onChange={(e) => setModel(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex gap-2">
            <HButton type="submit" className="flex-1">
              Save
            </HButton>
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                setEditing(false)
                setKey('')
              }}
            >
              Cancel
            </HButton>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex gap-2">
          <HButton tone="soft" className="flex-1" onClick={() => setEditing(true)}>
            {has ? 'Change key' : 'Add Gemini key'}
          </HButton>
          {has && (
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                apiKey.clear()
                setHas(false)
                setModel('')
                requestRefresh()
                toast('Key removed from this phone')
              }}
            >
              Remove key
            </HButton>
          )}
        </div>
      )}
    </HCard>
  )
}
