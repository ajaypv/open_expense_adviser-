import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { createLaunchSplash } from './ui/launchSplash'
import { hideNativeSplash } from './ui/nativeSplash'

const launch = createLaunchSplash(document.querySelector<HTMLDialogElement>('#launch-splash')!)
// The phone's own start-up screen hands over to the page's opening as soon as that is painted.
hideNativeSplash()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary onError={launch.dismiss}>
      <App onReady={launch.ready} />
    </ErrorBoundary>
  </StrictMode>,
)
