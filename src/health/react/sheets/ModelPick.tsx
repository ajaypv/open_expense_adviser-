import { useState } from 'react'
import { ModelSelector, ModelSelectorContent, ModelSelectorEmpty, ModelSelectorGroup, ModelSelectorInput, ModelSelectorItem, ModelSelectorList, ModelSelectorName, ModelSelectorTrigger } from '@/components/ai-elements/model-selector'
import { PromptInputButton } from '@/components/ai-elements/prompt-input'
import { CheckIcon } from 'lucide-react'
import { haptics } from '../../core/haptics'
import { GATEWAY_PICKER, GEMINI_MODELS, gatewayKey, gatewayModel, modelOverride } from '../../data/gemini'
import { StrandsIcon } from '../../ui/StrandsIcon'

const COMPANY: Record<string, string> = { google: 'Google', openai: 'OpenAI', anthropic: 'Anthropic', stealth: 'Free (early test)', recursive: 'Free: Recursive', reflection: 'Free: Reflection', nvidia: 'Free: NVIDIA' }

/** Which Gemini model answers: the automatic pick (the newest this key can use), or one of the usual ones. */
export function ModelPick({ onOpenChange }: { onOpenChange?: (open: boolean) => void } = {}) {
  const [open, setOpen] = useState(false)
  const setPickerOpen = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
  }
  // With an AI Gateway key the picker is the gateway's models; without, Gemini's own.
  const gateway = !!gatewayKey.get()
  const [model, setModel] = useState(() => (gateway ? gatewayModel.get() : modelOverride.get()))
  const choose = (id: string) => {
    if (model !== id) haptics.select()
    if (gateway) gatewayModel.set(id)
    else modelOverride.set(id)
    setModel(id)
    setPickerOpen(false)
  }
  // The gateway's models are grouped by the company that makes them (the part before the slash); Gemini's own are one group.
  const groups: [string, string[]][] = gateway
    ? Object.entries(
        GATEWAY_PICKER.reduce<Record<string, string[]>>((acc, id) => {
          const c = id.split('/')[0]
          ;(acc[c] ??= []).push(id)
          return acc
        }, {}),
      ).map(([c, ids]): [string, string[]] => [COMPANY[c] ?? c, ids])
    : [['Gemini', ['', ...GEMINI_MODELS]]]
  return (
    <ModelSelector open={open} onOpenChange={setPickerOpen}>
      <ModelSelectorTrigger asChild>
        <PromptInputButton aria-label="Choose the model" className="h-10 rounded-full bg-surface-2 px-3.5">
          <StrandsIcon size={16} />
          <ModelSelectorName className="max-w-[7.5rem] truncate">{(model || 'Automatic').split('/').pop()}</ModelSelectorName>
        </PromptInputButton>
      </ModelSelectorTrigger>
      <ModelSelectorContent title={gateway ? 'AI Gateway model' : 'Gemini model'}>
        <ModelSelectorInput placeholder="Search models…" />
        <ModelSelectorList>
          <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
          {groups.map(([heading, ids]) => (
            <ModelSelectorGroup heading={heading} key={heading}>
              {ids.map((id) => (
                <ModelSelectorItem
                  key={id || 'auto'}
                  value={id || 'automatic'}
                  onSelect={() => choose(id)}
                  onClick={() => choose(id)}
                >
                  <ModelSelectorName>{id ? id.split('/').pop() : 'Automatic (newest this key can use)'}</ModelSelectorName>
                  {model === id ? <CheckIcon className="ml-auto size-4" /> : <span className="ml-auto size-4" />}
                </ModelSelectorItem>
              ))}
            </ModelSelectorGroup>
          ))}
        </ModelSelectorList>
      </ModelSelectorContent>
    </ModelSelector>
  )
}
