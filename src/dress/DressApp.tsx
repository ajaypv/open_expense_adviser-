import { useEffect } from 'react'
import { handleNativeBack } from '../native/back'
import { ModeSwitch } from '../ui/ModeSwitch'
import { SwipeToDress } from './SwipeToDress'
import './dress.css'

export default function DressApp({ onReady }: { onReady?: () => void }) {
  useEffect(() => handleNativeBack(), [])
  useEffect(() => {
    onReady?.()
  }, [onReady])

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#F5F3EF] text-[#161616]">
      <SwipeToDress headerRight={<ModeSwitch />} />
    </div>
  )
}
