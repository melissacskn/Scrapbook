import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  // Change appId to your own reverse-domain id before publishing to the App Store
  appId: 'com.scrapbook.journal',
  appName: 'Scrapbook',
  webDir: 'dist',
  backgroundColor: '#e8dfd2',
  ios: {
    contentInset: 'never',
    // keeps the page from bouncing / scrolling behind the planner
    scrollEnabled: false,
  },
  plugins: {
    // We move the editor ourselves when the keyboard opens, so the web view must not resize
    Keyboard: { resize: 'none', resizeOnFullScreen: false },
  },
}

export default config
