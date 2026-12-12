import { FollowButton } from '../components/motion/follow-button'
import { haptics } from '../health/core/haptics'
import { sounds } from '../health/core/sounds'
import { useConnect } from './store'

/** beUI's Follow Button as a wave: Wave, then Waved. Pressing Waved takes it back. It never says more than that until the other person waves back. */
export function WaveButton({ id, name, className = '' }: { id: string; name: string; className?: string }) {
  const { waved, toggleWave } = useConnect()
  return (
    <FollowButton
      className={`ai-scope shrink-0 ${className}`}
      name={name}
      sound={sounds.enabled()}
      labels={{ follow: 'Wave', following: 'Waved', unfollow: 'Take back', followName: 'Wave at {name}' }}
      following={waved.has(id)}
      onFollowingChange={(on) => {
        haptics.tap()
        toggleWave(id, on)
      }}
    />
  )
}

/** The same button for a plan: Join, then Going. */
export function JoinButton({ id, title, className = '' }: { id: string; title: string; className?: string }) {
  const { joined, toggleJoin } = useConnect()
  return (
    <FollowButton
      className={`ai-scope shrink-0 ${className}`}
      name={title}
      sound={sounds.enabled()}
      labels={{ follow: 'Join', following: 'Going', unfollow: 'Leave', followName: 'Join {name}' }}
      following={joined.has(id)}
      onFollowingChange={(on) => {
        haptics.tap()
        toggleJoin(id, on)
      }}
    />
  )
}
