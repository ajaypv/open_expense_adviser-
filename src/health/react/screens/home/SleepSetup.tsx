import { useState } from 'react'
import { RiCheckboxCircleFill, RiCheckboxBlankCircleLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { SLEEP_SETUP, setSleepSetupChecked, sleepSetupChecked, type SleepSetupId } from '../../../data/info'
import { errText } from '../../../core/util'

export function SleepSetup() {
  const [, redraw] = useState(0)
  const [error, setError] = useState('')
  let selected: SleepSetupId[] = []
  let readError = ''
  try {
    selected = sleepSetupChecked()
  } catch (e) {
    readError = `Could not read the checklist: ${errText(e)}`
  }
  const toggle = (id: SleepSetupId) => {
    try {
      setSleepSetupChecked(id, !selected.includes(id))
      setError('')
      redraw((value) => value + 1)
    } catch (e) {
      setError(`Could not save the checklist: ${errText(e)}`)
    }
  }
  return (
    <BouncyAccordion classNames={{ item: 'border border-border-button-default bg-transparent', trigger: 'h-auto min-h-14 gap-2 px-3 py-3 text-start focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring', title: 'whitespace-normal text-body-2-medium text-text-primary', description: 'px-0 pb-0' }} items={[{
      id: 'sleep-setup',
      title: 'Sleep, phone and home checklist',
      description: <div className="flex flex-col gap-2">
        {!readError && <p aria-live="polite" className="text-body-2-medium text-text-primary">{selected.length} of {SLEEP_SETUP.length} checked</p>}
        <p className="text-caption-1-regular text-text-secondary">Optional ideas. Checking an item won’t change your phone settings.</p>
        {SLEEP_SETUP.map((item) => (
          <Button key={item.id} variant="ghost" aria-pressed={selected.includes(item.id)} disabled={Boolean(readError)} onClick={() => toggle(item.id)}
            className="h-auto min-h-11 w-full justify-start whitespace-normal px-2 text-start text-body-2-regular text-text-primary outline-none aria-pressed:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            {selected.includes(item.id) ? <RiCheckboxCircleFill aria-hidden="true" className="size-5 shrink-0" /> : <RiCheckboxBlankCircleLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />}<span>{item.label}</span>
          </Button>
        ))}
        {(readError || error) && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error || readError}</p>}
      </div>,
    }]} />
  )
}
