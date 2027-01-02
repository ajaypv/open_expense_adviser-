import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { createLaunchSplash } from './ui/launchSplash'
import { hideNativeSplash } from './ui/nativeSplash'

const launch = createLaunchSplash(document.querySelector<HTMLDialogElement>('#launch-splash')!)
// The phone's own start-up screen hands over to the page's opening as soon as that is painted.
hideNativeSplash()

const Root = import.meta.env.DEV && new URLSearchParams(location.search).get('demo') === 'whoop'
  ? lazy(() => import('./health/react/screens/whoop/WhoopPreview'))
  : lazy(async () => {
      if (import.meta.env.DEV && new URLSearchParams(location.search).has('financedemo')) {
        const { seedFinanceDemo } = await import('./data/financeDemo')
        await seedFinanceDemo()
      }
      return import('./App.tsx')
    })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary onError={launch.dismiss}>
      <Suspense fallback={<p role="status" className="p-5 text-body-regular text-text-primary">Opening app...</p>}>
        <Root onReady={launch.ready} />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)
