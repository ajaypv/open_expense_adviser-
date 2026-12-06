import { useState } from 'react'
import { requestRefresh } from '../../../core/events'
import { toast } from '../../../core/notify'
import { gatewayKey, gatewayModel } from '../../../data/gemini'
import { HButton, HCard, HCardHead } from '../../ui'
import { ConnectionCheck } from '../ai/ConnectionCheck'
import { Field, Small } from './common'
import { inputClass } from './formUtil'

/**
 * The Vercel AI Gateway key for the chat. When it is saved the chat goes through the gateway (any model it offers); without it the chat
 * uses the Gemini key. The key stays in this phone's storage.
 */
export function GatewaySettings() {
  const [has, setHas] = useState(() => !!gatewayKey.get())
  const [editing, setEditing] = useState(false)
  const [key, setKey] = useState('')

  function save() {
    const k = key.trim()
    if (!k) {
      toast('Paste your key first')
      return
    }
    gatewayKey.set(k)
    setHas(true)
    setEditing(false)
    setKey('')
    toast('Saved on this phone')
    requestRefresh()
  }

  return (
    <HCard>
      <HCardHead icon="assistant" label="AI Gateway key (chat)" />
      <p className="mt-1.5 font-semibold text-ink">{has ? 'A gateway key is saved on this phone' : 'No gateway key'}</p>
      {has && <Small>{`Chat model: ${gatewayModel.get()}. Change it from the model button in the chat. If it fails, other models are tried.`}</Small>}
      {has && <ConnectionCheck className="mt-2" />}
      <div className="mt-2">
        <Small>
          The chat can use Vercel AI Gateway instead of Gemini. Paste a key that starts with vck_ and the chat sends your messages, and any photo or PDF you choose, to the gateway and the model provider behind it. Photos of meals and the day&rsquo;s summary still use your Gemini key.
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
          <Field id="gateway-key" label="AI Gateway API key">
            <input id="gateway-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={has ? 'Paste a new key to replace it' : 'vck_…'} className={inputClass} />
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
            {has ? 'Change key' : 'Add gateway key'}
          </HButton>
          {has && (
            <HButton
              tone="soft"
              className="flex-1"
              onClick={() => {
                gatewayKey.clear()
                setHas(false)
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
