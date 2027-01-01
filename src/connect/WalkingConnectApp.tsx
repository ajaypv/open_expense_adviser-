import { useEffect } from 'react'
import { handleNativeBack } from '../native/back'
import { ModeSwitch } from '../ui/ModeSwitch'
import { WalkingApp } from './WalkingApp'

export default function WalkingConnectApp({ onReady }: { onReady?: () => void }) {
  useEffect(() => handleNativeBack(), [])
  useEffect(() => {
    onReady?.()
  }, [onReady])

  return <WalkingApp headerRight={<ModeSwitch />} />
}
