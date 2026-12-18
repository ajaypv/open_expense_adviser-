import { useEffect } from 'react'
import { HealthUiProvider } from '../../HealthUi'
import '../../../health.css'
import WhoopHome from '../WhoopHome'
import { WHOOP_MOCK_DAYS } from './mockData'

export default function WhoopPreview({ onReady }: { onReady?: () => void }) {
  useEffect(() => {
    const previousTitle = document.title
    document.title = 'WHOOP mock preview - Alifebook'
    onReady?.()
    return () => { document.title = previousTitle }
  }, [onReady])

  function exitPreview() {
    const url = new URL(location.href)
    url.searchParams.delete('demo')
    location.assign(url.href)
  }

  return (
    <HealthUiProvider>
      <main data-palette="obsidian" className="whoop-preview health-root min-h-dvh w-full bg-background-secondary-default">
        <WhoopHome days={WHOOP_MOCK_DAYS} onExit={exitPreview} />
      </main>
    </HealthUiProvider>
  )
}
