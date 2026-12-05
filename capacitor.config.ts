import type { CapacitorConfig } from '@capacitor/cli'

// The Android app is the built web app (dist) inside a WebView. The data stays on the phone, as it does in the browser.
// The appId is the app's permanent identity on a phone: changing it later installs a second app instead of updating the first.
const config: CapacitorConfig = {
  appId: 'com.expensetracker.app',
  appName: 'Expense Tracker',
  webDir: 'dist',
  android: {
    // The page is served over https://localhost, so IndexedDB behaves as in a browser.
    backgroundColor: '#121314',
  },
  plugins: {
    LocalNotifications: {
      // The small shape in the status bar (android/.../drawable/ic_stat_notify.xml) and its colour, the blue of the app icon.
      smallIcon: 'ic_stat_notify',
      iconColor: '#3B86E8',
      // The sound for notifications before Android 8 (from 8 on it belongs to the channel, see src/reminders/channel.ts): res/raw/notify_chime.wav.
      sound: 'notify_chime.wav',
    },
    SplashScreen: {
      // The phone's start-up screen (the app icon on the app's green, see styles.xml) stays until the page has painted its own opening and
      // asks for it to go (src/ui/nativeSplash.ts); the time here is only the longest it waits if the page never does.
      launchShowDuration: 3000,
      launchAutoHide: true,
      launchFadeOutDuration: 250,
      backgroundColor: '#173f35',
      showSpinner: false,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
    },
  },
}

export default config
