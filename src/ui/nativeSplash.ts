import { Capacitor } from '@capacitor/core'
import { SplashScreen } from '@capacitor/splash-screen'

/**
 * In the Android app, the phone shows its own start-up screen (the Capacitor splash screen) while the page loads. The page has an opening of
 * its own (the launch overlay, see launchSplash.ts), so the phone's screen is let go as soon as that has painted: one hand-over, with no
 * flash of the page behind it. In a browser there is nothing to hide. If this never runs, the splash goes by itself after
 * `launchShowDuration` (capacitor.config.ts).
 */
export function hideNativeSplash(): void {
  if (!Capacitor.isNativePlatform()) return
  // Two frames: the first lets the overlay be laid out, the second is when it has been drawn.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {
        /* already gone */
      })
    }),
  )
}
