import { StatusBar, Style } from '@capacitor/status-bar'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { preloadAllFonts } from './lib/fonts'
import { isNativeApp } from './lib/native'
import { flush, useJournal } from './state/journalStore'
import { useEditor } from './state/editorStore'
import { useHistory } from './state/history'

// Stop Safari's own pinch-zoom / double-tap zoom of the whole app.
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false })
}
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false })

if (isNativeApp) {
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {})
  // Write pending changes when the app goes to the background.
  void import('@capacitor/app').then(({ App: CapApp }) => {
    void CapApp.addListener('pause', () => void flush())
  })
}

void preloadAllFonts()

// handy for debugging from Safari Web Inspector
;(window as unknown as Record<string, unknown>).__scrapbook = { useJournal, useEditor, useHistory }

createRoot(document.getElementById('root')!).render(<App />)
